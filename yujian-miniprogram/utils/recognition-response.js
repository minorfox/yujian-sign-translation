// Validate the existing TranslateResponse protocol before displaying a result.
function parseRecognitionResponse(response) {
  if (!response || !Number.isInteger(response.statusCode) ||
      response.statusCode < 200 || response.statusCode >= 300) {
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
  return body.text.trim();
}

module.exports = { parseRecognitionResponse };
