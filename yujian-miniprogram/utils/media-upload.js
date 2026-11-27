/**
 * 视频选择校验与上传前压缩工具。
 * 统一相册选片与相机录制的体积/时长校验；支持 wx.compressVideo 的真机环境自动压缩，
 * 不支持压缩的环境同步回退原路径，不引入多余异步竞争。
 */

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 60;

function validateSelectedVideo(tempFile) {
  if (!tempFile || !tempFile.tempFilePath) {
    return { ok: false, message: '未获取到有效的媒体路径' };
  }
  const size = Number(tempFile.size || 0);
  if (size > MAX_VIDEO_BYTES) {
    return { ok: false, message: '视频过大，请选择小于 50MB 的视频' };
  }
  const duration = Number(tempFile.duration || 0);
  if (duration > MAX_VIDEO_SECONDS) {
    return { ok: false, message: '视频过长，请选择 60 秒以内的视频' };
  }
  return {
    ok: true,
    filePath: tempFile.tempFilePath,
    thumbPath: tempFile.thumbTempFilePath || ''
  };
}

function prepareVideoForUpload(videoPath, onReady, options = {}) {
  const callback = typeof onReady === 'function' ? onReady : () => {};
  const skipCompress = Boolean(options.skipCompress);
  if (!videoPath || skipCompress || typeof wx === 'undefined' || typeof wx.compressVideo !== 'function') {
    callback({ filePath: videoPath, compressed: false });
    return;
  }
  try {
    wx.compressVideo({
      src: videoPath,
      quality: options.quality || 'medium',
      resolution: options.resolution || 0.7,
      success: (res) => {
        if (res && res.tempFilePath) {
          callback({ filePath: res.tempFilePath, compressed: true, size: res.size || 0 });
        } else {
          callback({ filePath: videoPath, compressed: false });
        }
      },
      fail: () => {
        callback({ filePath: videoPath, compressed: false });
      }
    });
  } catch (_) {
    callback({ filePath: videoPath, compressed: false });
  }
}

module.exports = {
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  validateSelectedVideo,
  prepareVideoForUpload
};
