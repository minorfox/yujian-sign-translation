# 语见微信小程序 MVP

## 当前范围

- 首次引导与听障/普通模式选择
- 相机录制或相册选择手语视频
- 离线演示识别结果
- 文字转 3D 手语动作预览
- 本地翻译记录和快捷短语
- 字体、高对比度、减少动画等无障碍设置
- 可配置的真实翻译服务与 3D 生成服务

账号、个人资料、心理咨询、社区和教学模块不进入本次 MVP 包。

## 导入微信开发者工具

1. 安装微信开发者工具稳定版。
2. 选择“导入项目”，目录选择当前 `yujian-miniprogram` 文件夹。
3. 本地调试可暂时使用 `touristappid`。
4. 生成体验版前，将 `project.config.json` 的 `appid` 替换为正式小程序 AppID。
5. 首次进入选择语言和使用模式，首页顶部显示“离线演示模式”。

执行静态检查：

```powershell
npm.cmd run check
```

## 接入真实后端

在小程序“设置 > 运行模式”中关闭离线演示，分别填写两个固定 HTTPS 地址：

- 翻译服务：`GET /health`、`POST /translate/video`、`POST /tts`
- 3D 生成服务：`POST /generate`、`GET /status/{task_id}`、`GET /progress/{task_id}`、`GET /video/{task_id}`

视频上传字段名为 `file`，3D 生成请求体为 `{ "text": "..." }`。

微信公众平台还需配置合法域名：翻译与 3D 域名加入 `request`；视频上传域名加入 `uploadFile`；3D 视频域名加入 `downloadFile`。所有生产地址必须使用有效 HTTPS 证书。

## 发布前缺少的外部条件

- 正式小程序 AppID 和项目成员权限
- 微信公众平台中的服务类目、隐私保护指引和合法域名
- 已备案且可持续运行的 HTTPS 域名
- 真机相机、相册、视频上传、TTS 和 3D 视频回归测试
