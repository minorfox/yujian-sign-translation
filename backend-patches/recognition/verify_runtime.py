"""Real local runtime smoke test. Synthetic inputs do NOT verify translation quality."""
import json
import os
from pathlib import Path
import time

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
os.environ['HF_HUB_OFFLINE'] = '1'
os.environ['TRANSFORMERS_OFFLINE'] = '1'
os.environ['ENABLE_TTS'] = 'false'
os.environ['ENABLE_EMOLLM'] = 'false'
report = {'translation_quality': 'unverified', 'input': 'synthetic-only'}


def save():
    (ROOT / 'runtime-verification.json').write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False), flush=True)


try:
    import torch
    report['torch'] = torch.__version__
    report['cuda_available'] = torch.cuda.is_available()
    assert report['cuda_available'], 'CUDA is unavailable'
    report['gpu'] = torch.cuda.get_device_name(0)
    assert (torch.ones(2, device='cuda') + 1).sum().item() == 4
    save()
    import api
    start = time.monotonic()
    translator = api.SignLanguageTranslator(
        str(ROOT / 'pretrained_weight' / 'csl_daily_pose_only_slt.pth'), device='cuda')
    report['strict_model_load'] = translator.checkpoint_loaded
    report['pose_warmup'] = translator.pose_ready
    report['load_seconds'] = round(time.monotonic() - start, 2)
    report['pose_providers'] = translator.wholebody.pose_model.session.get_providers()
    save()
    import numpy as np
    # Only checks tensor plumbing and generation, not a real sign or translation.
    rng = np.random.default_rng(42)
    points = rng.uniform(0.25, 0.75, (1, 133, 2)).astype(np.float32)
    points[0, 3] = [0.4, 0.4]
    points[0, 6] = [0.6, 0.4]
    pose = {'keypoints': [points.copy() for _ in range(16)],
            'scores': [np.full((1, 133), 0.9, dtype=np.float32) for _ in range(16)]}
    start = time.monotonic()
    result = translator.translate(pose)
    report['synthetic_generation_executed'] = isinstance(result, str)
    report['synthetic_output_characters'] = len(result)
    report['generation_seconds'] = round(time.monotonic() - start, 2)
    # Test actual framework routing with the actually loaded model and real OpenCV.
    from fastapi.testclient import TestClient
    client = TestClient(api.app)
    api.translator = None
    assert client.get('/ready').status_code == 503
    assert client.post('/translate/video', files={'file': ('x.mp4', b'invalid', 'video/mp4')}).json()['success'] is False
    api.translator = translator
    assert client.get('/ready').status_code == 200
    assert client.post('/translate/video', files={'file': ('x.mp4', b'invalid', 'video/mp4')}).json()['success'] is False
    assert client.post('/translate/image', files={'file': ('x.png', b'invalid', 'image/png')}).json()['success'] is False
    import cv2
    ok, blank = cv2.imencode('.png', np.zeros((240, 320, 3), dtype=np.uint8))
    assert ok
    blank_result = client.post('/translate/image', files={'file': ('blank.png', blank.tobytes(), 'image/png')}).json()
    assert blank_result['success'] is False and blank_result['text'] == ''
    assert blank_result['message'] == '请确保画面中有且只有一位手语使用者'
    report['blank_image_rejected'] = True
    report['http_readiness_and_invalid_media'] = 'passed'
    save()
except Exception as exc:
    report['error'] = f'{type(exc).__name__}: {exc}'
    save()
    raise
