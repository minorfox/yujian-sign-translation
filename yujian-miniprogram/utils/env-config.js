/**
 * 发布与运行环境配置（单点切换）。
 * 开源/本地开发默认离线演示模式；打包正式版时只需修改此文件并替换 project.config.json 中的 appid。
 */
module.exports = Object.freeze({
  APP_VERSION: '1.1.0',
  // 正式上线时改为 false，并将 DEFAULT_API_BASE 填为已备案的 HTTPS 域名
  DEFAULT_DEMO_MODE: true,
  DEFAULT_API_BASE: '',
  DEFAULT_SMPL_BASE: '',
  // V1.0 默认隐藏未验收的 3D 生成与独立 TTS 服务；后端验收通过后再开启
  ENABLE_3D_GENERATION: false,
  ENABLE_SERVER_TTS: false,
  // 正式上线可设为 false，对普通用户隐藏服务器配置，连点“关于语见”5 次解锁开发者配置
  SHOW_DEV_CONFIG_BY_DEFAULT: true
});
