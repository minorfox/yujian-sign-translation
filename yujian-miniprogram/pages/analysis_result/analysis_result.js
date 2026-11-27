const { ENDPOINTS, getApiBase, isDemoMode } = require('../../utils/api');
const runtimeConfig = require('../../utils/runtime-config');
const { parseRecognitionResponse } = require('../../utils/recognition-response');
function decodeMediaPath(value) {
  if (!value) return '';
  try { return decodeURIComponent(value); } catch (_) { return value; }
}

// 当前环境配置
const ENV = require('../../utils/api').CURRENT_ENV;
const isDev = ENV === 'development';

Page({
  data: {
    chatTexts: '',
    showVoiceOptions: false,
    selectedVoice: null,
    convertingText: "以下翻译结果仅供参考",
    audioContext: null,
    videoPath: '',
    thumbPath: '',
    progress: 0,
    maleAudioUrl: '',
    femaleAudioUrl: '',
    statusBarHeight: 44,
    demoMode: true,
    recognitionState: 'idle',
    recognitionError: ''
  },
  onLoad: function (options) {
    // 获取状态栏高度
    const windowInfo = wx.getWindowInfo()
    this.setData({
      statusBarHeight: windowInfo.statusBarHeight,
      demoMode: isDemoMode()
    })

    if (options.videoPath) {
      this.setData({
        videoPath: decodeMediaPath(options.videoPath),
        thumbPath: decodeMediaPath(options.thumbPath)
      });
      this.callSignLanguageTranslation();
    }
  },
  callSignLanguageTranslation: function () {
    const videoPath = this.data.videoPath;
    const requestId = this._translationRequestId = (this._translationRequestId || 0) + 1;
    const demoMode = isDemoMode();
    const isCurrent = () => this._translationRequestId === requestId && isDemoMode() === demoMode;
    for (const key of ['maleAudioContext', 'femaleAudioContext']) {
      if (this.data[key]) {
        try { this.data[key].stop(); this.data[key].destroy(); } catch (error) {}
        this.setData({ [key]: null });
      }
    }
    this.setData({ progress: 20, chatTexts: '', maleAudioUrl: '', femaleAudioUrl: '',
      selectedVoice: null, demoMode, recognitionState: 'processing', recognitionError: '' });
    const fail = message => {
      if (!isCurrent()) return;
      this.setData({ progress: 0, chatTexts: '', recognitionState: 'error', recognitionError: message });
      wx.showToast({ title: message, icon: 'none' });
    };
    if (!videoPath) { fail('请先选择或录制视频'); return; }

    if (demoMode) {
      setTimeout(() => { if (isCurrent()) this.setData({ progress: 55 }); }, 350);
      setTimeout(() => {
        if (!isCurrent()) return;
        this.setData({
          chatTexts: runtimeConfig.DEMO_DATA.recognitionText,
          progress: 100, recognitionState: 'demo'
        });
        wx.vibrateShort({ type: 'light' });
      }, 900);
      return;
    }

    const apiBase = getApiBase();
    if (!apiBase) {
      fail('请先配置有效的 HTTPS 翻译服务地址');
      return;
    }

    wx.uploadFile({
      url: `${apiBase}${ENDPOINTS.SIGN_RECOGNITION}`,
      filePath: videoPath,
      name: 'file',
      timeout: 60000,
      success: (res) => {
        if (!isCurrent()) return;
        let resultText;
        try { resultText = parseRecognitionResponse(res); }
        catch (error) { fail(error.message); return; }
        this.setData({ chatTexts: resultText, progress: 100, recognitionState: 'success' });
        this.generateBothVoices(resultText.replace(/[？?]/g, ''));
      },
      fail: () => fail('视频上传失败，请检查网络后重试')
    });
  },

  generateBothVoices: function (text) {
    if (isDemoMode()) {
      this.setData({ progress: 100 });
      return;
    }
    // 男声、女声并发请求（voice id 参考API文档音色列表）
    this.callTextToSpeech(text, '4444', (maleUrl) => {
      this.setData({ maleAudioUrl: maleUrl });
    });
    this.callTextToSpeech(text, '2222', (femaleUrl) => {
      this.setData({ femaleAudioUrl: femaleUrl, progress: 100 });
    });
  },

  // 新API: POST /tts，multipart/form-data，直接返回 WAV 音频流
  // 微信小程序用 wx.request + responseType:'arraybuffer' + writeFile 写入临时路径
  callTextToSpeech: function (text, voice, callback) {
    const requestId = this._translationRequestId;
    const apiBase = getApiBase();
    if (!apiBase) {
      wx.showToast({ title: '请先配置翻译服务地址', icon: 'none' });
      return;
    }
    const label = voice === '4444' ? '男声' : '女声';
    wx.request({
      url: `${apiBase}${ENDPOINTS.TTS}`,
      method: 'POST',
      header: { 'Content-Type': 'application/x-www-form-urlencoded' },
      data: `text=${encodeURIComponent(text)}&voice=${voice}&speed=3`,
      responseType: 'arraybuffer',
      timeout: 60000,
      success: (res) => {
        if (requestId !== this._translationRequestId) return;
        if (res.statusCode !== 200 || !res.data) {
          wx.showToast({ title: `${label}语音合成失败`, icon: 'none' });
          return;
        }
        // 将 arraybuffer 写入临时文件
        const fs = wx.getFileSystemManager();
        const tmpPath = `${wx.env.USER_DATA_PATH}/tts_${voice}_${Date.now()}.wav`;
        fs.writeFile({
          filePath: tmpPath,
          data: res.data,
          encoding: 'binary',
          success: () => {
            console.log(`${label}音频已保存:`, tmpPath);
            if (requestId === this._translationRequestId && callback) callback(tmpPath);
          },
          fail: (err) => {
            wx.showToast({ title: `${label}保存音频失败`, icon: 'none' });
            console.error('writeFile失败:', err);
          }
        });
      },
      fail: (err) => {
        wx.showToast({ title: `${label}请求失败`, icon: 'none' });
        console.error('TTS请求失败:', err);
      }
    });
  },
  playMaleVoice: function (e) {
    const audioUrl = this.data.maleAudioUrl;
    if (audioUrl) {
      // 先销毁旧的男声音频上下文
      if (this.data.maleAudioContext) {
        try {
          this.data.maleAudioContext.stop();
          this.data.maleAudioContext.destroy();
        } catch (e) {}
      }
      const audioContext = wx.createInnerAudioContext();
      audioContext.src = audioUrl;

      // 监听可以播放事件
      audioContext.onCanplay(() => {
        audioContext.play();
      });

      // 监听播放完成
      audioContext.onEnded(() => {
        setTimeout(() => {
          try {
            audioContext.destroy();
          } catch (e) {}
          this.setData({ maleAudioContext: null });
        }, 100);
      });

      // 监听播放错误
      audioContext.onError((err) => {
        console.error('男声播放失败:', err);
        try {
          audioContext.destroy();
        } catch (e) {}
        this.setData({ maleAudioContext: null });
        wx.showToast({ title: '播放失败', icon: 'none' });
      });

      // 延迟播放，确保资源加载完成
      setTimeout(() => {
        audioContext.play();
      }, 100);

      this.setData({
        maleAudioContext: audioContext,
        selectedVoice: 'male',
      });
    } else {
      wx.showToast({
        title: '音频文件未准备好，请稍候再试',
        icon: 'none'
      });
    }
  },
  playFemaleVoice: function (e) {
    const audioUrl = this.data.femaleAudioUrl;
    if (audioUrl) {
      // 先销毁旧的女声音频上下文
      if (this.data.femaleAudioContext) {
        try {
          this.data.femaleAudioContext.stop();
          this.data.femaleAudioContext.destroy();
        } catch (e) {}
      }
      const audioContext = wx.createInnerAudioContext();
      audioContext.src = audioUrl;

      // 监听可以播放事件
      audioContext.onCanplay(() => {
        audioContext.play();
      });

      // 监听播放完成
      audioContext.onEnded(() => {
        setTimeout(() => {
          try {
            audioContext.destroy();
          } catch (e) {}
          this.setData({ femaleAudioContext: null });
        }, 100);
      });

      // 监听播放错误
      audioContext.onError((err) => {
        console.error('女声播放失败:', err);
        try {
          audioContext.destroy();
        } catch (e) {}
        this.setData({ femaleAudioContext: null });
        wx.showToast({ title: '播放失败', icon: 'none' });
      });

      // 延迟播放，确保资源加载完成
      setTimeout(() => {
        audioContext.play();
      }, 100);

      this.setData({
        femaleAudioContext: audioContext,
        selectedVoice: 'female',
      });
    } else {
      wx.showToast({
        title: '音频文件未准备好，请稍候再试',
        icon: 'none'
      });
    }
  },
  saveToCommonPhrases() {
    if (!['success', 'demo'].includes(this.data.recognitionState) || !this.data.chatTexts.trim()) {
      wx.showToast({ title: '暂无可保存的识别结果', icon: 'none' });
      return;
    }
    // 保存信息到全局 gifList
    const app = getApp();
    const newGifInfo = {
      thumbPath: this.data.thumbPath,
      videoPath: this.data.videoPath,
      translationResult: this.data.chatTexts,
      maleAudioUrl: this.data.maleAudioUrl,
      femaleAudioUrl: this.data.femaleAudioUrl
    };
    app.globalData.gifList.push(newGifInfo);
    wx.showToast({
      title: '已保存至常用语',
      icon: 'success'
    });
    // 返回上一页，如果不存在则返回首页
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 });
    } else {
      wx.reLaunch({ url: '/pages/home/home' });
    }
  },
  confirmEdit: function (e) {
    if (this.data.recognitionState !== 'success' || !this.data.chatTexts.trim()) {
      wx.showToast({ title: '暂无可生成语音的识别结果', icon: 'none' });
      return;
    }
    if (isDemoMode()) {
      wx.showToast({ title: '演示模式暂不生成语音', icon: 'none' });
      return;
    }
    this.setData({
      maleAudioUrl: null,
      femaleAudioUrl: null,
      selectedVoice: null,
    });
    const newText = this.data.chatTexts;
    // 当确认编辑后，重新生成语音
    const cleanedText= newText.replace(/[？?]/g,'');
    this.generateBothVoices(cleanedText);
  },
  onChatTextInput: function (e) {
    const newText = e.detail.value;
    this.setData({
      chatTexts : newText
    });
  },
  onUnload: function () {
    this._translationRequestId = (this._translationRequestId || 0) + 1;
    // 销毁所有音频上下文，防止内存泄漏
    if (this.data.maleAudioContext) {
      this.data.maleAudioContext.destroy();
    }
    if (this.data.femaleAudioContext) {
      this.data.femaleAudioContext.destroy();
    }
    // 兼容旧代码
    if (this.data.audioContext) {
      this.data.audioContext.destroy();
    }
  },
  goBack: function () {
    wx.navigateBack({ delta: 1 });
  }
});
