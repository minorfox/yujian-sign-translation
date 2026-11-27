Page({
  data: {
    _pageClasses: '',
    countdown: '30',
    cameraPosition: 'back',
    flashMode: 'off',
    isRecording: false,
    recording: false,
    recordedVideoPath: '',
    countdownInterval: null,
    statusBarHeight: 44,
    playing: false,
    cameraAuthorized: true,
    isToggling: false,
    fromMode: ''
  },

  cameraContext: null,

  onLoad(options) {
    const windowInfo = wx.getWindowInfo();
    const app = typeof getApp === 'function' ? getApp() : null;
    this.setData({
      statusBarHeight: windowInfo.statusBarHeight || 44,
      fromMode: (options && options.from) || '',
      _pageClasses: app && typeof app.getPageClasses === 'function' ? app.getPageClasses() : ''
    });
    this.cameraContext = wx.createCameraContext();
    this.checkCameraPermission();
  },

  onShow() {
    const app = typeof getApp === 'function' ? getApp() : null;
    if (app && typeof app.getPageClasses === 'function') {
      this.setData({ _pageClasses: app.getPageClasses() });
    }
    this.checkCameraPermission();
  },

  checkCameraPermission() {
    if (typeof wx.getSetting !== 'function') return;
    wx.getSetting({
      success: (res) => {
        const auth = res && res.authSetting ? res.authSetting['scope.camera'] : undefined;
        if (auth === false) {
          this.setData({ cameraAuthorized: false });
        } else {
          this.setData({ cameraAuthorized: true });
        }
      }
    });
  },

  openPermissionSettings() {
    if (typeof wx.openSetting !== 'function') {
      wx.showToast({ title: '请在微信设置中允许使用相机', icon: 'none' });
      return;
    }
    wx.openSetting({
      success: (res) => {
        const granted = Boolean(res && res.authSetting && res.authSetting['scope.camera']);
        this.setData({ cameraAuthorized: granted });
        if (granted) {
          this.cameraContext = wx.createCameraContext();
        }
      }
    });
  },

  goBack() {
    wx.navigateBack({ delta: 1 });
  },

  toggleRecording() {
    if (this.data.isToggling) return;
    if (!this.data.cameraAuthorized) {
      this.openPermissionSettings();
      return;
    }

    const ctx = this.cameraContext;
    if (!ctx) return;

    if (this.data.recording) {
      this.setData({ isToggling: true });
      if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
      ctx.stopRecord({
        success: (res) => {
          this._clearTimer();
          this.setData({
            recording: false,
            isRecording: false,
            recordedVideoPath: res.tempVideoPath,
            playing: Boolean(res.tempVideoPath),
            isToggling: false
          });
        },
        fail: () => {
          this._clearTimer();
          this.setData({
            recording: false,
            isRecording: false,
            isToggling: false
          });
          wx.showToast({ title: '停止录制失败，请重试', icon: 'none' });
        }
      });
    } else {
      this.setData({ isToggling: true, playing: false, recordedVideoPath: '' });
      if (wx.vibrateShort) wx.vibrateShort({ type: 'heavy' });
      ctx.startRecord({
        success: () => {
          this.setData({
            recording: true,
            countdown: '30',
            isRecording: true,
            isToggling: false
          });
          this.startCountdown();
        },
        fail: () => {
          this.setData({
            recording: false,
            isRecording: false,
            isToggling: false
          });
          wx.showToast({ title: '启动录制失败，请检查相机权限', icon: 'none' });
        }
      });
    }
  },

  _clearTimer() {
    if (this.data.countdownInterval) {
      clearInterval(this.data.countdownInterval);
      this.setData({ countdownInterval: null });
    }
  },

  startCountdown() {
    let totalSeconds = 30;
    this._clearTimer();

    const intervalId = setInterval(() => {
      totalSeconds--;
      if (totalSeconds >= 0) {
        this.setData({ countdown: String(totalSeconds) });
      }
      if (totalSeconds <= 0) {
        clearInterval(intervalId);
        if (this.data.recording && this.cameraContext) {
          this.cameraContext.stopRecord({
            success: (res) => {
              this.setData({
                recording: false,
                recordedVideoPath: res.tempVideoPath,
                playing: Boolean(res.tempVideoPath),
                isRecording: false,
                countdown: '30',
                countdownInterval: null
              });
            },
            fail: () => {
              this.setData({
                recording: false,
                isRecording: false,
                countdown: '30',
                countdownInterval: null
              });
            }
          });
        }
      }
    }, 1000);

    this.setData({ countdownInterval: intervalId });
  },

  retakeVideo() {
    this.setData({
      playing: false,
      recordedVideoPath: '',
      countdown: '30'
    });
  },

  uploadVideo() {
    if (!this.data.recordedVideoPath) {
      wx.showToast({ title: '请先录制手语视频', icon: 'none' });
      return;
    }
    const videoPath = encodeURIComponent(this.data.recordedVideoPath);
    const fromParam = this.data.fromMode ? `&from=${encodeURIComponent(this.data.fromMode)}` : '';
    wx.redirectTo({
      url: `/pages/analysis_result/analysis_result?videoPath=${videoPath}${fromParam}`
    });
  },

  switchCamera() {
    const newPosition = this.data.cameraPosition === 'back' ? 'front' : 'back';
    this.setData({ cameraPosition: newPosition });
  },

  toggleFlashlight() {
    const newFlashMode = this.data.flashMode === 'off' ? 'on' : 'off';
    this.setData({ flashMode: newFlashMode });
  },

  error(e) {
    console.error('相机错误:', e && e.detail);
    this.setData({ cameraAuthorized: false });
    wx.showModal({
      title: '需要相机权限',
      content: '拍摄手语视频需要使用相机权限，请前往设置开启后重试。',
      confirmText: '去设置',
      success: (res) => {
        if (res.confirm) {
          this.openPermissionSettings();
        }
      }
    });
  },

  onUnload() {
    this._clearTimer();
  },

  onHide() {
    if (this.data.recording && this.cameraContext) {
      this.cameraContext.stopRecord({ success: () => {}, fail: () => {} });
    }
    this._clearTimer();
    this.setData({
      recording: false,
      isRecording: false
    });
  }
});
