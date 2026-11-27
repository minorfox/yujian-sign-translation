// Validate the TranslateResponse protocol before displaying a result.
function parseRecognitionEnvelope(response) {
  if (!response || !Number.isInteger(response.statusCode) ||
      response.statusCode < 200 || response.statusCode >= 300) {
    if (response && response.statusCode === 429) {
      throw new Error('当前识别请求较多，请稍后再试');
    }
    if (response && response.statusCode === 413) {
      throw new Error('上传视频超过大小限制，请缩短或压缩后重试');
    }
    if (response && response.statusCode === 401) {
      throw new Error('服务访问鉴权失败，请检查配置');
    }
    throw new Error('识别服务请求失败，请稍后重试');
  }
  let body;
  try {
    body = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
  } catch (error) {
    throw new Error('识别服务响应格式错误，请重试');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('识别服务响应格式错误，请重试');
  }
  if (body.success !== true) {
    throw new Error('本次识别未成功，请重试');
  }
  if (typeof body.text !== 'string' || !body.text.trim()) {
    throw new Error('未返回有效识别文字，请重试');
  }
  const warnings = Array.isArray(body.warnings)
    ? body.warnings.filter(item => typeof item === 'string' && item.trim()).map(item => item.trim())
    : [];
  return { text: body.text.trim(), warnings };
}

function parseRecognitionResponse(response) {
  return parseRecognitionEnvelope(response).text;
}

module.exports = { parseRecognitionResponse, parseRecognitionEnvelope };
