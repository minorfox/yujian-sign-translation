"""Production-ready runtime guards, bounded inference executor, async task store,
and ASGI request protection middleware (stdlib-only, zero ML dependencies).
"""
from __future__ import annotations

import asyncio
from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
import hmac
import json
import os
import random
import threading
import time
import uuid
from typing import Any, Callable, Dict, List, Optional, Tuple


DEFAULT_MAX_INFER_QUEUE = int(os.environ.get("MAX_INFER_QUEUE", "4"))
DEFAULT_INFER_TIMEOUT_SECONDS = float(os.environ.get("INFER_TIMEOUT_SECONDS", "90"))
DEFAULT_TASK_TTL_SECONDS = float(os.environ.get("TASK_TTL_SECONDS", "600"))
DEFAULT_MAX_STORED_TASKS = int(os.environ.get("MAX_STORED_TASKS", "200"))
DEFAULT_RATE_LIMIT_PER_MIN = int(os.environ.get("RATE_LIMIT_PER_MIN", "30"))
DEFAULT_VIDEO_BODY_LIMIT = 52 * 1024 * 1024  # 50 MiB media + multipart framing
DEFAULT_IMAGE_BODY_LIMIT = 12 * 1024 * 1024  # 10 MiB media + multipart framing
DEFAULT_JSON_BODY_LIMIT = 2 * 1024 * 1024


class QueueFullError(RuntimeError):
    """Raised when the bounded inference queue is saturated."""


class InferenceTimeoutError(TimeoutError):
    """Raised when a single inference exceeds configured timeout."""


def select_frame_indices(total_frames: int, max_frames: int, seed: int = 42) -> List[int]:
    """Deterministically select up to `max_frames` frame indices before pose extraction.

    Matches upstream S2T_Dataset_online seeded sampling when `total_frames > max_frames`
    so pose extraction never wastes compute on frames the translation model discards.
    """
    if total_frames <= 0:
        return []
    if max_frames <= 0 or total_frames <= max_frames:
        return list(range(total_frames))
    return sorted(random.Random(seed).sample(range(total_frames), k=max_frames))


def select_primary_box(boxes: Any) -> Any:
    """Pick the largest bounding box by area from detector output."""
    best_idx = 0
    best_area = -1.0
    for idx, box in enumerate(boxes):
        x1, y1, x2, y2 = float(box[0]), float(box[1]), float(box[2]), float(box[3])
        area = max(0.0, x2 - x1) * max(0.0, y2 - y1)
        if area > best_area:
            best_area = area
            best_idx = idx
    return boxes[best_idx : best_idx + 1]


class InferenceGuard:
    """Offloads blocking CPU/GPU inference off FastAPI's event loop with
    strict single-GPU serialization, bounded queue, and per-job timeout.
    """

    def __init__(
        self,
        max_queue: int = DEFAULT_MAX_INFER_QUEUE,
        timeout_seconds: float = DEFAULT_INFER_TIMEOUT_SECONDS,
    ):
        self.max_queue = max(0, int(max_queue))
        self.timeout_seconds = float(timeout_seconds)
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="yujian-infer")
        self._state_lock = threading.Lock()
        self._pending = 0
        self._active = 0

    def stats(self) -> Dict[str, int]:
        with self._state_lock:
            return {
                "active": self._active,
                "queued": max(0, self._pending - self._active),
                "max_queue": self.max_queue,
            }

    async def run(self, fn: Callable[..., Any], *args: Any, **kwargs: Any) -> Any:
        with self._state_lock:
            if self._pending >= self.max_queue + 1:
                raise QueueFullError("当前排队请求较多，请稍后重试")
            self._pending += 1

        def _wrapped():
            with self._state_lock:
                self._active += 1
            try:
                return fn(*args, **kwargs)
            finally:
                with self._state_lock:
                    self._active = max(0, self._active - 1)

        loop = asyncio.get_running_loop()
        future = loop.run_in_executor(self._executor, _wrapped)
        try:
            return await asyncio.wait_for(future, timeout=self.timeout_seconds)
        except asyncio.TimeoutError as exc:
            future.cancel()
            raise InferenceTimeoutError("视频识别超时，请缩短视频长度后重试") from exc
        finally:
            with self._state_lock:
                self._pending = max(0, self._pending - 1)

    def shutdown(self) -> None:
        self._executor.shutdown(wait=False, cancel_futures=True)


class AsyncTaskStore:
    """In-memory TTL-bounded task registry for asynchronous video translation."""

    def __init__(
        self,
        ttl_seconds: float = DEFAULT_TASK_TTL_SECONDS,
        max_tasks: int = DEFAULT_MAX_STORED_TASKS,
    ):
        self.ttl_seconds = float(ttl_seconds)
        self.max_tasks = max(1, int(max_tasks))
        self._lock = threading.Lock()
        self._tasks: Dict[str, Dict[str, Any]] = {}

    def _evict_locked(self, now: float) -> None:
        expired = [
            tid for tid, item in self._tasks.items()
            if (now - item["updated_at"]) > self.ttl_seconds
        ]
        for tid in expired:
            self._tasks.pop(tid, None)
        while len(self._tasks) >= self.max_tasks:
            oldest_id = min(self._tasks, key=lambda k: self._tasks[k]["updated_at"])
            self._tasks.pop(oldest_id, None)

    def create(self) -> Dict[str, Any]:
        now = time.time()
        task_id = uuid.uuid4().hex
        record = {
            "task_id": task_id,
            "status": "queued",
            "success": False,
            "text": "",
            "message": "任务已提交，等待处理",
            "warnings": [],
            "created_at": now,
            "updated_at": now,
        }
        with self._lock:
            self._evict_locked(now)
            self._tasks[task_id] = record
        return dict(record)

    def update(self, task_id: str, **fields: Any) -> Optional[Dict[str, Any]]:
        now = time.time()
        with self._lock:
            item = self._tasks.get(task_id)
            if item is None:
                return None
            item.update(fields)
            item["updated_at"] = now
            return dict(item)

    def get(self, task_id: str) -> Optional[Dict[str, Any]]:
        now = time.time()
        with self._lock:
            item = self._tasks.get(task_id)
            if item is None:
                return None
            if (now - item["updated_at"]) > self.ttl_seconds:
                self._tasks.pop(task_id, None)
                return None
            return dict(item)


