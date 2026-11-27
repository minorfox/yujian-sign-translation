"""Public official pose sanity check with restricted NumPy-only deserialization."""
import os
os.environ['HF_HUB_OFFLINE']='1';os.environ['TRANSFORMERS_OFFLINE']='1'
import pickle,json
from pathlib import Path
import numpy as np
from api import SignLanguageTranslator
class PoseReader(pickle.Unpickler):
    def find_class(self,module,name):
        if module in ('numpy.core.multiarray','numpy._core.multiarray') and name in ('_reconstruct','scalar'):
            return getattr(np.core.multiarray,name)
        if module=='numpy' and name in ('ndarray','dtype'):return getattr(np,name)
        raise pickle.UnpicklingError('Unsupported pickle global: '+module+'.'+name)
root=Path(__file__).resolve().parent
out=root.parent/'artifacts/official-news-test'
manifest=json.loads((out/'manifest.json').read_text(encoding='utf-8'))
translator=SignLanguageTranslator(str(root/'pretrained_weight/csl_stage1_weight.pth'))
results=[]
for sample in manifest['samples']:
    with (out/sample['pose']).open('rb') as stream:pose=PoseReader(stream).load()
    points=np.asarray(pose['keypoints']);scores=np.asarray(pose['scores'])
    # Official loader consumes these stored coordinates without additional scaling.
    text=translator.translate(pose)
    results.append({'sample':sample['pose'],'annotation':sample.get('annotation'),
                    'coordinate_min':float(points.min()),'coordinate_max':float(points.max()),
                    'shape':list(points.shape),'output':text})
    (out/'results-stage1.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(results[-1],ensure_ascii=False),flush=True)
