/**
 * 设置页面
 * 集成 settingsManager、i18n、无障碍样式同步与开发者隐藏配置入口
 */

const { i18n, t, getSupportedLanguages, setLanguage } = require('../../i18n/index');
const settingsManager = require('../../utils/settings-manager');
const runtimeConfigManager = require('../../utils/runtime-config');
const envConfig = require('../../utils/env-config');
const { cleanupOldTtsFiles } = require('../../utils/tts');

Page({
  data: {
    _pageClasses: '',
    appVersion: envConfig.APP_VERSION || '1.1.0',
    showDevConfig: Boolean(envConfig.SHOW_DEV_CONFIG_BY_DEFAULT),
    settings: {
      language: 'zh-CN',
      fontSize: 'medium',
      mode: 'normal',
      highContrast: false,
      reduceMotion: false
    },
    languages: [],
    fontSizes: [],
    modes: [],
    showLangPicker: false,
    showFontPicker: false,
    showModePicker: false,
    languageName: '简体中文',
    fontSizeName: '中',
    modeName: '普通模式',
    statusBarHeight: 44,
    texts: {},
    runtimeConfig: {
      demoMode: true,
      apiBase: '',
      smplBase: '',
      apiToken: ''
    }
  },

  onLoad() {
    const windowInfo = wx.getWindowInfo();
    const app = typeof getApp === 'function' ? getApp() : null;
    this.setData({
      statusBarHeight: windowInfo.statusBarHeight || 44,
      _pageClasses: app && typeof app.getPageClasses === 'function' ? app.getPageClasses() : ''
    });

    settingsManager.init();
    i18n.init();

    const settings = settingsManager.getSettings();
    const runtimeConfig = runtimeConfigManager.getConfig();
    const languages = getSupportedLanguages();
    const fontSizes = settingsManager.getFontSizeOptions();
    const modes = [
      { value: 'normal', label: t('mode.normal') || '普通模式', desc: t('mode.normal.desc') || '适合一般用户使用' },
      { value: 'deaf', label: t('mode.deaf') || '听障模式', desc: t('mode.deaf.desc') || '提供大按钮与快捷沟通辅助' }
    ];

    this.setData({
      settings,
      languages,
      fontSizes,
      modes,
      runtimeConfig
    });

    this.updateTexts();
    this.updateDisplayNames();

    this.unsubscribe = settingsManager.subscribe((newSettings) => {
      const appInst = typeof getApp === 'function' ? getApp() : null;
      this.setData({
        settings: newSettings,
        _pageClasses: appInst && typeof appInst.getPageClasses === 'function' ? appInst.getPageClasses() : ''
      });
      this.updateDisplayNames();
    });
  },

  updateTexts() {
    const { fontSizes } = this.data;
    const updatedFontSizes = fontSizes.map(item => ({
      ...item,
      label: t(item.labelKey) || item.labelKey
    }));

    this.setData({
      fontSizes: updatedFontSizes,
      texts: {
        title: t('settings.title') || '设置',
        general: t('settings.general') || '通用设置',
        language: t('settings.language') || '语言',
        fontSize: t('settings.fontSize') || '字体大小',
        mode: t('settings.mode') || '使用模式',
        accessibility: t('settings.accessibility') || '无障碍',
        highContrast: t('settings.highContrast') || '高对比度',
        reduceMotion: t('settings.reduceMotion') || '减少动画',
        highContrastOn: t('settings.highContrastOn') || '高对比度已开启',
        highContrastOff: t('settings.highContrastOff') || '高对比度已关闭',
        reduceMotionOn: t('settings.reduceMotionOn') || '减少动画已开启',
        reduceMotionOff: t('settings.reduceMotionOff') || '减少动画已关闭',
        resetOnboarding: t('settings.resetOnboarding') || '重新进入新手引导',
        resetOnboardingConfirm: t('settings.resetOnboardingConfirm') || '确定要重新进入新手引导吗？',
        about: t('settings.about') || '关于',
        aboutApp: t('settings.aboutApp') || '关于语见',
        selectLanguage: t('settings.selectLanguage') || '选择语言',
        selectFontSize: t('settings.selectFontSize') || '选择字体大小',
        selectMode: t('settings.selectMode') || '选择使用模式',
        confirm: t('common.confirm') || '确认',
        cancel: t('common.cancel') || '取消',
        save: t('common.save') || '保存成功',
        ok: t('common.ok') || '知道了'
      }
    });
  },

  onUnload() {
    if (this.unsubscribe) {
      this.unsubscribe();
    }
  },

  onShow() {
    i18n.init();
    this.updateTexts();
    const settings = settingsManager.getSettings();
    const app = typeof getApp === 'function' ? getApp() : null;
    const modes = [
      { value: 'normal', label: t('mode.normal') || '普通模式', desc: t('mode.normal.desc') || '适合一般用户使用' },
      { value: 'deaf', label: t('mode.deaf') || '听障模式', desc: t('mode.deaf.desc') || '提供大按钮与快捷沟通辅助' }
    ];
    this.setData({
      settings,
      modes,
      runtimeConfig: runtimeConfigManager.getConfig(),
      _pageClasses: app && typeof app.getPageClasses === 'function' ? app.getPageClasses() : ''
    });
    this.updateDisplayNames();
  },

  updateDisplayNames() {
    const { settings, languages, fontSizes, modes } = this.data;
    const lang = languages.find(item => item.code === settings.language);
    const font = fontSizes.find(item => item.value === settings.fontSize);
    const mode = modes.find(item => item.value === settings.mode);

    this.setData({
      languageName: lang ? lang.nativeName : settings.language,
      fontSizeName: font ? font.label : settings.fontSize,
      modeName: mode ? mode.label : settings.mode
    });
  },

  showLanguagePicker() { this.setData({ showLangPicker: true }); },
  hideLanguagePicker() { this.setData({ showLangPicker: false }); },

  selectLanguage(e) {
    const lang = e.currentTarget.dataset.code;
    const langObj = this.data.languages.find(item => item.code === lang);
    settingsManager.set('language', lang);
    setLanguage(lang);

    const modes = [
      { value: 'normal', label: t('mode.normal') || '普通模式', desc: t('mode.normal.desc') || '适合一般用户使用' },
      { value: 'deaf', label: t('mode.deaf') || '听障模式', desc: t('mode.deaf.desc') || '提供大按钮与快捷沟通辅助' }
    ];
    this.updateTexts();
    this.setData({
      'settings.language': lang,
      languageName: langObj ? langObj.nativeName : lang,
      modes
    });
    this.updateDisplayNames();
    this.hideLanguagePicker();
    wx.showToast({ title: this.data.texts.save || '保存成功', icon: 'success', duration: 1500 });
  },

  showFontPicker() { this.setData({ showFontPicker: true }); },
  hideFontPicker() { this.setData({ showFontPicker: false }); },

  selectFontSize(e) {
    const size = e.currentTarget.dataset.value;
    const sizeObj = this.data.fontSizes.find(item => item.value === size);
    settingsManager.set('fontSize', size);
    this.setData({
      'settings.fontSize': size,
      fontSizeName: sizeObj ? sizeObj.label : size
    });
    this.hideFontPicker();
    wx.showToast({ title: this.data.texts.save || '保存成功', icon: 'success', duration: 1500 });
  },

  showModePicker() { this.setData({ showModePicker: true }); },
  hideModePicker() { this.setData({ showModePicker: false }); },

  selectMode(e) {
    const mode = e.currentTarget.dataset.value;
    const modeObj = this.data.modes.find(item => item.value === mode);
    settingsManager.set('mode', mode);
    this.setData({
      'settings.mode': mode,
      modeName: modeObj ? modeObj.label : mode
    });
    this.hideModePicker();
    wx.showToast({ title: this.data.texts.save || '保存成功', icon: 'success', duration: 1500 });
  },

  onHighContrastChange(e) {
    const value = e.detail.value;
    settingsManager.set('highContrast', value);
    this.setData({ 'settings.highContrast': value });
    wx.showToast({
      title: value ? (this.data.texts.highContrastOn || '高对比度已开启') : (this.data.texts.highContrastOff || '高对比度已关闭'),
      icon: 'none',
      duration: 1500
    });
  },

  onReduceMotionChange(e) {
    const value = e.detail.value;
    settingsManager.set('reduceMotion', value);
    this.setData({ 'settings.reduceMotion': value });
    wx.showToast({
      title: value ? (this.data.texts.reduceMotionOn || '减少动画已开启') : (this.data.texts.reduceMotionOff || '减少动画已关闭'),
      icon: 'none',
      duration: 1500
    });
  },

  // ========== 开发者隐藏解锁（连点版本号 5 次） ==========
  onVersionTap() {
    const now = Date.now();
    if (!this._versionTapStart || now - this._versionTapStart > 3000) {
      this._versionTapStart = now;
      this._versionTapCount = 1;
    } else {
      this._versionTapCount = (this._versionTapCount || 0) + 1;
    }
    if (this._versionTapCount >= 5) {
      this._versionTapCount = 0;
      const next = !this.data.showDevConfig;
      this.setData({ showDevConfig: next });
      wx.showToast({ title: next ? '已展开开发者运行配置' : '已隐藏开发者运行配置', icon: 'none' });
    }
  },

  // ========== 运行配置 ==========
  onDemoModeChange(e) {
    const nextConfig = {
      ...this.data.runtimeConfig,
      demoMode: e.detail.value
    };
    this.setData({ runtimeConfig: nextConfig });
    wx.showToast({ title: '请保存运行配置后生效', icon: 'none' });
  },

  onApiBaseInput(e) {
    this.setData({ 'runtimeConfig.apiBase': e.detail.value });
  },

  onApiTokenInput(e) {
    this.setData({ 'runtimeConfig.apiToken': e.detail.value });
  },

  onSmplBaseInput(e) {
    this.setData({ 'runtimeConfig.smplBase': e.detail.value });
  },

  saveRuntimeConfig() {
    const current = this.data.runtimeConfig;
    if (!current.demoMode && !String(current.apiBase || '').trim()) {
      wx.showToast({ title: '请填写手语识别服务地址', icon: 'none' });
      return;
    }
    try {
      const saved = runtimeConfigManager.saveConfig(current);
      this.setData({ runtimeConfig: saved });
      wx.showToast({ title: '服务配置已保存', icon: 'success' });
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' });
    }
  },

  clearLocalData() {
    wx.showModal({
      title: '清除本机记录',
      content: '将删除翻译历史、音频缓存和自定义快捷短语，运行配置会保留。',
      success: (res) => {
        if (!res.confirm) return;
        ['deafOutputHistory', 'smplHistory', 'customPhrases', 'userFeedbacks'].forEach((key) => {
          wx.removeStorageSync(key);
        });
        cleanupOldTtsFiles(0);
        wx.showToast({ title: '本机记录已清除', icon: 'success' });
      }
    });
  },

  resetOnboarding() {
    wx.showModal({
      title: this.data.texts.confirm || '确认',
      content: this.data.texts.resetOnboardingConfirm || '确定要重新进入新手引导吗？',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('has_onboarded');
          wx.reLaunch({ url: '/pages/onboarding/onboarding' });
        }
      }
    });
  },

  showAbout() {
    wx.showModal({
      title: this.data.texts.aboutApp || '关于语见',
      content: `语见致力于探索面向听障与健听人群的无障碍沟通工具。\n\n版本：${this.data.appVersion}`,
      showCancel: false,
      confirmText: this.data.texts.ok || '知道了'
    });
  },

  preventBubble() {},

  goBack() {
    wx.navigateBack({ delta: 1 });
  }
});
