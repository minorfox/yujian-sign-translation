#!/bin/bash

# Uni-Sign API 启动脚本
# 支持：手语翻译 + ChatTTS语音合成 + EmoLLM心理咨询

# 配置
export CHECKPOINT_PATH="${CHECKPOINT_PATH:-./pretrained_weight/csl_daily_pose_only_slt.pth}"
export DEVICE="${DEVICE:-cuda}"
export ENABLE_TTS="${ENABLE_TTS:-false}"
export ENABLE_EMOLLM="${ENABLE_EMOLLM:-false}"
export EMOLLM_MODEL_PATH="${EMOLLM_MODEL_PATH:-}"
export EMOLLM_TOKENIZER_PATH="${EMOLLM_TOKENIZER_PATH:-}"
export HF_ENDPOINT=https://hf-mirror.com
export OMP_NUM_THREADS=4

# 端口
PORT=6006

echo "========================================"
echo "  语见 API 启动脚本"
echo "========================================"
echo ""

# 检查是否已在运行
PID=$(ps aux | grep "uvicorn.*api:app.*$PORT" | grep -v grep | awk '{print $2}')
if [ -n "$PID" ]; then
    echo "⚠️  服务已在运行 (PID: $PID)"
    echo "   如需重启，请先执行: ./stop.sh"
    echo ""
    echo "测试服务:"
    curl -s http://localhost:$PORT/health | python3 -m json.tool 2>/dev/null || echo "服务响应异常"
    exit 0
fi

echo "📋 配置信息:"
echo "   端口: $PORT"
echo "   设备: $DEVICE"
echo "   TTS: $ENABLE_TTS"
echo "   EmoLLM: $ENABLE_EMOLLM"
echo ""

echo "🚀 启动服务..."
echo "   日志文件: /tmp/unisign_api.log"
echo ""

# 启动服务
# 如需自定义 CUDA 动态库路径，请在运行前通过 LD_LIBRARY_PATH 注入

nohup python -m uvicorn api:app --host 0.0.0.0 --port $PORT > /tmp/unisign_api.log 2>&1 &

# 等待服务启动
echo "⏳ 等待服务启动..."
for i in {1..30}; do
    sleep 1
    if curl -s http://localhost:$PORT/health > /dev/null 2>&1; then
        echo ""
        echo "✅ 服务启动成功!"
        echo ""
        echo "📍 访问地址:"
        echo "   本地: http://localhost:$PORT"
        echo ""
        echo "🔍 健康检查:"
        curl -s http://localhost:$PORT/health | python3 -m json.tool 2>/dev/null
        echo ""
        echo "📖 查看日志: tail -f /tmp/unisign_api.log"
        exit 0
    fi
    echo -n "."
done

echo ""
echo "❌ 服务启动超时，请检查日志:"
echo "   tail -50 /tmp/unisign_api.log"
