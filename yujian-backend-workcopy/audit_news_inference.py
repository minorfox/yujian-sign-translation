"""Local diagnostic: retain pose evidence, confidence statistics and seeded predictions."""
import os
os.environ['HF_HUB_OFFLINE']='1'
os.environ['TRANSFORMERS_OFFLINE']='1'
import json, random, hashlib
from pathlib import Path
import numpy as np
import torch
from api import SignLanguageTranslator
from datasets import load_part_kp

root=Path(__file__).resolve().parent
out=root.parent/'artifacts/model-audit'
video=root.parent/'artifacts/news-test/signer-85-105.mp4'
translator=SignLanguageTranslator(str(root/'pretrained_weight/csl_daily_pose_only_slt.pth'))
pose=translator.extract_pose_from_video(str(video))
np.savez_compressed(out/'news-pose.npz',keypoints=np.array(pose['keypoints']),scores=np.array(pose['scores']))
scores=np.array(pose['scores'])[:,0]
report={'frames':len(scores),'parts':{},'predictions':[]}
parts={'body':[0]+list(range(3,11)),'left':list(range(91,112)),'right':list(range(112,133))}
for name,idx in parts.items():
    s=scores[:,idx]
    report['parts'][name]={'mean_confidence':float(s.mean()),'fraction_at_or_below_0_3':float((s<=.3).mean())}
for seed in [42,43,42]:
    random.seed(seed); np.random.seed(seed); torch.manual_seed(seed)
    text=translator.translate(pose)
    report['predictions'].append({'seed':seed,'text':text})
    print(json.dumps(report['predictions'][-1],ensure_ascii=False),flush=True)
(out/'news-diagnosis.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False),flush=True)
