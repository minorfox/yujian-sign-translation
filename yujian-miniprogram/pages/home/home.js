const app = typeof getApp === 'function' ? getApp() : { globalData: {} };
const { i18n, t } = require('../../i18n/index');
const settingsManager = require('../../utils/settings-manager');
const api = require('../../utils/api');
const runtimeConfig = require('../../utils/runtime-config');
const { parseRecognitionEnvelope } = require('../../utils/recognition-response');
const { validateSelectedVideo, prepareVideoForUpload } = require('../../utils/media-upload');
const { speakText, stopSpeaking } = require('../../utils/tts');
const { ENDPOINTS, getApiBase, getSmplBase, getAuthHeaders, isDemoMode } = api;

function sanitizePhrases(phrases) {
  if (!Array.isArray(phrases)) return [];
  return phrases.map((p, index) => {
    if (typeof p === 'string') {
      const text = p;
      let type = 'daily';
      if (/帮助|救护车|紧急|医院/i.test(text)) type = 'urgent';
      else if (/证件|业务|多少钱|办理/i.test(text)) type = 'biz';
      return { text, type, id: `phrase_${index}` };
    }
    if (typeof p === 'object' && p !== null && p.text) {
      return {
        text: String(p.text),
        type: p.type || 'daily',
        id: p.id || `phrase_${index}`
      };
    }
    return { text: '...', type: 'daily', id: `phrase_${index}` };
  });
}

function measureScrollFlag(phrases) {
  return phrases.map((p) => {
    let width = 0;
    for (const char of String(p.text || '')) {
      width += char.charCodeAt(0) > 127 ? 2 : 1;
    }
    return { ...p, needScroll: width >= 12 };
  });
}

