type TranslationResponse = {
  success?: boolean;
  text?: string;
  message?: string;
};

type GenerateResponse = {
  task_id?: string;
  id?: string;
};

type TaskStatusResponse = {
  status: 'pending' | 'processing' | 'completed' | 'failed';
  output_video?: string | null;
};

function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

async function parseError(response: Response): Promise<Error> {
  let message = `服务请求失败（${response.status}）`;
  try {
    const body = (await response.json()) as { detail?: string; message?: string };
    message = body.detail || body.message || message;
  } catch {
    // Keep the HTTP status fallback when the server does not return JSON.
  }
  return new Error(message);
}

export async function checkHealth(apiBaseUrl: string, path = '/health'): Promise<boolean> {
  const baseUrl = normalizeBaseUrl(apiBaseUrl);
  if (!baseUrl) {
    throw new Error('请先填写服务地址');
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return response.ok;
}

export async function translateMedia(
  apiBaseUrl: string,
  uri: string,
  mediaType: 'image' | 'video',
): Promise<string> {
  const baseUrl = normalizeBaseUrl(apiBaseUrl);
  const extension = mediaType === 'video' ? 'mp4' : 'jpg';
  const mimeType = mediaType === 'video' ? 'video/mp4' : 'image/jpeg';
  const body = new FormData();
  body.append('file', { uri, name: `sign.${extension}`, type: mimeType } as unknown as Blob);

  const response = await fetch(`${baseUrl}/translate/${mediaType}`, {
    method: 'POST',
    body,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const result = (await response.json()) as TranslationResponse;
  if (!result.text) {
    throw new Error(result.message || '服务未返回识别文字');
  }
  return result.text;
}

export async function createSignTask(apiBaseUrl: string, text: string): Promise<string> {
  const baseUrl = normalizeBaseUrl(apiBaseUrl);
  const response = await fetch(`${baseUrl}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const result = (await response.json()) as GenerateResponse;
  const taskId = result.task_id || result.id;
  if (!taskId) {
    throw new Error('服务未返回任务编号');
  }
  return taskId;
}

export function getGeneratedVideoUrl(apiBaseUrl: string, taskId: string): string {
  return `${normalizeBaseUrl(apiBaseUrl)}/video/${encodeURIComponent(taskId)}`;
}

export async function waitForSignTask(
  apiBaseUrl: string,
  taskId: string,
  onProgress: (progress: number, message: string) => void,
): Promise<string> {
  const baseUrl = normalizeBaseUrl(apiBaseUrl);
  const deadline = Date.now() + 3 * 60 * 1000;

  while (Date.now() < deadline) {
    const response = await fetch(`${baseUrl}/status/${encodeURIComponent(taskId)}`, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw await parseError(response);
    }
    const task = (await response.json()) as TaskStatusResponse;
    if (task.status === 'completed') {
      onProgress(100, '手语视频生成完成');
      return getGeneratedVideoUrl(baseUrl, taskId);
    }
    if (task.status === 'failed') {
      throw new Error('手语视频生成失败，请检查服务器日志');
    }
    onProgress(
      task.status === 'processing' ? 55 : 12,
      task.status === 'processing' ? '正在渲染 3D 手语动作' : '任务正在排队',
    );
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  throw new Error('生成任务等待超时，请稍后在服务器查看任务状态');
}