class SlidingWindowRateLimiter:
    """Thread-safe per-client sliding-window limiter (requests per 60s)."""

    def __init__(self, limit_per_minute: int = DEFAULT_RATE_LIMIT_PER_MIN):
        self.limit = max(0, int(limit_per_minute))
        self._lock = threading.Lock()
        self._hits: Dict[str, deque] = defaultdict(deque)

    def allow(self, key: str, now: Optional[float] = None) -> bool:
        if self.limit <= 0:
            return True
        ts = time.monotonic() if now is None else now
        cutoff = ts - 60.0
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.limit:
                return False
            bucket.append(ts)
            if len(self._hits) > 4096:
                stale = [k for k, v in self._hits.items() if not v or v[-1] <= cutoff]
                for k in stale:
                    self._hits.pop(k, None)
            return True


class RequestProtectionMiddleware:
    """Pure ASGI middleware enforcing pre-parse Content-Length limits,
    optional Bearer/X-API-Key authentication, and per-IP rate limiting.
    """

    PROTECTED_PREFIXES = ("/translate/", "/tts", "/chat")
    RATE_LIMITED_PREFIXES = ("/translate/", "/tts", "/chat")

    def __init__(
        self,
        app: Any,
        api_token: Optional[str] = None,
        rate_limit_per_min: Optional[int] = None,
        video_body_limit: int = DEFAULT_VIDEO_BODY_LIMIT,
        image_body_limit: int = DEFAULT_IMAGE_BODY_LIMIT,
        json_body_limit: int = DEFAULT_JSON_BODY_LIMIT,
    ):
        self.app = app
        self._explicit_token = api_token
        self.rate_limiter = SlidingWindowRateLimiter(
            DEFAULT_RATE_LIMIT_PER_MIN if rate_limit_per_min is None else rate_limit_per_min
        )
        self.video_body_limit = video_body_limit
        self.image_body_limit = image_body_limit
        self.json_body_limit = json_body_limit

    def _expected_token(self) -> str:
        if self._explicit_token is not None:
            return self._explicit_token.strip()
        return os.environ.get("API_ACCESS_TOKEN", "").strip()

    def _body_limit_for(self, path: str) -> Optional[int]:
        if path.startswith("/translate/video"):
            return self.video_body_limit
        if path.startswith("/translate/image"):
            return self.image_body_limit
        if path in ("/tts", "/chat"):
            return self.json_body_limit
        return None

    async def _send_json(self, send: Any, status: int, payload: Dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        await send({
            "type": "http.response.start",
            "status": status,
            "headers": [
                (b"content-type", b"application/json; charset=utf-8"),
                (b"content-length", str(len(body)).encode("ascii")),
            ],
        })
        await send({"type": "http.response.body", "body": body})

    async def __call__(self, scope: Dict[str, Any], receive: Any, send: Any) -> None:
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        method = scope.get("method", "GET").upper()
        headers = {k.decode("latin1").lower(): v.decode("latin1") for k, v in scope.get("headers", [])}

        # 1. Optional API token check on protected endpoints
        expected = self._expected_token()
        if expected and any(path.startswith(p) for p in self.PROTECTED_PREFIXES):
            provided = headers.get("x-api-key", "").strip()
            auth = headers.get("authorization", "").strip()
            if not provided and auth.lower().startswith("bearer "):
                provided = auth[7:].strip()
            if not provided or not hmac.compare_digest(provided, expected):
                await self._send_json(send, 401, {
                    "success": False,
                    "text": "",
                    "message": "鉴权失败，请检查访问凭证",
                })
                return

        # 2. Pre-parse Content-Length guard on POST uploads/payloads
        if method == "POST":
            limit = self._body_limit_for(path)
            raw_len = headers.get("content-length")
            if limit is not None and raw_len is not None:
                try:
                    content_length = int(raw_len)
                except ValueError:
                    await self._send_json(send, 400, {
                        "success": False,
                        "text": "",
                        "message": "无效的请求体长度",
                    })
                    return
                if content_length > limit:
                    await self._send_json(send, 413, {
                        "success": False,
                        "text": "",
                        "message": "上传内容超过大小限制",
                    })
                    return

            # 3. Sliding-window per-IP rate limiting on heavy POST routes
            if any(path.startswith(p) for p in self.RATE_LIMITED_PREFIXES):
                client = scope.get("client")
                client_key = headers.get("x-forwarded-for", "").split(",")[0].strip() or (
                    client[0] if client else "unknown"
                )
                if not self.rate_limiter.allow(client_key):
                    await self._send_json(send, 429, {
                        "success": False,
                        "text": "",
                        "message": "请求过于频繁，请稍后再试",
                    })
                    return

        await self.app(scope, receive, send)
