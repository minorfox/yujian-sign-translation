"""Explicit local pose assets with safe GPU/CPU provider auto-selection."""
import os
from pathlib import Path


def resolve_pose_device(requested: str | None = None) -> str:
    """Resolve ONNX Runtime device for pose extraction.

    POSE_DEVICE=auto (default): uses 'cuda' only when onnxruntime reports
    CUDAExecutionProvider; otherwise falls back cleanly to 'cpu'.
    """
    choice = (requested if requested is not None else os.environ.get('POSE_DEVICE', 'auto')).strip().lower()
    if choice == 'cpu':
        return 'cpu'
    try:
        import onnxruntime as ort
        providers = set(ort.get_available_providers())
    except Exception:
        providers = set()
    if choice == 'cuda':
        if 'CUDAExecutionProvider' in providers:
            return 'cuda'
        return 'cpu'
    return 'cuda' if 'CUDAExecutionProvider' in providers else 'cpu'


def local_pose_options():
    root = Path(__file__).resolve().parent / 'pretrained_weight' / 'pose'
    detector, pose = root / 'detector.onnx', root / 'pose.onnx'
    if not all(p.is_file() and p.stat().st_size > 0 for p in (detector, pose)):
        raise RuntimeError('Local detector/pose ONNX assets are missing; run prepare_assets.py')
    return dict(
        det=str(detector),
        det_input_size=(416, 416),
        pose=str(pose),
        pose_input_size=(192, 256),
        device=resolve_pose_device(),
    )
