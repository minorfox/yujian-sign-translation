const { ENDPOINTS, getApiBase, getAuthHeaders, isDemoMode } = require('../../utils/api');
const runtimeConfig = require('../../utils/runtime-config');
const { parseRecognitionEnvelope } = require('../../utils/recognition-response');
const { prepareVideoForUpload } = require('../../utils/media-upload');
const { playAudioFile, cleanupOldTtsFiles, stopSpeaking } = require('../../utils/tts');

function decodeMediaPath(value) {
  if (!value) return '';
  try { return decodeURIComponent(value); } catch (_) { return value; }
}

Page({
  data: {
    _pageClasses: '',
    chatTexts: '',
    selectedVoice: null,
    convertingText: '以下识别结果支持编辑、复制与保存',
    videoPath: '',
    thumbPath: '',
    progress: 0,
    maleAudioUrl: '',
    femaleAudioUrl: '',
    maleTextSnapshot: '',
    femaleTextSnapshot: '',
    synthesizingVoice: '',
    statusBarHeight: 44,
    demoMode: true,
    serverTtsEnabled: false,
    recognitionState: 'idle',
    recognitionError: '',
    recognitionWarnings: []
  },

  onLoad(options) {
    const windowInfo = wx.getWindowInfo();
    const app = typeof getApp === 'function' ? getApp() : null;
    this.setData({
      statusBarHeight: windowInfo.statusBarHeight || 44,
      demoMode: isDemoMode(),
      serverTtsEnabled: runtimeConfig.isServerTTSEnabled(),
      _pageClasses: app && typeof app.getPageClasses === 'function' ? app.getPageClasses() : ''
    });

    if (options && options.videoPath) {
      this.setData({
        videoPath: decodeMediaPath(options.videoPath),
        thumbPath: decodeMediaPath(options.thumbPath)
      });
      this.callSignLanguageTranslation();
    }
  },

  onShow() {
    const app = typeof getApp === 'function' ? getApp() : null;
    if (app && typeof app.getPageClasses === 'function') {
      this.setData({ _pageClasses: app.getPageClasses() });
    }
  },

  callSignLanguageTranslation() {
    const videoPath = this.data.videoPath;
    const requestId = this._translationRequestId = (this._translationRequestId || 0) + 1;
    const demoMode = isDemoMode();
    const isCurrent = () => this._translationRequestId === requestId && isDemoMode() === demoMode;

    stopSpeaking();
    this.setData({
      progress: 20,
      chatTexts: '',
      maleAudioUrl: '',
      femaleAudioUrl: '',
      maleTextSnapshot: '',
      femaleTextSnapshot: '',
      synthesizingVoice: '',
      selectedVoice: null,
      demoMode,
      serverTtsEnabled: runtimeConfig.isServerTTSEnabled(),
      recognitionState: 'processing',
      recognitionError: '',
      recognitionWarnings: []
    });

    const fail = (message) => {
      if (!isCurrent()) return;
      this.setData({
        progress: 0,
        chatTexts: '',
        recognitionState: 'error',
        recognitionError: message,
        recognitionWarnings: []
      });
      wx.showToast({ title: message, icon: 'none' });
    };

    if (!videoPath) {
      fail('请先选择或录制视频');
      return;
    }

    if (demoMode) {
      setTimeout(() => { if (isCurrent()) this.setData({ progress: 55 }); }, 350);
      setTimeout(() => {
        if (!isCurrent()) return;
        this.setData({
          chatTexts: runtimeConfig.DEMO_DATA.recognitionText,
          progress: 100,
          recognitionState: 'demo'
        });
        if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
      }, 900);
      return;
    }

    const apiBase = getApiBase();
    if (!apiBase) {
      fail('请先配置有效的 HTTPS 翻译服务地址');
      return;
    }

    prepareVideoForUpload(videoPath, (prepared) => {
      if (!isCurrent()) return;
      this.setData({ progress: 40 });
      wx.uploadFile({
        url: `${apiBase}${ENDPOINTS.SIGN_RECOGNITION}`,
        filePath: prepared.filePath,
        name: 'file',
        header: getAuthHeaders(),
        timeout: 60000,
        success: (res) => {
          if (!isCurrent()) return;
          let parsed;
          try {
            parsed = parseRecognitionEnvelope(res);
          } catch (error) {
            fail(error.message);
            return;
          }
          // 识别成功后不再自动并发触发未部署的 /tts 请求，改为用户点击朗读时按需单请求合成
          this.setData({
            chatTexts: parsed.text,
            recognitionWarnings: parsed.warnings,
            progress: 100,
            recognitionState: 'success'
          });
          if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
        },
        fail: () => fail('视频上传失败，请检查网络后重试')
      });
    });
  },

  _requestAndPlayVoice(voiceKey) {
    const cleanText = String(this.data.chatTexts || '').replace(/[？?]/g, '').trim();
    if (!cleanText) {
      wx.showToast({ title: '暂无可朗读的文本', icon: 'none' });
      return;
    }
    if (isDemoMode()) {
      wx.showToast({ title: '演示模式暂不请求语音服务', icon: 'none' });
      return;
    }
    const isMale = voiceKey === 'male';
    const cachedUrl = isMale ? this.data.maleAudioUrl : this.data.femaleAudioUrl;
    const cachedText = isMale ? this.data.maleTextSnapshot : this.data.femaleTextSnapshot;

    if (cachedUrl && cachedText === cleanText) {
      this._playLocalAudio(cachedUrl, voiceKey);
      return;
    }

    const voiceId = isMale ? '4444' : '2222';
    this.callTextToSpeech(cleanText, voiceId, (audioPath) => {
      if (isMale) {
        this.setData({ maleAudioUrl: audioPath, maleTextSnapshot: cleanText });
      } else {
        this.setData({ femaleAudioUrl: audioPath, femaleTextSnapshot: cleanText });
      }
      this._playLocalAudio(audioPath, voiceKey);
    });
  },

  _playLocalAudio(audioPath, voiceKey) {
    this.setData({ selectedVoice: voiceKey });
    playAudioFile(audioPath, {
      onEnded: () => {
        if (this.data.selectedVoice === voiceKey) {
          this.setData({ selectedVoice: null });
        }
      },
      onError: () => {
        if (this.data.selectedVoice === voiceKey) {
          this.setData({ selectedVoice: null });
        }
        wx.showToast({ title: '音频播放失败', icon: 'none' });
      }
    });
  },

  callTextToSpeech(text, voice, callback) {
    const requestId = this._translationRequestId;
    const apiBase = getApiBase();
    if (!apiBase) {
      wx.showToast({ title: '请先配置翻译服务地址', icon: 'none' });
      return;
    }
    const label = voice === '4444' ? '男声' : '女声';
    const voiceKey = voice === '4444' ? 'male' : 'female';
    this.setData({ synthesizingVoice: voiceKey });

    wx.request({
      url: `${apiBase}${ENDPOINTS.TTS}`,
      method: 'POST',
      header: {
        'Content-Type': 'application/x-www-form-urlencoded',
        ...getAuthHeaders()
      },
      data: `text=${encodeURIComponent(text)}&voice=${voice}&speed=3`,
      responseType: 'arraybuffer',
      timeout: 30000,
      success: (res) => {
        if (requestId !== this._translationRequestId) return;
        this.setData({ synthesizingVoice: '' });
        if (res.statusCode !== 200 || !res.data) {
          wx.showToast({ title: `${label}语音服务暂不可用`, icon: 'none' });
          return;
        }
        const fs = wx.getFileSystemManager();
        const tmpPath = `${wx.env.USER_DATA_PATH}/tts_${voice}_${Date.now()}.wav`;
        fs.writeFile({
          filePath: tmpPath,
          data: res.data,
          encoding: 'binary',
          success: () => {
            cleanupOldTtsFiles();
            if (requestId === this._translationRequestId && typeof callback === 'function') {
              callback(tmpPath);
            }
          },
          fail: () => {
            wx.showToast({ title: `${label}保存音频失败`, icon: 'none' });
          }
        });
      },
      fail: () => {
        if (requestId !== this._translationRequestId) return;
        this.setData({ synthesizingVoice: '' });
        wx.showToast({ title: `${label}语音请求失败`, icon: 'none' });
      }
    });
  },

  playMaleVoice() {
    this._requestAndPlayVoice('male');
  },

  playFemaleVoice() {
    this._requestAndPlayVoice('female');
  },

  copyResult() {
    const text = String(this.data.chatTexts || '').trim();
    if (!text) {
      wx.showToast({ title: '暂无可复制的内容', icon: 'none' });
      return;
    }
    wx.setClipboardData({
      data: text,
      success: () => {
        wx.showToast({ title: '已复制到剪贴板', icon: 'success' });
      }
    });
  },

  saveToCommonPhrases() {
    const text = String(this.data.chatTexts || '').trim();
    if (!['success', 'demo'].includes(this.data.recognitionState) || !text) {
      wx.showToast({ title: '暂无可保存的识别结果', icon: 'none' });
      return;
    }
    // 持久化写入首页快捷短语共用的 customPhrases 存储（冷重启不丢失）
    let existing = [];
    try {
      const raw = wx.getStorageSync('customPhrases');
      if (Array.isArray(raw)) existing = raw;
    } catch (_) {}

    if (existing.some(item => item && item.text === text)) {
      wx.showToast({ title: '该短语已在常用语中', icon: 'none' });
      return;
    }
    if (existing.length >= 13) {
      wx.showToast({ title: '自定义常用语已达上限', icon: 'none' });
      return;
    }

    const updated = [
      ...existing,
      {
        id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        text: text.slice(0, 40),
        type: 'daily'
      }
    ];
    wx.setStorageSync('customPhrases', updated);
    wx.showToast({ title: '已保存至常用语', icon: 'success' });

    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 });
    } else if (typeof wx.reLaunch === 'function') {
      wx.reLaunch({ url: '/pages/home/home' });
    }
  },

  confirmEdit() {
    this._requestAndPlayVoice('female');
  },

  onChatTextInput(e) {
    this.setData({
      chatTexts: e.detail.value
    });
  },

  onUnload() {
    this._translationRequestId = (this._translationRequestId || 0) + 1;
    stopSpeaking();
  },

  goBack() {
    wx.navigateBack({ delta: 1 });
  }
});
