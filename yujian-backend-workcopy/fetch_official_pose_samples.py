"""Fetch three public official poses using bounded HTTP ranges, no full archive."""
import io,json,csv,zipfile,urllib.request
from pathlib import Path
out=Path(__file__).resolve().parent.parent/'artifacts/official-news-test'
out.mkdir(exist_ok=True)
repo='ZechengLi19/CSL-News_pose'
meta=json.load(urllib.request.urlopen('https://huggingface.co/api/datasets/'+repo,timeout=60))
revision=meta['sha'];base=f'https://huggingface.co/datasets/{repo}/resolve/{revision}/'
tree=json.load(urllib.request.urlopen(f'https://huggingface.co/api/datasets/{repo}/tree/{revision}',timeout=60))
size=next(f['size'] for f in tree if f['path']=='archive_001.zip')
class Remote(io.RawIOBase):
    def __init__(self):self.pos=0;self.fetched=0
    def seekable(self):return True
    def readable(self):return True
    def tell(self):return self.pos
    def seek(self,offset,whence=0):
        self.pos=offset if whence==0 else self.pos+offset if whence==1 else size+offset
        return self.pos
    def read(self,n=-1):
        if n<0:n=size-self.pos
        n=min(n,size-self.pos)
        if n<=0:return b''
        if n>16*1024*1024:raise RuntimeError('Range exceeds 16MiB budget')
        end=self.pos+n-1
        url=base+f'archive_001.zip?range_start={self.pos}&range_end={end}'
        req=urllib.request.Request(url,headers={'Range':f'bytes={self.pos}-{end}'})
        with urllib.request.urlopen(req,timeout=90) as response:
            if response.status!=206:raise RuntimeError('Server did not honor bounded range')
            chunk=response.read(n+1)
        if len(chunk)!=n:raise RuntimeError('Range length mismatch')
        self.pos+=n;self.fetched+=n
        return chunk
remote=Remote();selected=[]
with zipfile.ZipFile(remote) as archive:
    entries=[e for e in archive.infolist() if e.filename.endswith('.pkl')][:3]
    for e in entries:
        if e.file_size>20*1024*1024:raise RuntimeError('Pose member too large')
        dest=out/Path(e.filename).name
        dest.write_bytes(archive.read(e))
        selected.append({'pose':dest.name,'archive_member':e.filename})
        print('Fetched '+dest.name,flush=True)
targets={r['pose']:r for r in selected}
url=base+'data/train/CSL_News_Labels.csv'
with urllib.request.urlopen(url,timeout=90) as response:
    for row in csv.DictReader(io.TextIOWrapper(response,encoding='utf-8-sig')):
        name=Path(row.get('pose','')).name
        if name in targets:targets[name]['annotation']=row
        if all('annotation' in r for r in selected):break
report={'source':repo,'revision':revision,'archive_bytes_downloaded':remote.fetched,'samples':selected,'scope':'public research samples, not held-out benchmark or dataset-level evaluation'}
(out/'manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False),flush=True)
