"""Replay identical extracted news poses after the online sampling fix."""
import os
os.environ['HF_HUB_OFFLINE']='1'
os.environ['TRANSFORMERS_OFFLINE']='1'
from pathlib import Path
import json,random
import numpy as np
from api import SignLanguageTranslator

root=Path(__file__).resolve().parent
out=root.parent/'artifacts/model-audit'
saved=np.load(out/'news-pose.npz',allow_pickle=False)
pose={key:list(saved[key]) for key in ('keypoints','scores')}
translator=SignLanguageTranslator(str(root/'pretrained_weight/csl_daily_pose_only_slt.pth'))
results=[]
for seed in [42,43]:
    random.seed(seed)
    results.append({'global_seed':seed,'text':translator.translate(pose)})
report={'predictions':results,'repeatable':results[0]['text']==results[1]['text'],
        'quality_verified':False,'sampling_fix_only':True}
(out/'fixed-replay.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False),flush=True)
assert report['repeatable']
