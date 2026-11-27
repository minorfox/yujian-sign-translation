"""Bounded temporary uploads and decoded video buffers; no model dependencies."""
from contextlib import asynccontextmanager
import math
from pathlib import Path
import os
import tempfile

MAX_VIDEO_BYTES = 50 * 1024 * 1024
MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_FRAME_PIXELS = 1920 * 1080
MAX_DECODED_BYTES = 256 * 1024 * 1024
MAX_FRAMES = 3600
MAX_SECONDS = 60
EXTENSIONS = {
    'video': {'.mp4', '.avi', '.mov', '.mkv', '.flv', '.wmv'},
    'image': {'.jpg', '.jpeg', '.png', '.bmp', '.tiff', '.webp'},
}


class MediaLimitError(ValueError):
    pass


@asynccontextmanager
async def saved_upload(upload, kind):
    """Always unlink partial files, including on cancellation or inference failure."""
    path = None
    try:
        suffix = Path(upload.filename or '').suffix.lower()
        mime = (upload.content_type or '').split(';', 1)[0].lower()
        if suffix not in EXTENSIONS[kind] or (mime and mime != 'application/octet-stream' and not mime.startswith(kind + '/')):
            raise MediaLimitError('不支持的媒体格式')
        limit = MAX_VIDEO_BYTES if kind == 'video' else MAX_IMAGE_BYTES
        size = 0
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as target:
            path = target.name
            while True:
                chunk = await upload.read(1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                if size > limit:
                    raise MediaLimitError('上传文件超过大小限制')
                target.write(chunk)
        if not size:
            raise MediaLimitError('上传文件为空')
        yield path
    finally:
        if path is not None:
            os.unlink(path)


def read_video_frames(cap, cv, target_fps=None):
    """Do not trust frame-count metadata; enforce actual decoded/retained budgets."""
    frames = []
    try:
        if not cap.isOpened():
            raise MediaLimitError('无法读取视频')
        # FFmpeg-backed OpenCV may default to ignoring phone rotation metadata.
        orientation_prop = getattr(cv, 'CAP_PROP_ORIENTATION_META', None)
        auto_prop = getattr(cv, 'CAP_PROP_ORIENTATION_AUTO', None)
        if orientation_prop is not None:
            angle = cap.get(orientation_prop)
            if math.isfinite(angle) and angle % 360:
                if auto_prop is None or not cap.set(auto_prop, 1):
                    raise MediaLimitError('无法校正视频方向，请先将视频转为正向')
        fps = cap.get(cv.CAP_PROP_FPS)
        if not math.isfinite(fps) or fps <= 0:
            raise MediaLimitError('无法确定视频帧率')
        if target_fps is not None and (not math.isfinite(target_fps) or target_fps <= 0):
            raise MediaLimitError('采样帧率无效')
        width, height = cap.get(cv.CAP_PROP_FRAME_WIDTH), cap.get(cv.CAP_PROP_FRAME_HEIGHT)
        if not all(math.isfinite(v) and v > 0 for v in (width, height)) or width * height > MAX_FRAME_PIXELS:
            raise MediaLimitError('视频分辨率超过限制或无效')
        interval = max(1, fps / target_fps) if target_fps else 1
        index, next_sample, retained = 0, 0, 0
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            index += 1
            if index > MAX_FRAMES or index / fps > MAX_SECONDS:
                raise MediaLimitError('视频超过60秒或帧数限制')
            if frame.shape[0] * frame.shape[1] > MAX_FRAME_PIXELS:
                raise MediaLimitError('视频分辨率超过限制')
            if index - 1 >= next_sample:
                retained += frame.nbytes
                if retained > MAX_DECODED_BYTES:
                    raise MediaLimitError('视频解码内存超过限制，请缩短视频或降低分辨率')
                frames.append(frame)
                next_sample += interval
        if not frames:
            raise MediaLimitError('视频为空或无法解码')
        return frames
    finally:
        cap.release()
