"""Exploratory time-window and sampling probes, not gold-aligned accuracy tests."""
import os
os.environ['HF_HUB_OFFLINE']='1';os.environ['TRANSFORMERS_OFFLINE']='1'
import json
from pathlib import Path
import numpy as np
from api import SignLanguageTranslator
root=Path(__file__).resolve().parent
out=root.parent/'artifacts/model-audit'
saved=np.load(out/'news-pose.npz',allow_pickle=False)
translator=SignLanguageTranslator(str(root/'pretrained_weight/csl_daily_pose_only_slt.pth'))
tests=[('full_uniform',np.linspace(0,499,256,dtype=int))]
tests += [(f'window_{start}_{start+125}',np.arange(start,start+125)) for start in [0,125,250,375]]
results=[]
for name,indices in tests:
    pose={k:[saved[k][i] for i in indices] for k in saved.files}
    results.append({'case':name,'first_frame':int(indices[0]),'last_frame':int(indices[-1]),'frames':len(indices),'text':translator.translate(pose)})
    print(json.dumps(results[-1],ensure_ascii=False),flush=True)
    (out/'window-probes.json').write_text(json.dumps({'scope':'same cached pose; arbitrary 5-second windows, not natural boundaries; no reference alignment','results':results},ensure_ascii=False,indent=2),encoding='utf-8')
