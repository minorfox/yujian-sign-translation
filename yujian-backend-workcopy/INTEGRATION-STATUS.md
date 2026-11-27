# 工作副本状态

此目录从本地识别后端原 ZIP 复制后合入已审阅的 api.py 与 readiness.py。原 ZIP 未修改。113 个原文件中，除有意修改的 api.py 外，其余 112 个文件逐字节校验一致；额外添加 readiness.py 与隔离测试。

13 项标准库隔离测试通过；不代表真实 imports、FastAPI 生命周期、HTTP 路由或模型已通过集成验证。当前捆绑 Python 缺主要 API/ML/媒体依赖，未安装、未运行后端。

原启动脚本和可选下载路径仍存在，不应把本目录当作已经验收的可部署服务。原 README 的运行说明来自原包，不构成本次已验证事实。

补丁原理和上传边界方案见上级 backend-patches/recognition/README.md；源码整合脚本为 backend-patches/assemble_recognition.py。

后续已合入 media_limits.py 及 test_media_limits.py，api.py 增加分块上传和视频解码限制。6 个新增隔离测试及 13 个原有测试通过；仍非真实 HTTP/模型集成。具体未覆盖边界见根目录《本轮修复与模型资源核查-2026-09-19.md》。

2026-09-21：已建立项目虚拟环境并真实执行模型与 HTTP。此前‘未安装/未运行’状态已过期；准确状态见根目录《后端实际接入-2026-09-21.md》。数字人视频链路通过但输出语义不对应动作，真实手语质量未验收。
