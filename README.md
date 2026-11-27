# 语见（Yujian）中文手语翻译系统

面向无障碍沟通场景的中文手语翻译工程仓库，包含**微信小程序 MVP**、**本地手语识别推理后端（FastAPI + Uni-Sign + RTMLib）**、**移动端 App 原型（Expo / React Native）** 以及端到端联调与模型质量核查记录。

> **重要说明（实验状态与资产边界）**
> - 本仓库**不包含任何模型权重、训练/测试数据集或音视频样本**；相关资源需按下方步骤从官方公开源下载。
> - 前后端调用链路、资源限额与严格就绪判定已完成工程验证，但**手语翻译语义准确率尚未达到可发布或通用实时翻译标准**，详见 [识别改进与候选模型-2026-09-25.md](artifacts/识别改进与候选模型-2026-09-25.md) 与 [问题核查.md](artifacts/model-audit/问题核查.md)。
> - 上游 Uni-Sign 权重与相关手语数据集采用 **CC-BY-NC-4.0（非商用）** 许可，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 目录结构

```text
.
├── yujian-miniprogram/        # 微信小程序 MVP（默认离线演示模式，支持配置真实 HTTPS/本机开发后端）
├── yujian-backend-workcopy/   # 手语识别推理后端（FastAPI + Uni-Sign 纯姿态模型 + RTMLib/ONNX）
├── backend-patches/           # 后端就绪检查、上传/解码保护与离线测试补丁记录
├── yujian-app/                # Expo / React Native 移动端 App MVP 外壳（默认演示模式）
├── .devtools/                 # 微信开发者工具 miniprogram-automator 联调脚本
├── artifacts/                 # 仅保留 Markdown 评测与问题核查文档（不含原始音视频与权重）
├── LICENSE                    # 仓库自研工程代码与文档许可（MIT）
└── THIRD_PARTY_NOTICES.md     # 上游项目、模型与数据集许可声明
```

## 快速开始

### 1. 微信小程序（MVP）

1. 使用 **微信开发者工具** 导入 `yujian-miniprogram/` 目录（开源仓库默认 `appid` 为 `touristappid`，打包体验版或正式版前需在 `yujian-miniprogram/project.config.json` 中替换为正式 AppID，并在 `yujian-miniprogram/utils/env-config.js` 中切换正式 HTTPS 域名与生产开关）。
2. 在 `yujian-miniprogram/` 下运行静态检查与隔离回归测试（已移除冗余 Three.js 依赖，主包体积约 390 KB，不再依赖 npm 构建）：
   ```bash
   cd yujian-miniprogram
   npm run check
   npm test
   ```
3. 默认启用**离线演示模式**；如需连接本机识别后端，可在小程序“设置 -> 运行模式（开发者配置）”中关闭演示模式并填写 `http://127.0.0.1:8000`（若发布模式隐藏了该面板，可在设置页连点“版本信息”5 次展开；真机生产环境仅允许 HTTPS）。

### 2. 手语识别后端（本地受控开发）

1. 在 `yujian-backend-workcopy/` 下创建 Python 3.12 虚拟环境，按官方源安装 PyTorch CUDA，再安装推理依赖：
   ```powershell
   cd yujian-backend-workcopy
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   # 按本机 CUDA 版本安装 PyTorch 后执行：
   pip install -r requirements-inference.txt
   ```
2. 下载基础配置与姿态 ONNX 资产（`mt5-base` 分词器/配置 + RTMPose/YOLOX ONNX）：
   ```powershell
   .\.venv\Scripts\python.exe prepare_assets.py
   ```
3. 从官方 Hugging Face 仓库 [ZechengLi19/Uni-Sign](https://huggingface.co/ZechengLi19/Uni-Sign)（CC-BY-NC-4.0）自行下载权重至 `yujian-backend-workcopy/pretrained_weight/`：
   - 日常手语模型：`csl_daily_pose_only_slt.pth`（默认 `-ModelProfile daily`）
   - 新闻预训练模型：`csl_stage1_weight.pth`（可选 `-ModelProfile news`）
4. 启动本地推理服务（默认仅监听 `127.0.0.1:8000`，关闭 RGB/TTS/EmoLLM）：
   ```powershell
   .\start-local.ps1
   # 或切换实验性新闻预训练权重：
   .\start-local.ps1 -ModelProfile news
   ```
5. 运行无需模型权重的隔离与集成回归测试：
   ```powershell
   .\.venv\Scripts\python.exe -m unittest test_readiness.py test_media_limits.py test_online_sampling.py test_runtime_optimizations.py -v
   ```
6. 常用生产环境变量（均可选）：
   - `POSE_DEVICE=auto|cuda|cpu`（默认 `auto`，存在 CUDA ONNX Runtime 时自动启用 GPU 姿态提取）
   - `PRE_POSE_DOWNSAMPLE=true`（姿态提取前按 `MAX_LENGTH` 确定性预抽帧，避免多余帧算力浪费）
   - `POSE_MULTI_PERSON_MODE=primary|strict`（默认 `primary`，自动跳过首尾空帧并聚焦最大主体框）
   - `MAX_INFER_QUEUE=4`、`INFER_TIMEOUT_SECONDS=90`、`RATE_LIMIT_PER_MIN=30`
   - `API_ACCESS_TOKEN=<secret>`（开启后对 `/translate/*`、`/tts`、`/chat` 强制校验 `X-API-Key` 或 `Bearer`）
   - `TTS_SERVICE_URL=http://127.0.0.1:6009`（外部独立 TTS 转发地址）

### 3. 移动端 App 原型（可选）

```bash
cd yujian-app
npm install
npx expo start
```

## 当前工程进展与核查记录

- [开发进展-2026-09-19.md](开发进展-2026-09-19.md)
- [本轮修复与模型资源核查-2026-09-19.md](本轮修复与模型资源核查-2026-09-19.md)
- [后端实际接入-2026-09-21.md](后端实际接入-2026-09-21.md)
- [前端联通进展-2026-09-22.md](前端联通进展-2026-09-22.md)
- [问题核查.md](artifacts/model-audit/问题核查.md)
- [识别改进与候选模型-2026-09-25.md](artifacts/识别改进与候选模型-2026-09-25.md)

## 许可说明

- 本仓库新增的工程代码、测试脚本与文档遵循 [MIT License](LICENSE)。
- 上游集成代码、模型权重与评测数据集分别遵循其原始开源/非商用协议，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
