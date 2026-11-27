"""Regression tests for B1-B5 backend optimizations without loading ML checkpoints."""
import asyncio
import json
import os
import tempfile
import threading
import time
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import numpy as np

from local_pose import resolve_pose_device
from media_limits import MediaLimitError
from runtime_guard import (
    AsyncTaskStore,
    InferenceGuard,
    InferenceTimeoutError,
    QueueFullError,
    RequestProtectionMiddleware,
    SlidingWindowRateLimiter,
    select_frame_indices,
    select_primary_box,
)


class RuntimeGuardUnitTests(unittest.IsolatedAsyncioTestCase):
    def test_select_frame_indices_deterministic_and_bounded(self):
        self.assertEqual(select_frame_indices(0, 256), [])
        self.assertEqual(select_frame_indices(10, 256), list(range(10)))
        first = select_frame_indices(500, 256, seed=42)
        second = select_frame_indices(500, 256, seed=42)
        self.assertEqual(first, second)
        self.assertEqual(len(first), 256)
        self.assertEqual(first, sorted(set(first)))

    def test_select_primary_box_picks_largest_area(self):
        boxes = np.array([
            [0, 0, 10, 10],     # area 100
            [10, 10, 110, 210], # area 20000
            [5, 5, 25, 25],     # area 400
        ], dtype=np.float32)
        chosen = select_primary_box(boxes)
        self.assertEqual(chosen.shape, (1, 4))
        self.assertEqual(chosen[0].tolist(), [10.0, 10.0, 110.0, 210.0])

    async def test_inference_guard_non_blocking_and_queue_limit(self):
        guard = InferenceGuard(max_queue=1, timeout_seconds=5.0)
        self.addCleanup(guard.shutdown)
        started = threading.Event()
        release = threading.Event()

        def blocking_job(label):
            started.set()
            release.wait(timeout=3.0)
            return f"done:{label}"

        t1 = asyncio.create_task(guard.run(blocking_job, "a"))
        await asyncio.to_thread(started.wait, 2.0)

        # Event loop remains responsive while worker blocks
        tick = time.monotonic()
        await asyncio.sleep(0.01)
        self.assertLess(time.monotonic() - tick, 0.5)

        t2 = asyncio.create_task(guard.run(blocking_job, "b"))
        await asyncio.sleep(0.02)
        # 1 active + 1 queued == full -> third request rejected immediately
        with self.assertRaises(QueueFullError):
            await guard.run(blocking_job, "c")

        release.set()
        self.assertEqual(await t1, "done:a")
        self.assertEqual(await t2, "done:b")
        self.assertEqual(guard.stats()["active"], 0)
        self.assertEqual(guard.stats()["queued"], 0)

    async def test_inference_guard_timeout(self):
        guard = InferenceGuard(max_queue=1, timeout_seconds=0.05)
        self.addCleanup(guard.shutdown)
        release = threading.Event()
        self.addCleanup(release.set)

        with self.assertRaises(InferenceTimeoutError):
            await guard.run(lambda: release.wait(timeout=2.0))

    def test_async_task_store_ttl_and_capacity(self):
        store = AsyncTaskStore(ttl_seconds=0.05, max_tasks=2)
        a = store.create()
        b = store.create()
        c = store.create()
        self.assertIsNone(store.get(a["task_id"]))
        self.assertIsNotNone(store.get(b["task_id"]))
        self.assertIsNotNone(store.get(c["task_id"]))
        store.update(c["task_id"], status="completed", success=True, text="你好")
        self.assertEqual(store.get(c["task_id"])["text"], "你好")
        time.sleep(0.07)
        self.assertIsNone(store.get(c["task_id"]))

    def test_sliding_window_rate_limiter(self):
        limiter = SlidingWindowRateLimiter(limit_per_minute=2)
        self.assertTrue(limiter.allow("1.2.3.4", now=100.0))
        self.assertTrue(limiter.allow("1.2.3.4", now=110.0))
        self.assertFalse(limiter.allow("1.2.3.4", now=120.0))
        self.assertTrue(limiter.allow("5.6.7.8", now=120.0))
        self.assertTrue(limiter.allow("1.2.3.4", now=161.0))

    def test_resolve_pose_device_fallback(self):
        self.assertEqual(resolve_pose_device("cpu"), "cpu")
        fake_ort_cpu = SimpleNamespace(get_available_providers=lambda: ["CPUExecutionProvider"])
        fake_ort_gpu = SimpleNamespace(get_available_providers=lambda: ["CUDAExecutionProvider", "CPUExecutionProvider"])
        with patch.dict("sys.modules", {"onnxruntime": fake_ort_cpu}):
            self.assertEqual(resolve_pose_device("auto"), "cpu")
            self.assertEqual(resolve_pose_device("cuda"), "cpu")
        with patch.dict("sys.modules", {"onnxruntime": fake_ort_gpu}):
            self.assertEqual(resolve_pose_device("auto"), "cuda")
            self.assertEqual(resolve_pose_device("cuda"), "cuda")
            self.assertEqual(resolve_pose_device("cpu"), "cpu")