Page({
  data: {
    _pageClasses: '',
    demoMode: true,
    show3DGeneration: false,
    serverTtsEnabled: false,
    mode: 'normal',
    swiperIndex: 1, // 0=听障，1=普通
    settings: {},
    texts: {},
    fontStyleVars: '',
    contentVisible: true,
    showViewer: false,
    viewerText: '',
    inputText: '',
    rippleActive: false,
    statusBarHeight: 44,
    showPhraseModal: false,
    showKeyboardModal: false,
    keyboardInput: '',
    currentOutput: '',
    recognitionState: 'idle',
    recognitionError: '',
    recognitionWarnings: [],
    smplHistory: [],
    viewerVideoUrl: '',
    viewerTaskId: '',
    deafOutputHistory: [],
    quickPhrases: [],
    isEditingPhrases: false,
    showAddPhraseModal: false,
    newPhraseText: '',
    selectedPhraseType: 'daily',
    phraseTypes: [
      { value: 'urgent', label: '紧急' },
      { value: 'daily', label: '日常' },
      { value: 'biz', label: '业务' }
    ],
    SMPL_BASE: '',
    ENDPOINTS
  },

  onLoad() {
    const currentRuntimeConfig = runtimeConfig.getConfig();
    const appInst = typeof getApp === 'function' ? getApp() : app;
    this.setData({
      demoMode: currentRuntimeConfig.demoMode,
      show3DGeneration: runtimeConfig.is3DGenerationEnabled(),
      serverTtsEnabled: runtimeConfig.isServerTTSEnabled(),
      SMPL_BASE: currentRuntimeConfig.smplBase,
      _pageClasses: appInst && typeof appInst.getPageClasses === 'function' ? appInst.getPageClasses() : ''
    });

    const hasOnboarded = wx.getStorageSync('has_onboarded');
    if (!hasOnboarded) {
      wx.reLaunch({ url: '/pages/onboarding/onboarding' });
      return;
    }

    settingsManager.init();
    i18n.init();

    const settings = settingsManager.getSettings();
    this.setData({
      mode: settings.mode,
      swiperIndex: settings.mode === 'deaf' ? 0 : 1,
      settings
    });

    this.unsubscribeSettings = settingsManager.subscribe((newSettings) => {
      const currApp = typeof getApp === 'function' ? getApp() : app;
      this.setData({
        settings: newSettings,
        _pageClasses: currApp && typeof currApp.getPageClasses === 'function' ? currApp.getPageClasses() : ''
      });
      this.updateFontStyles();
    });

    this.updateTexts();
    this.updateFontStyles();
    this.refreshQuickPhrases();

    const windowInfo = wx.getWindowInfo();
    this.setData({
      statusBarHeight: windowInfo.statusBarHeight || 44,
      smplHistory: wx.getStorageSync('smplHistory') || [],
      deafOutputHistory: wx.getStorageSync('deafOutputHistory') || []
    });
  },

  onShow() {
    const currentRuntimeConfig = runtimeConfig.getConfig();
    const appInst = typeof getApp === 'function' ? getApp() : app;
    if (this.data.demoMode !== currentRuntimeConfig.demoMode) {
      this._recognitionRequestId = (this._recognitionRequestId || 0) + 1;
      wx.hideLoading();
      this.setData({
        currentOutput: '',
        recognitionState: 'idle',
        recognitionError: '',
        recognitionWarnings: []
      });
    }
    this.setData({
      demoMode: currentRuntimeConfig.demoMode,
      show3DGeneration: runtimeConfig.is3DGenerationEnabled(),
      serverTtsEnabled: runtimeConfig.isServerTTSEnabled(),
      SMPL_BASE: getSmplBase(),
      _pageClasses: appInst && typeof appInst.getPageClasses === 'function' ? appInst.getPageClasses() : ''
    });

    // 同步结果页或设置页对常用语的变更
    this.refreshQuickPhrases();

    const currentSettings = settingsManager.getSettings();
    const settingsChanged = (
      currentSettings.mode !== this.data.mode ||
      currentSettings.fontSize !== this.data.settings.fontSize ||
      currentSettings.language !== this.data.settings.language
    );

    if (settingsChanged) {
      this.setData({
        mode: currentSettings.mode,
        swiperIndex: currentSettings.mode === 'deaf' ? 0 : 1,
        settings: currentSettings,
        contentVisible: true
      });
      i18n.init();
      this.updateTexts();
      this.updateFontStyles();
    }
  },

  onSettingsChange(newSettings) {
    this.setData({
      settings: newSettings,
      mode: newSettings.mode,
      swiperIndex: newSettings.mode === 'deaf' ? 0 : 1
    });
    this.updateTexts();
    this.updateFontStyles();
  },

  onUnload() {
    this._recognitionRequestId = (this._recognitionRequestId || 0) + 1;
    if (this.unsubscribeSettings) {
      this.unsubscribeSettings();
    }
    if (this._contentTimer) {
      clearTimeout(this._contentTimer);
      this._contentTimer = null;
    }
    stopSpeaking();
  },

  refreshQuickPhrases() {
    const rawCustom = wx.getStorageSync('customPhrases') || [];
    const customPhrases = sanitizePhrases(rawCustom).filter(p => p.id && p.id.startsWith('custom_'));
    if (customPhrases.length !== rawCustom.length) {
      wx.setStorageSync('customPhrases', customPhrases);
    }
    const defaultPhrases = this.getTranslatedPhrases();
    const defaultTexts = new Set(defaultPhrases.map(p => p.text));
    const merged = [...defaultPhrases, ...customPhrases.filter(p => !defaultTexts.has(p.text))];
    this.setData({ quickPhrases: measureScrollFlag(merged) });
  },

  getTranslatedPhrases() {
    return [
      { text: t('phrase.help') || '请问可以帮我一下吗', type: 'urgent', id: 'p1' },
      { text: t('phrase.business') || '我要办理业务', type: 'biz', id: 'p6' }
    ];
  },

  updateTexts() {
    const prefix = this.data.mode === 'deaf' ? 'home.deaf' : 'home.normal';
    this.setData({
      texts: {
        normalMode: t('home.mode.normal') || '普通模式',
        deafMode: t('home.mode.deaf') || '听障模式',
        title: t(`${prefix}.title`) || '语见',
        inputPlaceholder: t(`${prefix}.input.placeholder`) || '输入想要表达的内容...',
        playButton: t(`${prefix}.button.play`) || '展示并朗读',
        quickPhrasesTitle: t('home.deaf.quickPhrases') || '快捷短语',
        settings: t('home.settings') || '设置',
        currentOutput: t('home.currentOutput') || '当前展示文本',
        outputHint: t('home.outputHint') || '拍摄手语或输入文字后将显示在这里',
        play: t('home.play') || '展示/朗读',
        shoot: t('home.shoot') || '识别手语',
        send: t('home.send') || '确认',
        cancel: t('home.cancel') || '取消',
        close: t('home.close') || '关闭',
        phrasesTitle: t('home.phrases.title') || '快捷短语',
        keyboardTitle: t('home.keyboard.title') || '文字输入',
        quickPhrases: t('home.quickPhrases') || '快捷短语',
        type: t('home.type') || '文字输入',
        normalHint: t('home.normal.hint') || '手语视频识别',
        normalSubHint: t('home.normal.subHint') || '拍摄或从相册选择手语视频，转换为可编辑文字',
        generateSign: t('home.normal.generateSign') || '生成手语动画',
        signRecognition: t('home.normal.signRecognition') || '手语识别',
        signRecognitionDesc: t('home.normal.signRecognitionDesc') || '拍摄或上传手语视频转为文字'
      }
    });
    this.refreshQuickPhrases();
  },

  updateFontStyles() {
    const config = settingsManager.getFontSizeConfig();
    const scale = this.data.mode === 'deaf' ? 1.2 : 1;
    this.setData({
      fontStyleVars: `
        --font-body: ${Math.round(config.body * scale)}rpx;
        --font-display: ${Math.round(config.display * scale)}rpx;
        --font-caption: ${Math.round(config.caption * scale)}rpx;
      `
    });
  },

  switchMode() {
    const newMode = this.data.mode === 'normal' ? 'deaf' : 'normal';
    const newIndex = newMode === 'deaf' ? 0 : 1;
    settingsManager.set('mode', newMode);
    this.setData({ mode: newMode, swiperIndex: newIndex });
    this.updateTexts();
    this.updateFontStyles();
  },

  onSwiperChange(e) {
    const idx = e.detail.current;
    const newMode = idx === 0 ? 'deaf' : 'normal';
    if (newMode === this.data.mode) return;
    settingsManager.set('mode', newMode);
    this.setData({ mode: newMode, swiperIndex: idx });
    this.updateTexts();
    this.updateFontStyles();
  },

  openCameraDirect() {
    wx.navigateTo({ url: '/pages/camera/camera' });
  },

  chooseAlbumVideo() {
    if (!wx.canIUse || !wx.canIUse('chooseMedia')) {
      wx.showToast({ title: '当前版本不支持选择媒体功能', icon: 'none' });
      return;
    }
    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType: ['album'],
      maxDuration: 60,
      camera: 'back',
      success: (res) => {
        const tempFile = res.tempFiles && res.tempFiles[0];
        const checked = validateSelectedVideo(tempFile);
        if (!checked.ok) {
          wx.showToast({ title: checked.message, icon: 'none' });
          return;
        }
        wx.navigateTo({
          url: `/pages/analysis_result/analysis_result?videoPath=${encodeURIComponent(checked.filePath)}&thumbPath=${encodeURIComponent(checked.thumbPath)}`
        });
      },
      fail: (err) => {
        if (!err || !err.errMsg || !err.errMsg.includes('cancel')) {
          wx.showToast({ title: '选择视频失败', icon: 'none' });
        }
      }
    });
  },

  openCamera() {
    wx.showActionSheet({
      itemList: ['从相册上传', '拍摄手语'],
      success: (res) => {
        if (res.tapIndex === 0) {
          this.chooseAlbumVideo();
        } else {
          this.openCameraDirect();
        }
      }
    });
  },

  onInputChange(e) {
    this.setData({ inputText: e.detail.value });
  },

  selectQuickPhrase(e) {
    const phrase = e.currentTarget.dataset.phrase;
    this.saveDeafOutput(phrase);
    this.setData({ currentOutput: phrase, inputText: '' });
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
    if (runtimeConfig.isServerTTSEnabled() && !isDemoMode()) {
      this._playTTS(phrase);
    }
  },

  playDeafTTS() {
    const text = String(this.data.inputText || '').trim();
    if (!text) {
      wx.showToast({ title: '请输入文字', icon: 'none' });
      return;
    }
    this.setData({ rippleActive: true });
    setTimeout(() => this.setData({ rippleActive: false }), 600);
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });

    this.saveDeafOutput(text);
    this.setData({ currentOutput: text, inputText: '' });

    if (runtimeConfig.isServerTTSEnabled() && !isDemoMode()) {
      this._playTTS(text);
    } else {
      wx.showToast({ title: '已大字展示', icon: 'none' });
    }
  },

  copyCurrentOutput() {
    const text = String(this.data.currentOutput || '').trim();
    if (!text) {
      wx.showToast({ title: '暂无可复制的内容', icon: 'none' });
      return;
    }
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '已复制', icon: 'success' })
    });
  },

  saveDeafOutput(text) {
    const newRecord = {
      id: Date.now(),
      text,
      time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      timestamp: Date.now()
    };
    const updatedHistory = [newRecord, ...(this.data.deafOutputHistory || [])].slice(0, 3);
    this.setData({ deafOutputHistory: updatedHistory });
    wx.setStorageSync('deafOutputHistory', updatedHistory);
  },

  _playTTS(text) {
    speakText(text, {
      voiceType: 'female',
      speed: 3,
      onError: () => {
        wx.showToast({ title: '语音服务暂不可用', icon: 'none' });
      }
    });
  },

  generateSignLanguage() {
    const text = String(this.data.inputText || '').trim();
    if (!text) {
      wx.showToast({ title: '请输入文字', icon: 'none' });
      return;
    }
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });

    if (isDemoMode()) {
      this.setData({
        showViewer: true,
        viewerText: text,
        viewerTaskId: '',
        viewerVideoUrl: '',
        inputText: ''
      });
      return;
    }

    const smplBase = getSmplBase();
    if (!smplBase) {
      wx.showToast({ title: '请先在设置中配置 3D 生成服务', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '正在提交任务...', mask: true });
    wx.request({
      url: `${smplBase}${ENDPOINTS.SMPL_GENERATE}`,
      method: 'POST',
      header: {
        'Content-Type': 'application/json',
        ...getAuthHeaders()
      },
      data: { text },
      success: (res) => {
        wx.hideLoading();
        if (res.statusCode === 200 && res.data && res.data.task_id) {
          this.setData({
            showViewer: true,
            viewerText: text,
            viewerTaskId: res.data.task_id,
            viewerVideoUrl: ''
          });
        } else {
          wx.showToast({ title: '提交任务失败，请稍后重试', icon: 'none' });
        }
      },
      fail: () => {
        wx.hideLoading();
        wx.showToast({ title: '网络错误，请稍后重试', icon: 'none' });
      }
    });
  },

  closeViewer() {
    this.setData({ showViewer: false });
  },

  onSmplComplete(e) {
    const { videoUrl, text, taskId } = e.detail;
    const newRecord = {
      id: Date.now(),
      text,
      time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      timestamp: Date.now(),
      videoUrl,
      taskId: taskId || ''
    };
    const updatedHistory = [newRecord, ...(this.data.smplHistory || [])].slice(0, 3);
    this.setData({ smplHistory: updatedHistory });
    wx.setStorageSync('smplHistory', updatedHistory);
  },

  onSmplCancel() {
    wx.showToast({ title: '已取消生成', icon: 'none', duration: 1500 });
  },

  showQuickPhrases() { this.setData({ showPhraseModal: true }); },
  hidePhraseModal() { this.setData({ showPhraseModal: false }); },

  usePhrase(e) {
    const phrase = e.currentTarget.dataset.phrase;
    this.setData({ inputText: phrase, currentOutput: phrase, showPhraseModal: false });
  },

  openKeyboard() { this.setData({ showKeyboardModal: true, keyboardInput: '' }); },
  hideKeyboardModal() { this.setData({ showKeyboardModal: false }); },
  onKeyboardInput(e) { this.setData({ keyboardInput: e.detail.value }); },

  sendKeyboardText() {
    const text = String(this.data.keyboardInput || '').trim();
    if (text) {
      this.setData({ inputText: text, currentOutput: text });
    }
    this.hideKeyboardModal();
  },

  toggleEditPhrases() {
    this.setData({ isEditingPhrases: !this.data.isEditingPhrases });
  },

  showAddPhraseModal() {
    this.setData({
      showAddPhraseModal: true,
      newPhraseText: '',
      selectedPhraseType: 'daily'
    });
  },

  hideAddPhraseModal() {
    this.setData({ showAddPhraseModal: false });
  },

  onNewPhraseInput(e) {
    this.setData({ newPhraseText: e.detail.value });
  },

  selectPhraseType(e) {
    this.setData({ selectedPhraseType: e.currentTarget.dataset.value });
  },

  addCustomPhrase() {
    const { newPhraseText, selectedPhraseType, quickPhrases } = this.data;
    const trimmedText = String(newPhraseText || '').trim();
    if (!trimmedText) {
      wx.showToast({ title: '请输入内容', icon: 'none' });
      return;
    }
    if (quickPhrases.some(p => p.text === trimmedText)) {
      wx.showToast({ title: '该短语已存在', icon: 'none' });
      return;
    }
    if (quickPhrases.length >= 15) {
      wx.showToast({ title: '最多添加 15 个常用语', icon: 'none' });
      return;
    }

    const newPhrase = {
      text: trimmedText,
      type: selectedPhraseType,
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
    };
    const updatedPhrases = measureScrollFlag([...quickPhrases, newPhrase]);
    const customPhrases = updatedPhrases.filter(p => p.id.startsWith('custom_'));
    wx.setStorageSync('customPhrases', customPhrases);

    this.setData({
      quickPhrases: updatedPhrases,
      showAddPhraseModal: false,
      newPhraseText: ''
    });
    wx.showToast({ title: '添加成功', icon: 'success' });
  },

  deleteQuickPhrase(e) {
    const { index } = e.currentTarget.dataset;
    const { quickPhrases } = this.data;
    const phraseToDelete = quickPhrases[index];
    if (!phraseToDelete || !phraseToDelete.id.startsWith('custom_')) {
      wx.showToast({ title: '系统短语不可删除', icon: 'none' });
      return;
    }
    wx.showModal({
      title: '删除短语',
      content: `确定删除“${phraseToDelete.text}”吗？`,
      confirmColor: '#ff4d4f',
      success: (res) => {
        if (res.confirm) {
          const updatedPhrases = quickPhrases.filter((_, i) => i !== index);
          const customPhrases = updatedPhrases.filter(p => p.id.startsWith('custom_'));
          wx.setStorageSync('customPhrases', customPhrases);
          this.setData({ quickPhrases: updatedPhrases });
          wx.showToast({ title: '已删除', icon: 'success' });
        }
      }
    });
  },

  openCameraForDeaf() {
    wx.showActionSheet({
      itemList: ['从相册上传', '拍摄手语'],
      success: (res) => {
        if (res.tapIndex === 0) {
          this.chooseVideoForSign();
        } else {
          wx.navigateTo({ url: '/pages/camera/camera?from=deaf' });
        }
      }
    });
  },

  chooseVideoForSign() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType: ['album'],
      maxDuration: 60,
      success: (res) => {
        const tempFile = res.tempFiles && res.tempFiles[0];
        const checked = validateSelectedVideo(tempFile);
        if (!checked.ok) {
          wx.showToast({ title: checked.message, icon: 'none' });
          return;
        }
        this.recognizeSignLanguage(checked.filePath);
      },
      fail: (err) => {
        if (!err || !err.errMsg || !err.errMsg.includes('cancel')) {
          wx.showToast({ title: '选择视频失败', icon: 'none' });
        }
      }
    });
  },

  recognizeSignLanguage(videoPath) {
    const requestId = this._recognitionRequestId = (this._recognitionRequestId || 0) + 1;
    const demoMode = isDemoMode();
    const isCurrent = () => this._recognitionRequestId === requestId && isDemoMode() === demoMode;
    this._lastRecognitionPath = videoPath;
    this.setData({
      currentOutput: '',
      demoMode,
      recognitionState: 'processing',
      recognitionError: '',
      recognitionWarnings: []
    });

    const fail = (message) => {
      if (!isCurrent()) return;
      wx.hideLoading();
      this.setData({
        currentOutput: '',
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
      wx.showLoading({ title: '演示识别中...', mask: true });
      setTimeout(() => {
        if (!isCurrent()) return;
        const result = runtimeConfig.DEMO_DATA.recognitionText;
        wx.hideLoading();
        this.saveDeafOutput(result);
        this.setData({ currentOutput: result, recognitionState: 'demo' });
        wx.showToast({ title: '演示识别完成', icon: 'success' });
      }, 900);
      return;
    }

    const apiBase = getApiBase();
    if (!apiBase) {
      fail('请先配置有效的 HTTPS 翻译服务地址');
      return;
    }

    wx.showLoading({ title: '识别中...', mask: true });

    prepareVideoForUpload(videoPath, (prepared) => {
      if (!isCurrent()) return;
      wx.uploadFile({
        url: `${apiBase}${ENDPOINTS.SIGN_RECOGNITION}`,
        filePath: prepared.filePath,
        name: 'file',
        header: getAuthHeaders(),
        timeout: 60000,
        success: (res) => {
          if (!isCurrent()) return;
          wx.hideLoading();
          let parsed;
          try {
            parsed = parseRecognitionEnvelope(res);
          } catch (error) {
            fail(error.message);
            return;
          }
          this.saveDeafOutput(parsed.text);
          this.setData({
            currentOutput: parsed.text,
            recognitionWarnings: parsed.warnings,
            recognitionState: 'success'
          });
          wx.showToast({ title: '模型处理完成', icon: 'success' });
        },
        fail: () => fail('视频上传失败，请检查网络后重试')
      });
    });
  },

  retryRecognition() {
    this.recognizeSignLanguage(this._lastRecognitionPath);
  },

  navigateToSettings() {
    wx.navigateTo({ url: '/pages/settings/settings' });
  }
});
