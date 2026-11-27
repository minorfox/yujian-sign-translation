"""Download one official research checkpoint with revision and hash verification."""
import json,hashlib,urllib.request
from pathlib import Path
repo='ZechengLi19/Uni-Sign'
meta=json.load(urllib.request.urlopen('https://huggingface.co/api/models/'+repo,timeout=60))
rev=meta['sha']; name='csl_stage1_weight.pth'
files=json.load(urllib.request.urlopen(f'https://huggingface.co/api/models/{repo}/tree/{rev}',timeout=60))
info=next(f for f in files if f['path']==name)
expected=info['lfs']['oid']
dest=Path(__file__).resolve().parent/'pretrained_weight'/name
url=f'https://huggingface.co/{repo}/resolve/{rev}/{name}'
if not dest.exists():
    partial=dest.with_suffix('.pth.partial')
    total=0;last=0
    with urllib.request.urlopen(url,timeout=90) as src,partial.open('wb') as dst:
        while chunk:=src.read(4*1024*1024):
            dst.write(chunk);total+=len(chunk)
            if total-last>=100*1024*1024:print(f'{total//1048576} MiB downloaded',flush=True);last=total
    if partial.stat().st_size!=info['size']:raise RuntimeError('Size mismatch')
    actual=hashlib.file_digest(partial.open('rb'),'sha256').hexdigest()
    if actual!=expected:raise RuntimeError('SHA256 mismatch')
    partial.replace(dest)
actual=hashlib.file_digest(dest.open('rb'),'sha256').hexdigest()
assert actual==expected
record={'url':url,'revision':rev,'size':dest.stat().st_size,'sha256':actual,'license':'cc-by-nc-4.0','purpose':'local research comparison, not production replacement'}
dest.with_suffix('.manifest.json').write_text(json.dumps(record,indent=2),encoding='utf-8')
print(json.dumps(record),flush=True)
