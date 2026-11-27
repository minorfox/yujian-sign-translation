"""Fixed first-three public test samples; references never enter model requests."""
from pathlib import Path
import csv,json,time,hashlib
import httpx
root=Path(__file__).resolve().parent.parent/'artifacts/clinic-test'
rows=list(csv.DictReader((root/'metadata.csv').open(encoding='utf-8-sig')))[:3]
results=[]
for row in rows:
    p=root/'normalized'/Path(row['file_name']).name
    start=time.monotonic()
    r=httpx.post('http://127.0.0.1:8000/translate/video',files={'file':(p.name,p.read_bytes(),'video/mp4')},timeout=240)
    item={'file':p.name,'reference':row['text'],'http_status':r.status_code,'seconds':round(time.monotonic()-start,2),'response':r.json(),'input_sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
    results.append(item)
    (root/'results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(item,ensure_ascii=False),flush=True)
