# 语见 App MVP

面向 Android 和 iOS 的手语双向翻译应用外壳。当前默认启用演示模式，可在没有 GPU 后端时完整体验相机/相册输入、手语识别结果、文字朗读、3D 手语生成流程和本地记录。

## 本地运行

```powershell
npm.cmd install
npx.cmd expo start
```

在 Android 或 iOS 手机上安装 Expo Go，扫描终端二维码即可测试。相机、视频录制、系统语音和本地存储需要使用真机验证。

提交构建前可运行 `npm.cmd run typecheck` 完成严格类型检查。

## Android APK

登录 Expo 账号后执行：

```powershell
npx.cmd eas-cli build --platform android --profile preview
```

`preview` 配置会生成可直接安装的 APK。正式上架使用 `production` 配置生成 AAB。

## 接入 GPU 后端

在 App 的“设置”中分别填写固定 HTTPS 翻译服务和 3D 生成服务地址，并关闭演示模式。当前接口约定：

- `GET /health`
- `POST /translate/video`
- `POST /translate/image`
- `POST /generate`
- `GET /status/{task_id}`
- `GET /video/{task_id}`

媒体上传字段名为 `file`；3D 生成请求为 `{ "text": "..." }`。服务模式不会把服务器地址写死在安装包中。
