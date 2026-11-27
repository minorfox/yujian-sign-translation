const { getAuthHeaders } = require('../../utils/api');

Component({
  properties: {
    text: {
      type: String,
      value: ''
    },
    videoUrl: {
      type: String,
      value: ''
    },
    taskId: {
      type: String,
      value: ''
    },
    smplBase: {
      type: String,
      value: ''
    },
    endpoints: {
      type: Object,
      value: {}
    },
    demoMode: {
      type: Boolean,
      value: false
    }
  },
  data: {
    loading: true,
    error: '',
    startY: 0,
    translateY: 0,
    pulling: false,
    playbackRate: 1,
    isPlaying: false,
    isGenerating: false,
    progress: 0,
    statusText: '正在为您生成中...'
  },
  lifetimes: {
    attached() {
      this.setData({ loading: true, error: '' });
    },
    ready() {
      const { taskId, smplBase, endpoints, videoUrl } = this.properties;
      const hasValidTaskId = taskId && taskId !== 'undefined' && taskId !== 'null' && taskId !== '';

      if (hasValidTaskId && smplBase && endpoints && endpoints.SMPL_STATUS) {
        this.setData({ isGenerating: true });
        this.pollTaskStatus(taskId);
      } else if (videoUrl && videoUrl !== 'undefined') {
        setTimeout(() => {
          this.setData({ loading: false, isGenerating: false });
          if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
        }, 300);
      } else {
        setTimeout(() => {
          this.setData({ loading: false, isGenerating: false });
        }, this.properties.demoMode ? 300 : 600);
      }
    },
    detached() {
      this.cleanup();
      this.cleanupGeneration();
    }
  },
  observers: {
    videoUrl(url) {
      if (url) {
        this.setData({
          loading: false,
          error: '',
          isGenerating: false,
          progress: 100
        });
        this.videoContext = wx.createVideoContext('smplVideo', this);
        if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
      }
    }
  },
  methods: {
    cleanup() {
      if (this.videoContext) {
        try { this.videoContext.stop(); } catch (_) {}
        this.videoContext = null;
      }
    },

    connectProgressSSE(taskId) {
      const { smplBase, endpoints } = this.properties;
      if (!smplBase || !endpoints.SMPL_PROGRESS) return;

      const url = `${smplBase}${endpoints.SMPL_PROGRESS}/${taskId}`;
      const requestTask = wx.request({
        url,
        method: 'GET',
        header: getAuthHeaders(),
        enableChunked: true,
        success: () => {},
        fail: (err) => {
          console.error('[SMPL] SSE连接失败:', err);
        }
      });

      let buffer = '';
      if (requestTask && typeof requestTask.onChunkReceived === 'function') {
        requestTask.onChunkReceived((res) => {
          const chunk = this.arrayBufferToString(res.data);
          buffer += chunk;
          const lines = buffer.split('\n');
          buffer = lines.pop();

          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed.startsWith('data:')) {
              const dataStr = trimmed.substring(5).trim();
              try {
                const data = JSON.parse(dataStr);
                if (data.progress !== undefined) {
                  this.setData({
                    progress: data.progress,
                    statusText: data.message || `正在为您生成中，已生成 ${data.progress}%`
                  });
                }
              } catch (_) {}
            }
          }
        });
      }
      this._progressRequest = requestTask;
    },

    arrayBufferToString(buffer) {
      const uint8Array = new Uint8Array(buffer);
      let str = '';
      let i = 0;
      while (i < uint8Array.length) {
        const byte1 = uint8Array[i];
        if (byte1 < 0x80) {
          str += String.fromCharCode(byte1);
          i++;
        } else if ((byte1 & 0xE0) === 0xC0) {
          const byte2 = uint8Array[i + 1];
          str += String.fromCharCode(((byte1 & 0x1F) << 6) | (byte2 & 0x3F));
          i += 2;
        } else if ((byte1 & 0xF0) === 0xE0) {
          const byte2 = uint8Array[i + 1];
          const byte3 = uint8Array[i + 2];
          str += String.fromCharCode(((byte1 & 0x0F) << 12) | ((byte2 & 0x3F) << 6) | (byte3 & 0x3F));
          i += 3;
        } else if ((byte1 & 0xF8) === 0xF0) {
          const byte2 = uint8Array[i + 1];
          const byte3 = uint8Array[i + 2];
          const byte4 = uint8Array[i + 3];
          str += String.fromCharCode(((byte1 & 0x07) << 18) | ((byte2 & 0x3F) << 12) | ((byte3 & 0x3F) << 6) | (byte4 & 0x3F));
          i += 4;
        } else {
          i++;
        }
      }
      return str;
    },

    pollTaskStatus(taskId) {
      const { smplBase, endpoints } = this.properties;
      if (!smplBase || !endpoints.SMPL_STATUS) {
        this.setData({ error: '配置错误', loading: false, isGenerating: false });
        return;
      }

      let pollCount = 0;
      const maxPolls = 180;
      this.connectProgressSSE(taskId);

      const stopSSE = () => {
        if (this._progressRequest) {
          try { this._progressRequest.abort(); } catch (_) {}
          this._progressRequest = null;
        }
        if (this._pollTimer) {
          clearTimeout(this._pollTimer);
          this._pollTimer = null;
        }
      };

      const doPoll = () => {
        if (pollCount >= maxPolls) {
          stopSSE();
          this.setData({
            error: '生成超时，请稍后重试',
            loading: false,
            isGenerating: false
          });
          return;
        }

        wx.request({
          url: `${smplBase}${endpoints.SMPL_STATUS}/${taskId}`,
          method: 'GET',
          header: getAuthHeaders(),
          success: (res) => {
            if (res.statusCode === 404) {
              stopSSE();
              if (this.properties.videoUrl) {
                this.setData({
                  videoUrl: this.properties.videoUrl,
                  loading: false,
                  isGenerating: false,
                  progress: 100
                });
              } else {
                this.setData({
                  error: '视频已过期，请重新生成',
                  loading: false,
                  isGenerating: false
                });
              }
              return;
            }

            if (res.statusCode === 200 && res.data) {
              const status = res.data.status || res.data.state || res.data.task_status;
              if (status === 'completed') {
                stopSSE();
                const finalVideoUrl = `${smplBase}${endpoints.SMPL_VIDEO}/${taskId}`;
                this.setData({
                  videoUrl: finalVideoUrl,
                  loading: false,
                  isGenerating: false,
                  progress: 100,
                  statusText: '生成完成'
                });
                this.triggerEvent('complete', { videoUrl: finalVideoUrl, text: this.properties.text, taskId });
                if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
              } else if (status === 'failed') {
                stopSSE();
                this.setData({
                  error: '手语动画生成失败，请稍后重试',
                  loading: false,
                  isGenerating: false
                });
              } else {
                pollCount++;
                this._pollTimer = setTimeout(doPoll, 1500);
              }
            } else {
              pollCount++;
              this._pollTimer = setTimeout(doPoll, 1500);
            }
          },
          fail: () => {
            pollCount++;
            this._pollTimer = setTimeout(doPoll, 1500);
          }
        });
      };

      doPoll();
    },

    onVideoPlay() {
      this.setData({ isPlaying: true });
    },

    onVideoPause() {
      this.setData({ isPlaying: false });
    },

    onVideoEnded() {
      this.setData({ isPlaying: false });
    },

    onVideoError() {
      this.setData({
        error: '视频播放失败',
        isPlaying: false
      });
    },

    onTouchStart(e) {
      this.setData({ startY: e.touches[0].clientY, pulling: true });
    },
    onTouchMove(e) {
      const dy = e.touches[0].clientY - this.data.startY;
      if (dy > 0) {
        this.setData({ translateY: dy });
      }
    },
    onTouchEnd() {
      const threshold = wx.getWindowInfo().windowHeight / 5;
      if (this.data.translateY > threshold) {
        this.closeViewer();
      } else {
        this.setData({ translateY: 0, pulling: false });
      }
    },
    closeViewer() {
      this.setData({ translateY: wx.getWindowInfo().windowHeight, pulling: false });
      if (this.videoContext) {
        try { this.videoContext.stop(); } catch (_) {}
      }
      setTimeout(() => {
        this.triggerEvent('close');
      }, 250);
    },

    cancelGeneration() {
      wx.showModal({
        title: '取消生成',
        content: '确定要取消手语动画生成吗？',
        confirmColor: '#ff4d4f',
        success: (res) => {
          if (res.confirm) {
            this.cleanupGeneration();
            this.triggerEvent('cancel', { text: this.properties.text });
            this.closeViewer();
          }
        }
      });
    },

    cleanupGeneration() {
      if (this._pollTimer) {
        clearTimeout(this._pollTimer);
        this._pollTimer = null;
      }
      if (this._progressRequest) {
        try { this._progressRequest.abort(); } catch (_) {}
        this._progressRequest = null;
      }
      this.setData({
        isGenerating: false,
        progress: 0,
        statusText: '正在为您生成中...'
      });
    },

    replay() {
      if (this.data.videoUrl && this.videoContext) {
        this.videoContext.seek(0);
        this.videoContext.play();
      } else {
        wx.showToast({ title: '接入 3D 服务后可重播动画', icon: 'none' });
      }
    },

    changeSpeed() {
      const rates = [0.5, 0.75, 1, 1.25, 1.5];
      const currentIndex = rates.indexOf(this.data.playbackRate);
      const newRate = rates[(currentIndex + 1) % rates.length];
      this.setData({ playbackRate: newRate });

      if (this.data.videoUrl && this.videoContext) {
        this.videoContext.playbackRate(newRate);
      }
      wx.showToast({
        title: `播放速度: ${newRate}x`,
        icon: 'none',
        duration: 1000
      });
    },

    share() {
      if (this.data.videoUrl) {
        wx.showShareMenu({
          withShareTicket: true,
          menus: ['shareAppMessage', 'shareTimeline']
        });
        wx.showToast({ title: '请点击右上角分享', icon: 'none' });
      } else {
        wx.showToast({ title: '当前为离线预览模式', icon: 'none' });
      }
    }
  }
});
