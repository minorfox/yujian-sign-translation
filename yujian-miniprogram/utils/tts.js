/**
 * TTS 语音合成与本地音频缓存清理工具。
 * 统一封装按需语音合成、单次播放保护与沙盒旧 wav 自动回收。
 */

const { ENDPOINTS, TIMEOUT, getApiBase, getAuthHeaders, isDemoMode } = require('./api');

const VOICE_MAP = {
  female: '2222',
  male: '4444',
  warm_female: '2222',
  lively_female: '3333',
  mature_male: '4444',
  clear_female: '5555',
  magnetic_male: '6666',
  gentle_female: '7777',
  sunny_male: '8888',
  sweet_female: '9999'
};

const MAX_CACHED_WAVS = 6;
let currentAudioContext = null;

/**
 * 清理 wx.env.USER_DATA_PATH 中过期的 tts_*.wav 文件，防止长期使用写满小程序沙盒。
 */
function cleanupOldTtsFiles(maxKeep = MAX_CACHED_WAVS) {
  try {
    if (typeof wx === 'undefined' || !wx.getFileSystemManager || !wx.env || !wx.env.USER_DATA_PATH) {
      return 0;
    }
    const fs = wx.getFileSystemManager();
    if (typeof fs.readdirSync !== 'function') return 0;
    const baseDir = wx.env.USER_DATA_PATH;
    const files = fs.readdirSync(baseDir)
      .filter(name => /^tts_.*\.wav$/i.test(name))
      .sort()
      .reverse();
    let removed = 0;
    for (const name of files.slice(Math.max(0, maxKeep))) {
      try {
        fs.unlinkSync(`${baseDir}/${name}`);
        removed++;
      } catch (_) {}
    }
    return removed;
  } catch (_) {
    return 0;
  }
}

function stopSpeaking() {
  if (currentAudioContext) {
    try {
      currentAudioContext.stop();
      currentAudioContext.destroy();
    } catch (_) {}
    currentAudioContext = null;
  }
}

/**
 * 安全播放本地音频文件（避免 onCanplay 与 setTimeout 重复触发 play）。
 */
function playAudioFile(audioPath, hooks = {}) {
  stopSpeaking();
  const audio = wx.createInnerAudioContext();
  currentAudioContext = audio;
  audio.src = audioPath;
  let started = false;
  let fallbackTimer = null;

  const startOnce = () => {
    if (started || currentAudioContext !== audio) return;
    started = true;
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    try {
      audio.play();
    } catch (err) {
      if (typeof hooks.onError === 'function') hooks.onError(err);
    }
  };

  audio.onCanplay(startOnce);
  audio.onEnded(() => {
    if (fallbackTimer) clearTimeout(fallbackTimer);
    if (currentAudioContext === audio) currentAudioContext = null;
    try { audio.destroy(); } catch (_) {}
    if (typeof hooks.onEnded === 'function') hooks.onEnded();
  });
  audio.onError((err) => {
    if (fallbackTimer) clearTimeout(fallbackTimer);
    if (currentAudioContext === audio) currentAudioContext = null;
    try { audio.destroy(); } catch (_) {}
    if (typeof hooks.onError === 'function') hooks.onError(err);
  });

  fallbackTimer = setTimeout(startOnce, 150);
  return audio;
}

function speakText(text, options = {}) {
  const {
    voiceType = 'female',
    speed = 3,
    temperature,
    top_p,
    top_k,
    onSuccess,
    onError,
    onComplete
  } = options;

  const cleanText = String(text || '').replace(/[\n\r]/g, ' ').trim();
  if (!cleanText) {
    if (typeof onError === 'function') onError({ errMsg: '文本内容为空' });
    if (typeof onComplete === 'function') onComplete();
    return null;
  }

  if (isDemoMode()) {
    if (typeof onError === 'function') onError({ errMsg: '演示模式暂不请求语音服务' });
    if (typeof onComplete === 'function') onComplete();
    return null;
  }

  const apiBase = getApiBase();
  if (!apiBase) {
    if (typeof onError === 'function') onError({ errMsg: '未配置翻译服务地址' });
    if (typeof onComplete === 'function') onComplete();
    return null;
  }

  stopSpeaking();
  cleanupOldTtsFiles();

  const voiceId = VOICE_MAP[voiceType] || voiceType || '2222';
  let formData = `text=${encodeURIComponent(cleanText)}&voice=${voiceId}&speed=${speed}`;
  if (temperature !== undefined) formData += `&temperature=${temperature}`;
  if (top_p !== undefined) formData += `&top_p=${top_p}`;
  if (top_k !== undefined) formData += `&top_k=${top_k}`;

  wx.request({
    url: `${apiBase}${ENDPOINTS.TTS}`,
    method: 'POST',
    header: {
      'Content-Type': 'application/x-www-form-urlencoded',
      ...getAuthHeaders()
    },
    data: formData,
    responseType: 'arraybuffer',
    timeout: TIMEOUT.TTS,
    success: (res) => {
      if (res.statusCode !== 200 || !res.data) {
        if (typeof onError === 'function') onError({ errMsg: '语音合成服务暂不可用', statusCode: res.statusCode });
        if (typeof onComplete === 'function') onComplete();
        return;
      }
      const fs = wx.getFileSystemManager();
      const tmpPath = `${wx.env.USER_DATA_PATH}/tts_${voiceId}_${Date.now()}.wav`;
      fs.writeFile({
        filePath: tmpPath,
        data: res.data,
        encoding: 'binary',
        success: () => {
          cleanupOldTtsFiles();
          playAudioFile(tmpPath, {
            onEnded: () => {
              if (typeof onSuccess === 'function') onSuccess({ audioPath: tmpPath });
              if (typeof onComplete === 'function') onComplete();
            },
            onError: (err) => {
              if (typeof onError === 'function') onError(err);
              if (typeof onComplete === 'function') onComplete();
            }
          });
        },
        fail: (err) => {
          if (typeof onError === 'function') onError({ errMsg: '保存音频失败', err });
          if (typeof onComplete === 'function') onComplete();
        }
      });
    },
    fail: (err) => {
      if (typeof onError === 'function') onError({ errMsg: '语音服务请求失败', err });
      if (typeof onComplete === 'function') onComplete();
    }
  });

  return { stop: stopSpeaking };
}

function getVoiceList() {
  return new Promise((resolve) => {
    const apiBase = getApiBase();
    if (isDemoMode() || !apiBase) {
      resolve([]);
      return;
    }
    wx.request({
      url: `${apiBase}${ENDPOINTS.TTS_VOICES}`,
      method: 'GET',
      header: getAuthHeaders(),
      timeout: TIMEOUT.DEFAULT,
      success: (res) => {
        if (res.statusCode === 200 && res.data && res.data.voices) {
          resolve(res.data.voices);
        } else {
          resolve([
            { id: '2222', name: '默认音色', description: '温暖女声' },
            { id: '4444', name: '沉稳音色', description: '成熟男声' }
          ]);
        }
      },
      fail: () => resolve([
        { id: '2222', name: '默认音色', description: '温暖女声' },
        { id: '4444', name: '沉稳音色', description: '成熟男声' }
      ])
    });
  });
}

module.exports = {
  speakText,
  playAudioFile,
  cleanupOldTtsFiles,
  getVoiceList,
  stopSpeaking,
  VOICE_MAP
};
