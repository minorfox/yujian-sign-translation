const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const errors = [];

function readJson(relativePath) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
  } catch (error) {
    errors.push(`${relativePath}: JSON 解析失败 - ${error.message}`);
    return null;
  }
}

function checkJavaScript(relativePath) {
  try {
    const source = fs.readFileSync(path.join(root, relativePath), 'utf8');
    new vm.Script(source, { filename: relativePath });
    if (/westc\.seetacloud\.com|YOUR_APPID_HERE/.test(source)) {
      errors.push(`${relativePath}: 仍包含失效测试配置`);
    }
  } catch (error) {
    errors.push(`${relativePath}: JavaScript 语法错误 - ${error.message}`);
  }
}

function checkBindings(basePath, jsSource) {
  const wxmlPath = path.join(root, `${basePath}.wxml`);
  if (!fs.existsSync(wxmlPath)) return;
  const wxml = fs.readFileSync(wxmlPath, 'utf8');
  const bindingPattern = /\b(?:bind|catch)[a-zA-Z0-9:_-]*="([^"]+)"/g;
  const handlers = new Set();
  let match;
  while ((match = bindingPattern.exec(wxml))) {
    if (!match[1].includes('{')) handlers.add(match[1]);
  }

  for (const handler of handlers) {
    const escaped = handler.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const shorthand = new RegExp(`\\b${escaped}\\s*\\(`);
    const property = new RegExp(`\\b${escaped}\\s*:`);
    if (!shorthand.test(jsSource) && !property.test(jsSource)) {
      errors.push(`${basePath}.wxml: 事件 ${handler} 在对应 JavaScript 中不存在`);
    }
  }
}

const appConfig = readJson('app.json');
const projectConfig = readJson('project.config.json');

if (projectConfig && projectConfig.appid === 'YOUR_APPID_HERE') {
  errors.push('project.config.json: AppID 仍是占位符');
}

if (appConfig) {
  for (const page of appConfig.pages || []) {
    for (const extension of ['js', 'json', 'wxml', 'wxss']) {
      const relativePath = `${page}.${extension}`;
      if (!fs.existsSync(path.join(root, relativePath))) {
        errors.push(`${relativePath}: 已注册页面文件缺失`);
      } else if (extension === 'js') {
        checkJavaScript(relativePath);
        checkBindings(page, fs.readFileSync(path.join(root, relativePath), 'utf8'));
      } else if (extension === 'json') {
        readJson(relativePath);
      }
    }
  }
}

for (const relativePath of [
  'app.js',
  'utils/env-config.js',
  'utils/media-upload.js',
  'utils/api.js',
  'utils/runtime-config.js',
  'utils/recognition-response.js',
  'utils/settings-manager.js',
  'utils/tts.js',
  'components/smpl-viewer/smpl-viewer.js'
]) {
  checkJavaScript(relativePath);
}

checkBindings(
  'components/smpl-viewer/smpl-viewer',
  fs.readFileSync(path.join(root, 'components/smpl-viewer/smpl-viewer.js'), 'utf8')
);

if (errors.length) {
  console.error('语见小程序检查失败：');
  errors.forEach((error) => console.error(`- ${error}`));
  process.exitCode = 1;
} else {
  console.log(`语见小程序检查通过：${appConfig.pages.length} 个 MVP 页面，未发现语法或配置阻断项。`);
}
