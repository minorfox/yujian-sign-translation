"""Compare official pose-only preprocessing against local code on cached real poses."""
import ast,json,random
from pathlib import Path
from types import SimpleNamespace
import numpy as np
import torch
import datasets

out=Path(__file__).resolve().parent.parent/'artifacts/model-audit'
tree=ast.parse((out/'upstream-datasets.py').read_text(encoding='utf-8'))
names={'crop_scale','load_part_kp','Base_Dataset','S2T_Dataset_online'}
nodes=[n for n in tree.body if isinstance(n,(ast.FunctionDef,ast.ClassDef)) and n.name in names]
scope=dict(vars(datasets))
exec(compile(ast.Module(body=nodes,type_ignores=[]),'official-preprocessing','exec'),scope)
saved=np.load(out/'news-pose.npz',allow_pickle=False)
pose={key:list(saved[key]) for key in ('keypoints','scores')}
args=SimpleNamespace(seed=42,max_length=256,rgb_support=False)
batches=[]
for cls in [scope['S2T_Dataset_online'],datasets.S2T_Dataset_online]:
    random.seed(42)
    data=cls(args);data.pose_data=pose
    batches.append(data.collate_fn([data[0]])[0])
report={'scope':'same cached real poses; official seeded demo vs local; excludes pose extraction and model activations','fields':{}}
for key,a in batches[0].items():
    b=batches[1][key]
    if torch.is_tensor(a):
        report['fields'][key]={'equal':torch.equal(a,b),'shape':list(a.shape),'dtype':str(a.dtype),'max_abs_diff':float((a-b).abs().max())}
    else: report['fields'][key]={'equal':a==b}
report['passed']=all(v['equal'] for v in report['fields'].values())
(out/'upstream-input-comparison.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report));assert report['passed']
