"""Download only explicit inference assets; record origins and SHA256 locally."""
import hashlib
import json
from pathlib import Path
import urllib.request
import zipfile
import shutil

ROOT = Path(__file__).resolve().parent / 'pretrained_weight'


def fetch(url, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        partial = target.with_suffix(target.suffix + '.partial')
        print('Downloading', target.name, flush=True)
        with urllib.request.urlopen(url, timeout=60) as source, partial.open('wb') as output:
            shutil.copyfileobj(source, output)
        partial.replace(target)
    return {'file': str(target.relative_to(ROOT)), 'url': url,
            'size': target.stat().st_size, 'sha256': hashlib.sha256(target.read_bytes()).hexdigest()}


if __name__ == '__main__':
    revision = json.load(urllib.request.urlopen('https://huggingface.co/api/models/google/mt5-base', timeout=60))['sha']
    records = []
    for name in ('config.json', 'generation_config.json', 'tokenizer_config.json', 'special_tokens_map.json', 'spiece.model'):
        records.append(fetch(f'https://huggingface.co/google/mt5-base/resolve/{revision}/{name}', ROOT / 'mt5-base' / name))
    urls = {
        'detector': 'https://download.openmmlab.com/mmpose/v1/projects/rtmposev1/onnx_sdk/yolox_tiny_8xb8-300e_humanart-6f3252f9.zip',
        'pose': 'https://download.openmmlab.com/mmpose/v1/projects/rtmw/onnx_sdk/rtmw-dw-l-m_simcc-cocktail14_270e-256x192_20231122.zip',
    }
    for name, url in urls.items():
        archive = ROOT / 'pose' / (name + '.zip')
        records.append(fetch(url, archive))
        with zipfile.ZipFile(archive) as bundle:
            members = [i for i in bundle.infolist() if i.filename.endswith('.onnx')]
            if len(members) != 1:
                raise RuntimeError('Expected exactly one ONNX model')
            target = ROOT / 'pose' / (name + '.onnx')
            with bundle.open(members[0]) as source, target.open('wb') as output:
                shutil.copyfileobj(source, output)
            records.append({'file': str(target.relative_to(ROOT)), 'archive_member': members[0].filename,
                            'sha256': hashlib.sha256(target.read_bytes()).hexdigest(), 'size': target.stat().st_size})
    (ROOT / 'asset-manifest.json').write_text(json.dumps(records, indent=2), encoding='utf-8')
    print('Assets prepared; no models executed', flush=True)
