"""Standard-library-only tests. Never import the API or load any model.

Extract only the reviewed readiness routes/initializer with AST, remove route
decorators, and supply explicit fakes for every framework/ML dependency.
"""
import ast
import asyncio
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from readiness import require_translation_assets, translation_ready

SOURCE = ast.parse(Path(__file__).with_name('api.py').read_text(encoding='utf-8'))


def reviewed_functions(namespace, names):
    nodes = []
    for item in SOURCE.body:
        if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)) and item.name in names:
            item = ast.parse(ast.unparse(item)).body[0]
            item.decorator_list = []
            nodes.append(item)
    assert {n.name for n in nodes} == set(names)
    exec(compile(ast.fix_missing_locations(ast.Module(body=nodes, type_ignores=[])), '<reviewed-routes>', 'exec'), namespace)


def reviewed_class(namespace):
    original = next(n for n in SOURCE.body if isinstance(n, ast.ClassDef) and n.name == 'SignLanguageTranslator')
    methods = [n for n in original.body if isinstance(n, ast.FunctionDef) and n.name in ['__init__', '_load_model']]
    node = ast.ClassDef(name='TranslatorUnderTest', bases=[], keywords=[], body=methods, decorator_list=[])
    exec(compile(ast.fix_missing_locations(ast.Module(body=[node], type_ignores=[])), '<reviewed-initializer>', 'exec'), namespace)
    cls = namespace['TranslatorUnderTest']
    cls._create_args = lambda self: SimpleNamespace()
    return cls


class ReadinessTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.checkpoint = Path(self.tmp.name) / 'synthetic.checkpoint'
        self.checkpoint.write_bytes(b'not a model; existence test only')
        self.translator = SimpleNamespace(checkpoint_path=str(self.checkpoint), checkpoint_loaded=True,
            pose_ready=True, initialized=True, model=object(), wholebody=lambda frame: None)

    def routes(self, translator):
        ns = dict(translator=translator, translation_ready=translation_ready,
            TranslateResponse=lambda **kw: kw, JSONResponse=lambda **kw: kw,
            File=lambda *a, **kw: None, UploadFile=object, tts_engine=None, emollm_engine=None)
        reviewed_functions(ns, ['translate_video','translate_image','health_check','readiness_check'])
        return ns

    def test_missing_checkpoint(self):
        self.checkpoint.unlink()
        self.assertFalse(translation_ready(self.translator))
        with self.assertRaises(RuntimeError): require_translation_assets(self.checkpoint, lambda: None)

    def test_empty_checkpoint(self):
        self.checkpoint.write_bytes(b'')
        self.assertFalse(translation_ready(self.translator))

    def test_missing_pose_dependency(self):
        with self.assertRaises(RuntimeError): require_translation_assets(self.checkpoint, None)

    def test_none_translator(self):
        self.assertFalse(translation_ready(None))

    def test_object_without_assets(self):
        self.assertFalse(translation_ready(SimpleNamespace()))

    def test_each_initialization_requirement(self):
        for key, value in [('checkpoint_loaded',False),('pose_ready',False),('initialized',False),('model',None),('wholebody',None)]:
            with self.subTest(key=key):
                trial=SimpleNamespace(**vars(self.translator));setattr(trial,key,value)
                self.assertFalse(translation_ready(trial))

    def test_video_and_image_reject_before_touching_media(self):
        class UnreadableMedia:
            def __getattribute__(self, name): raise AssertionError('media accessed while not ready')
        for translator in [None, SimpleNamespace(), SimpleNamespace(**{**vars(self.translator),'pose_ready':False})]:
            for name in ['translate_video','translate_image']:
                with self.subTest(route=name):
                    result=asyncio.run(self.routes(translator)[name](UnreadableMedia()))
                    self.assertIs(result['success'],False);self.assertEqual(result['text'],'')

    def test_liveness_and_not_ready_separate(self):
        ns=self.routes(None)
        self.assertEqual(asyncio.run(ns['health_check']())['status'],'healthy')
        response=asyncio.run(ns['readiness_check']())
        self.assertEqual(response['status_code'],503);self.assertFalse(response['content']['ready'])

    def test_ready_does_not_claim_quality(self):
        ns=self.routes(self.translator)
        response=asyncio.run(ns['readiness_check']())
        self.assertEqual(response['status_code'],200)
        self.assertEqual(response['content']['translation_quality'],'unverified')

    def test_missing_asset_blocks_before_model_construction(self):
        def forbidden(*a, **kw): raise AssertionError('model must not be constructed')
        ns=dict(require_translation_assets=require_translation_assets, Wholebody=lambda: None, Uni_Sign=forbidden)
        cls=reviewed_class(ns)
        self.checkpoint.unlink()
        with self.assertRaises(RuntimeError): cls(str(self.checkpoint))

    def test_direct_model_loader_also_checks_assets(self):
        ns=dict(require_translation_assets=require_translation_assets, Wholebody=None)
        cls=reviewed_class(ns); obj=cls.__new__(cls);obj.checkpoint_path=str(self.checkpoint)
        with self.assertRaises(RuntimeError): obj._load_model()

    def test_pose_initialization_failure_is_fatal(self):
        def broken_pose(frame): raise ValueError('synthetic pose failure')
        ns=dict(require_translation_assets=require_translation_assets, Wholebody=lambda **kw: broken_pose,
                local_pose_options=lambda: {})
        cls=reviewed_class(ns)
        cls._load_model=lambda self: object()
        with patch.dict(sys.modules, {'numpy':SimpleNamespace(zeros=lambda *a, **kw: object(),uint8=object())}):
            with self.assertRaises(RuntimeError): cls(str(self.checkpoint))

    def test_startup_failure_keeps_unready_process(self):
        def broken_translator(**kw): raise RuntimeError('synthetic model init failure')
        ns=dict(os=os, torch=SimpleNamespace(cuda=SimpleNamespace(is_available=lambda: False)),
                translator=self.translator, tts_engine=None, SignLanguageTranslator=broken_translator)
        reviewed_functions(ns,['startup_event'])
        with patch.dict(os.environ,{},clear=True): asyncio.run(ns['startup_event']())
        self.assertIsNone(ns['translator'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
