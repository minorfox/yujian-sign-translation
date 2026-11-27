/**
 * API 配置中心。
 * 服务地址来自运行配置，不在源码中写入临时域名。
 */

const runtimeConfig = require('./runtime-config');

const ENV = {
  DEVELOPMENT: 'development',
  PRODUCTION: 'production',
  TEST: 'test'
};

const CURRENT_ENV = ENV.PRODUCTION;

const ENDPOINTS = {
  TTS: '/tts',
  TTS_VOICES: '/tts/voices',
  TTS_PRELOAD: '/tts/preload',
  SIGN_RECOGNITION: '/translate/video',
  SIGN_RECOGNITION_ASYNC: '/translate/video/async',
  SIGN_TASK_STATUS: '/translate/tasks',
  SIGN_RECOGNITION_IMAGE: '/translate/image',
  SIGN_STATUS: '/health',
  SIGN_READY: '/ready',
  SMPL_GENERATE: '/generate',
  SMPL_STATUS: '/status',
  SMPL_PROGRESS: '/progress',
  SMPL_VIDEO: '/video',
  SMPL_TASKS: '/tasks'
};

const TIMEOUT = {
  DEFAULT: 10000,
  UPLOAD: 60000,
  TTS: 30000,
  TTS_LONG: 60000,
  SMPL: 30000,
  HEALTH_CHECK: 5000
};

function getApiBase() {
  const base = runtimeConfig.getConfig().apiBase;
  return runtimeConfig.isValidServiceUrl(base) ? base : '';
}

function getSmplBase() {
  const base = runtimeConfig.getConfig().smplBase;
  return runtimeConfig.isValidServiceUrl(base) ? base : '';
}

function getAuthHeaders() {
  const token = runtimeConfig.getConfig().apiToken;
  return token ? { 'X-API-Key': token } : {};
}

function getUrl(endpoint) {
  return `${getApiBase()}${endpoint}`;
}

function getSmplUrl(endpoint) {
  return `${getSmplBase()}${endpoint}`;
}

function requireServiceUrl(service) {
  const base = service === 'smpl' ? getSmplBase() : getApiBase();
  if (!base) {
    throw new Error(service === 'smpl' ? '请先配置 3D 生成服务地址' : '请先配置翻译服务地址');
  }
  return base;
}

module.exports = {
  ENDPOINTS,
  TIMEOUT,
  ENV,
  CURRENT_ENV,
  getApiBase,
  getSmplBase,
  getAuthHeaders,
  getUrl,
  getSmplUrl,
  requireServiceUrl,
  isDemoMode: runtimeConfig.isDemoMode
};
