import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const src = path.join(root, 'dist/client');
const out = path.join(root, '_site');
const base = '/campus-security-prototype';

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(src, 'assets'), path.join(out, 'assets'), { recursive: true });
fs.copyFileSync(path.join(src, 'favicon.svg'), path.join(out, 'favicon.svg'));

let html = fs.readFileSync(path.join(src, 'client/index.html'), 'utf8');

// 去掉妙搭平台的统计脚本，静态站点不发送平台埋点
html = html.replace(/\s*<script>\(function\(g\)\{[\s\S]*?\}\('KSlardarWeb'\);<\/script>/, '');
html = html.replace(/\s*<script>\s*const slardarScript[\s\S]*?<\/script>/, '');
html = html.replace(/\s*<script src="https:\/\/sf3-scmcdn-cn\.feishucdn\.com[^"]*"[^>]*><\/script>/, '');
html = html.replace(/\s*<script>\s*\(function \(win, export_obj\)[\s\S]*?<\/script>/, '');

// 填掉平台模板变量，默认基路径对齐 GitHub Pages 项目页
html = html.replaceAll('{{appName}}', '校园安防智能预警平台');
html = html.replaceAll(
  '{{appDescription}}',
  '校园安防智能预警平台 · 交互原型（火灾 / 踩踏：状态识别 → 介入报警 → 预防）',
);
html = html.replace(/\{\{\{?[a-zA-Z0-9_]+\}?\}\}/g, '');
html = html.replace('window.__BASENAME__ = "";', `window.__BASENAME__ = "${base}";`);
html = html.replace("JSON.parse('')", '({})');
html = html.replace('<link rel="icon" href="">', `<link rel="icon" href="${base}/favicon.svg">`);

fs.writeFileSync(path.join(out, 'index.html'), html);
fs.copyFileSync(path.join(out, 'index.html'), path.join(out, '404.html'));
fs.writeFileSync(path.join(out, '.nojekyll'), '');

console.log('prepared', out);