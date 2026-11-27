"""Explicit local pose assets. CPU ORT is independent of PyTorch CUDA."""
from pathlib import Path


def local_pose_options():
    root = Path(__file__).resolve().parent / 'pretrained_weight' / 'pose'
    detector, pose = root / 'detector.onnx', root / 'pose.onnx'
    if not all(p.is_file() and p.stat().st_size > 0 for p in (detector, pose)):
        raise RuntimeError('Local detector/pose ONNX assets are missing; run prepare_assets.py')
    return dict(det=str(detector), det_input_size=(416, 416),
                pose=str(pose), pose_input_size=(192, 256), device='cpu')
