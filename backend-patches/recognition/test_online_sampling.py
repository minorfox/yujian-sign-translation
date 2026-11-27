"""Check actual online loader sampling, without model or media dependencies."""
import ast
from pathlib import Path
import random
import unittest
import numpy as np
from types import SimpleNamespace

class SamplingTest(unittest.TestCase):
    def test_repeated_calls_ignore_global_random_state(self):
        tree=ast.parse(Path(__file__).with_name('datasets.py').read_text(encoding='utf-8'))
        cls=next(n for n in tree.body if isinstance(n,ast.ClassDef) and n.name=='S2T_Dataset_online')
        method=next(n for n in cls.body if isinstance(n,ast.FunctionDef) and n.name=='load_pose')
        namespace={'random':random,'np':np,'load_part_kp':lambda k,s,**kw:k}
        exec(compile(ast.Module(body=[method],type_ignores=[]),'online-loader','exec'),namespace)
        obj=SimpleNamespace(args=SimpleNamespace(seed=42),max_length=256,rgb_support=False,
            pose_data={'keypoints':list(range(500)),'scores':[1]*500})
        first,_=namespace['load_pose'](obj)
        random.seed(999); random.random()
        second,_=namespace['load_pose'](obj)
        self.assertEqual(first,second)
        self.assertEqual(first,sorted(random.Random(42).sample(range(500),256)))
        self.assertEqual(len(set(first)),256)
        obj.pose_data={'keypoints':list(range(10)),'scores':[1]*10}
        short,_=namespace['load_pose'](obj)
        self.assertEqual(short,list(range(10)))

if __name__=='__main__': unittest.main()
