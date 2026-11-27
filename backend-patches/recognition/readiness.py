"""Dependency readiness only; never evidence of translation accuracy."""
from pathlib import Path


def checkpoint_available(checkpoint_path):
    try:
        return bool(checkpoint_path) and Path(checkpoint_path).is_file() and Path(checkpoint_path).stat().st_size > 0
    except (OSError, TypeError, ValueError):
        return False


def require_translation_assets(checkpoint_path, pose_factory):
    if not checkpoint_available(checkpoint_path):
        raise RuntimeError("Required translation checkpoint is unavailable")
    if not callable(pose_factory):
        raise RuntimeError("Required pose dependency is unavailable")


def translation_ready(translator):
    if translator is None:
        return False
    return (
        checkpoint_available(getattr(translator, "checkpoint_path", None))
        and getattr(translator, "checkpoint_loaded", False) is True
        and getattr(translator, "pose_ready", False) is True
        and getattr(translator, "initialized", False) is True
        and getattr(translator, "model", None) is not None
        and callable(getattr(translator, "wholebody", None))
    )