class MiddlewareASGITests(unittest.IsolatedAsyncioTestCase):
    async def _call(self, middleware, path, method="POST", headers=None):
        sent = []

        async def receive():
            return {"type": "http.request", "body": b"", "more_body": False}

        async def send(msg):
            sent.append(msg)

        raw_headers = [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()]
        scope = {
            "type": "http",
            "method": method,
            "path": path,
            "headers": raw_headers,
            "client": ("127.0.0.1", 12345),
        }
        await middleware(scope, receive, send)
        status = sent[0]["status"]
        body = json.loads(sent[1]["body"].decode("utf-8"))
        return status, body

    async def _ok_app(self, scope, receive, send):
        body = b'{"ok":true}'
        await send({"type": "http.response.start", "status": 200, "headers": [(b"content-type", b"application/json")]})
        await send({"type": "http.response.body", "body": body})

    async def test_pre_parse_content_length_and_auth_and_rate_limit(self):
        mw = RequestProtectionMiddleware(
            self._ok_app,
            api_token="secret-token",
            rate_limit_per_min=2,
            video_body_limit=100,
        )
        # Health endpoint exempt from auth
        status, _ = await self._call(mw, "/health", method="GET")
        self.assertEqual(status, 200)

        # Missing/wrong auth rejected
        status, body = await self._call(mw, "/translate/video")
        self.assertEqual(status, 401)
        self.assertFalse(body["success"])

        # Oversized Content-Length rejected before body parsing
        status, body = await self._call(
            mw,
            "/translate/video",
            headers={"Authorization": "Bearer secret-token", "Content-Length": "101"},
        )
        self.assertEqual(status, 413)
        self.assertFalse(body["success"])

        # Valid requests pass up to rate limit then 429
        valid_headers = {"X-API-Key": "secret-token", "Content-Length": "50"}
        self.assertEqual((await self._call(mw, "/translate/video", headers=valid_headers))[0], 200)
        self.assertEqual((await self._call(mw, "/translate/video", headers=valid_headers))[0], 200)
        status, body = await self._call(mw, "/translate/video", headers=valid_headers)
        self.assertEqual(status, 429)
        self.assertFalse(body["success"])


