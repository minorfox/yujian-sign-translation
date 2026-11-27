"""Same cached news pose and fixed sampler, alternative official checkpoint."""
import os
os.environ['HF_HUB_OFFLINE']='1';os.environ['TRANSFORMERS_OFFLINE']='1'
from pathlib import Path
import json,time
import numpy as np
from api import SignLanguageTranslator
root=Path(__file__).resolve().parent
out=root.parent/'artifacts/model-audit'
saved=np.load(out/'news-pose.npz',allow_pickle=False)
pose={k:list(saved[k]) for k in saved.files}
start=time.monotonic()
translator=SignLanguageTranslator(str(root/'pretrained_weight/csl_stage1_weight.pth'))
result=translator.translate(pose)
baseline=json.loads((out/'fixed-replay.json').read_text(encoding='utf-8'))['predictions'][0]['text']
report={'input':'same news-pose.npz; seed42; 256 frames; pose-only; bf16; beam4',
        'strict_load':translator.checkpoint_loaded,'daily_finetuned':baseline,'news_stage1':result,
        'seconds':round(time.monotonic()-start,2),'quality_verified':False,
        'scope':'checkpoint comparison; no aligned gold transcript; does not modify running service checkpoint'}
(out/'stage1-comparison.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False),flush=True)
