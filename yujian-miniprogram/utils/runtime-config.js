/**
 * MVP 运行配置。
 * 支持 env-config 默认生产配置与本地开发者覆盖配置；默认使用离线演示模式，不向服务器上传媒体。
 */

const envConfig = require('./env-config');

const STORAGE_KEY = 'yujian_runtime_config_v1';

const DEFAULT_CONFIG = Object.freeze({
  demoMode: envConfig.DEFAULT_DEMO_MODE !== false,
  apiBase: envConfig.DEFAULT_API_BASE || '',
  smplBase: envConfig.DEFAULT_SMPL_BASE || '',
  apiToken: ''
});

const DEMO_DATA = Object.freeze({
  recognitionText: '你好，很高兴认识你。',
  generationText: '演示模式：已生成手语动作预览'
});

function normalizeUrl(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function normalizeToken(value) {
  return String(value || '').trim();
}

// Conservative base-URL grammar supported by the mini-program runtime.
// Credentials, queries and fragments do not belong in a service base URL.
function isValidServiceUrl(value) {
  const url = normalizeUrl(value);
  let checkedUrl = url;
  if (/^http:\/\//i.test(url)) {
    let devtools = false;
    try { devtools = wx.getDeviceInfo().platform === 'devtools'; } catch (_) {}
    if (!devtools || !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?(?:\/|$)/i.test(url)) return false;
    checkedUrl = url.replace(/^http:/i, 'https:');
  }
  const match = /^https:\/\/([a-z0-9.-]+)(?::([0-9]{1,5}))?(\/[a-z0-9._~!$&'()*+,;=:@/%-]*)?$/i.exec(checkedUrl);
  if (!match || /[^\x21-\x7e]/.test(url) || /%(?![0-9a-f]{2})/i.test(url)) return false;
  const host = match[1];
  if (host.length > 253 || !host.split('.').every(label =>
    label.length > 0 && label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))) return false;
  if (/^[0-9.]+$/.test(host) &&
      (host.split('.').length !== 4 || !host.split('.').every(n => Number(n) <= 255))) return false;
  return !match[2] || (Number(match[2]) > 0 && Number(match[2]) <= 65535);
}

function getConfig() {
  let stored = null;
  try {
    const raw = wx.getStorageSync(STORAGE_KEY);
    if (raw && typeof raw === 'object') stored = raw;
  } catch (error) {
    console.warn('[RuntimeConfig] 读取本地配置失败，使用默认配置', error);
  }

  const hasStoredDemo = stored && typeof stored.demoMode === 'boolean';
  return {
    demoMode: hasStoredDemo ? stored.demoMode : DEFAULT_CONFIG.demoMode,
    apiBase: normalizeUrl(stored && stored.apiBase !== undefined ? stored.apiBase : DEFAULT_CONFIG.apiBase),
    smplBase: normalizeUrl(stored && stored.smplBase !== undefined ? stored.smplBase : DEFAULT_CONFIG.smplBase),
    apiToken: normalizeToken(stored && stored.apiToken !== undefined ? stored.apiToken : DEFAULT_CONFIG.apiToken)
  };
}

function saveConfig(nextConfig) {
  const config = {
    demoMode: nextConfig.demoMode !== false,
    apiBase: normalizeUrl(nextConfig.apiBase),
    smplBase: normalizeUrl(nextConfig.smplBase),
    apiToken: normalizeToken(nextConfig.apiToken)
  };
  for (const key of ['apiBase', 'smplBase']) {
    if (key === 'smplBase' && !config[key]) continue;
    if (!config.demoMode && !isValidServiceUrl(config[key])) {
      throw new Error('请填写有效的 HTTPS 服务地址（不含账号、查询参数或片段）');
    }
  }
  wx.setStorageSync(STORAGE_KEY, config);
  return config;
}

function resetConfig() {
  wx.removeStorageSync(STORAGE_KEY);
  return { ...DEFAULT_CONFIG };
}

function isDemoMode() {
  return getConfig().demoMode;
}

function is3DGenerationEnabled() {
  return Boolean(envConfig.ENABLE_3D_GENERATION) || Boolean(getConfig().smplBase);
}

function isServerTTSEnabled() {
  return Boolean(envConfig.ENABLE_SERVER_TTS);
}

module.exports = {
  STORAGE_KEY,
  DEFAULT_CONFIG,
  DEMO_DATA,
  getConfig,
  saveConfig,
  resetConfig,
  isDemoMode,
  is3DGenerationEnabled,
  isServerTTSEnabled,
  normalizeUrl,
  isValidServiceUrl
};