class PoseToleranceAndFastAPITests(unittest.TestCase):
    def test_video_pose_tolerance_and_pre_downsample(self):
        import api

        seen_frames = []

        def fake_det(frame):
            idx = int(frame[0, 0, 0])
            seen_frames.append(idx)
            if idx == 0:
                return np.empty((0, 4), dtype=np.float32)  # empty transition frame
            if idx == 1:
                return np.array([[0, 0, 10, 10], [0, 0, 40, 40]], dtype=np.float32)  # 2 people
            return np.array([[5, 5, 35, 35]], dtype=np.float32)

        def fake_pose(frame, bboxes):
            self.assertEqual(len(bboxes), 1)
            return np.ones((1, 133, 2), dtype=np.float32), np.ones((1, 133), dtype=np.float32)

        obj = api.SignLanguageTranslator.__new__(api.SignLanguageTranslator)
        obj.wholebody = SimpleNamespace(det_model=fake_det, pose_model=fake_pose)
        obj.target_fps = None
        obj.max_length = 4
        obj.args = SimpleNamespace(seed=42)

        frames = [np.full((16, 16, 3), i, dtype=np.uint8) for i in range(6)]
        with patch.object(api, "read_video_frames", return_value=frames), \
             patch.object(api.cv2, "VideoCapture", return_value=object()), \
             patch.dict(os.environ, {"PRE_POSE_DOWNSAMPLE": "true", "POSE_MULTI_PERSON_MODE": "primary"}):
            data = obj.extract_pose_from_video("dummy.mp4")

        # Pre-downsampled from 6 to max_length=4 before running pose detector
        self.assertEqual(len(seen_frames), 4)
        self.assertGreaterEqual(len(data["keypoints"]), 3)
        self.assertTrue(isinstance(data["warnings"], list))

        # All-empty video must still be rejected
        obj.wholebody = SimpleNamespace(det_model=lambda f: np.empty((0, 4)), pose_model=fake_pose)
        with patch.object(api, "read_video_frames", return_value=frames[:3]), \
             patch.object(api.cv2, "VideoCapture", return_value=object()):
            with self.assertRaises(MediaLimitError):
                obj.extract_pose_from_video("empty.mp4")

    def test_fastapi_sync_async_empty_text_and_tts_sanitization(self):
        from fastapi.testclient import TestClient
        import api

        tmp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(tmp_dir.cleanup)
        ckpt = Path(tmp_dir.name) / "fake.pth"
        ckpt.write_bytes(b"ok")

        stub = SimpleNamespace(
            checkpoint_path=str(ckpt),
            checkpoint_loaded=True,
            pose_ready=True,
            initialized=True,
            pose_device="cpu",
            model=object(),
            wholebody=lambda frame: None,
            extract_pose_from_video=lambda p: {"keypoints": [], "scores": [], "warnings": ["已跳过 1 帧未检测到人物的画面"]},
            translate=lambda pose, video_path=None: "你好世界",
        )

        with patch.object(api, "translator", stub), \
             patch.object(api, "async_task_store", AsyncTaskStore()), \
             patch.object(api, "inference_guard", InferenceGuard(max_queue=2, timeout_seconds=10.0)):
            client = TestClient(api.app)

            # Sync translate returns text + warnings
            resp = client.post("/translate/video", files={"file": ("demo.mp4", b"fake-video", "video/mp4")})
            self.assertEqual(resp.status_code, 200)
            body = resp.json()
            self.assertTrue(body["success"])
            self.assertEqual(body["text"], "你好世界")
            self.assertEqual(len(body["warnings"]), 1)

            # Async translate returns task_id and resolves to completed
            async_resp = client.post("/translate/video/async", files={"file": ("demo.mp4", b"fake-video", "video/mp4")})
            self.assertEqual(async_resp.status_code, 200)
            task_id = async_resp.json()["task_id"]
            self.assertTrue(task_id)

            final = None
            for _ in range(30):
                poll = client.get(f"/translate/tasks/{task_id}")
                self.assertEqual(poll.status_code, 200)
                final = poll.json()
                if final["status"] in ("completed", "failed"):
                    break
                time.sleep(0.02)
            self.assertEqual(final["status"], "completed")
            self.assertEqual(final["text"], "你好世界")

            # Empty decoded text must be rejected (success=False)
            stub.translate = lambda pose, video_path=None: "   "
            empty_resp = client.post("/translate/video", files={"file": ("demo.mp4", b"fake-video", "video/mp4")})
            self.assertEqual(empty_resp.status_code, 200)
            self.assertFalse(empty_resp.json()["success"])
            self.assertEqual(empty_resp.json()["text"], "")

            # /tts unreachable does not leak internal exception details
            with patch.dict(os.environ, {"TTS_SERVICE_URL": "http://127.0.0.1:1"}):
                tts_resp = client.post("/tts", data={"text": "测试", "voice": "2222"})
                self.assertEqual(tts_resp.status_code, 503)
                self.assertNotIn("127.0.0.1", tts_resp.json()["message"])
                self.assertNotIn("Errno", tts_resp.json()["message"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
