"""Resource-boundary tests using synthetic uploads/decoder; no real media or models."""
import asyncio
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import media_limits as limits


class Upload:
    filename = 'sample.mp4'
    content_type = 'video/mp4'

    def __init__(self, chunks):
        self.chunks = iter(chunks)

    async def read(self, size):
        assert size == 1024 * 1024
        value = next(self.chunks, b'')
        if isinstance(value, BaseException):
            raise value
        return value


class LimitsTests(unittest.IsolatedAsyncioTestCase):
    async def test_success_and_inference_failure_cleanup(self):
        for fail in (False, True):
            path = None
            try:
                async with limits.saved_upload(Upload([b'abc']), 'video') as path:
                    self.assertEqual(Path(path).read_bytes(), b'abc')
                    if fail:
                        raise RuntimeError('synthetic inference failure')
            except RuntimeError:
                self.assertTrue(fail)
            self.assertFalse(Path(path).exists())

    async def test_partial_write_overflow_empty_and_cancellation_cleanup(self):
        original = limits.tempfile.NamedTemporaryFile
        paths = []
        def tracked(**kwargs):
            target = original(**kwargs)
            paths.append(target.name)
            return target
        cases = [([], limits.MediaLimitError), ([b'12345'], limits.MediaLimitError),
                 ([b'1', OSError('read failed')], OSError),
                 ([b'1', asyncio.CancelledError()], asyncio.CancelledError)]
        with patch.object(limits, 'MAX_VIDEO_BYTES', 4), patch.object(limits.tempfile, 'NamedTemporaryFile', tracked):
            for chunks, error in cases:
                with self.assertRaises(error):
                    async with limits.saved_upload(Upload(chunks), 'video'):
                        self.fail('invalid upload accepted')
        self.assertEqual(len(paths), len(cases))
        self.assertTrue(all(not Path(p).exists() for p in paths))

    async def test_metadata_rejection(self):
        for filename, mime in [(None, 'video/mp4'), ('x.exe', 'video/mp4'), ('x.mp4', 'text/plain')]:
            upload = Upload([])
            upload.filename, upload.content_type = filename, mime
            with self.assertRaises(limits.MediaLimitError):
                async with limits.saved_upload(upload, 'video'):
                    self.fail('invalid type accepted')


CV = SimpleNamespace(CAP_PROP_FPS=1, CAP_PROP_FRAME_WIDTH=2, CAP_PROP_FRAME_HEIGHT=3)


class Capture:
    def __init__(self, count=3, fps=30, nbytes=12, shape=(2, 2, 3), broken=False):
        self.count, self.fps, self.nbytes, self.shape = count, fps, nbytes, shape
        self.released, self.broken = False, broken

    def isOpened(self): return True
    def get(self, prop): return self.fps if prop == 1 else 2
    def release(self): self.released = True
    def read(self):
        if self.broken: raise RuntimeError('decoder failed')
        if not self.count: return False, None
        self.count -= 1
        return True, SimpleNamespace(shape=self.shape, nbytes=self.nbytes)


class DecodeTests(unittest.TestCase):
    def test_rotation_metadata_enabled_or_rejected(self):
        rotated_cv = SimpleNamespace(**vars(CV), CAP_PROP_ORIENTATION_META=4, CAP_PROP_ORIENTATION_AUTO=5)
        class RotatedCapture(Capture):
            def get(self, prop): return 180 if prop == 4 else super().get(prop)
            def set(self, prop, value):
                self.rotation_request=(prop,value)
                return not self.broken
        cap=RotatedCapture()
        self.assertEqual(len(limits.read_video_frames(cap,rotated_cv)),3)
        self.assertEqual(cap.rotation_request,(5,1))
        cap=RotatedCapture(broken=True)
        with self.assertRaises(limits.MediaLimitError): limits.read_video_frames(cap,rotated_cv)
        self.assertTrue(cap.released)

    def test_valid_and_sampling(self):
        for rate, length in [(None, 3), (10, 1)]:
            cap = Capture()
            self.assertEqual(len(limits.read_video_frames(cap, CV, rate)), length)
            self.assertTrue(cap.released)

    def test_invalid_frames_and_decoder_release(self):
        for cap in [Capture(count=0), Capture(fps=0), Capture(fps=float('nan')),
                    Capture(shape=(3000, 3000, 3)), Capture(nbytes=limits.MAX_DECODED_BYTES+1),
                    Capture(count=61, fps=1), Capture(broken=True)]:
            with self.assertRaises((limits.MediaLimitError, RuntimeError)):
                limits.read_video_frames(cap, CV)
            self.assertTrue(cap.released)

    def test_frame_budget_independent_of_fps(self):
        cap = Capture(count=5, fps=120)
        with patch.object(limits, 'MAX_FRAMES', 4), self.assertRaises(limits.MediaLimitError):
            limits.read_video_frames(cap, CV)
        self.assertTrue(cap.released)


if __name__ == '__main__':
    unittest.main()
