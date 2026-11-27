"""Copy the local original archive and apply reviewed files; execute no backend code."""
import hashlib
from pathlib import Path
import shutil
import stat
import zipfile

root = Path(__file__).resolve().parent.parent
archive = root / '手语翻译计设省赛' / '02 素材与源码' / '02-3 语见手语翻译、大模型、chatTTS后端.zip'
destination = root / 'yujian-backend-workcopy'
patches = root / 'backend-patches' / 'recognition'
expected = '0d4230324b6340fcf967530c833400642cff4aa628061cdc240ebb87daf86de0'
assert hashlib.sha256(archive.read_bytes()).hexdigest() == expected, 'Original archive changed'
if destination.exists():
    raise SystemExit('Work copy already exists; refusing to overwrite')
prefix = '语见手语翻译、大模型、chatTTS后端/Yujian-main/'
files = []
with zipfile.ZipFile(archive) as bundle:
    for item in bundle.infolist():
        if item.is_dir():
            continue
        if not item.filename.startswith(prefix):
            raise ValueError('Unexpected archive layout')
        relative = item.filename[len(prefix):]
        target = (destination / relative).resolve()
        if not target.is_relative_to(destination.resolve()) or stat.S_ISLNK(item.external_attr >> 16):
            raise ValueError('Unsafe archive member')
        if relative == 'readiness.py':
            raise ValueError('Unexpected existing readiness module')
        files.append((item, relative, target))
    # Validate every member before any write.
    for item, relative, target in files:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(bundle.read(item))
    for name in ['api.py','readiness.py','test_readiness.py','media_limits.py','test_media_limits.py',
                 'models.py','config.py','datasets.py','local_pose.py','prepare_assets.py',
                 'verify_runtime.py','start-local.ps1','requirements-inference.txt','test_online_sampling.py']:
        shutil.copyfile(patches / name, destination / name)
    # All original files other than the reviewed API patch remain byte-identical.
    verified = 0
    for item, relative, target in files:
        if relative not in {'api.py', 'models.py', 'config.py', 'datasets.py'}:
            assert hashlib.sha256(target.read_bytes()).digest() == hashlib.sha256(bundle.read(item)).digest()
            verified += 1
assert (destination/'api.py').read_bytes() == (patches/'api.py').read_bytes()
assert hashlib.sha256(archive.read_bytes()).hexdigest() == expected
print(f'Assembled {len(files)} original files; verified {verified} unchanged files and applied reviewed API/readiness patch. Original archive unchanged. Backend not executed.')
