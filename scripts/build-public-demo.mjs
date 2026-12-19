import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = new URL('../', import.meta.url);
const output = new URL('dist-public-demo/', root);
const assets = [
  'agent-collaboration.css', 'agent-collaboration.mjs', 'base.css', 'desk.css', 'desk-ui.mjs', 'crm-csv.mjs',
  'crm-evaluator.mjs', 'crm-integrations.mjs', 'crm-mail.mjs', 'crm-projects.mjs',
  'crm-screening.mjs', 'crm.css', 'crm.js', 'discovery-workspace.mjs', 'discovery.css',
  'evaluator.css', 'favicon.svg', 'integrations.css', 'linear-theme.css', 'nox-search.mjs',
  'projects.css', 'screening-criteria.mjs', 'screening-errors.mjs', 'screening-input.mjs',
  'screening-presentation.mjs', 'screening-results.mjs', 'screening.css', 'shared/evaluator-math.mjs',
  'workspaces.mjs', 'shared/html.mjs', 'shared/nox-tiering.mjs', 'style.css', 'tokens.css',
];

const entry = '<script type="module" src="./crm.js"></script>';
const bootstrap = '<script src="./demo-runtime.js"></script>';
const policy = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
  "connect-src 'none'", "object-src 'none'", "form-action 'none'", "base-uri 'none'",
].join('; ');
const banner = `<div class="demo-banner">
  <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M8 3h8m-6 0v7L4 20h16l-6-10V3M8 14h8"/></svg>
  <span><strong>公开交互体验版</strong>（模拟数据 · 本地可接真实 API）</span>
</div>`;
const reset = `<button type="button" class="textbtn" id="resetDemo">
  <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M4 4v6h6M4 10a8 8 0 1 1 1 6"/></svg>重置演示数据</button>`;

const source = await readFile(new URL('public/workspace.html', root), 'utf8');
const html = source
  .replace(/\b(href|src)="\/(?!\/)/g, '$1="./')
  .replace('</head>', `<meta http-equiv="Content-Security-Policy" content="${policy}"><link rel="stylesheet" href="./demo.css"></head>`)
  .replace('<span class="demo">团队版</span>', '')
  .replace('<body>', '<body class="public-demo">')
  .replace('<span class="crumbs">', banner + '<span class="crumbs" hidden>')
  .replace('</header>', reset + '</header>')
  .replace('正在加载团队工作台…', '正在载入模拟工作台…')
  .replace('查看与编辑团队记录需要启用 JavaScript。达人档案、项目和沟通记录保存在后台数据库。', '启用 JavaScript 后即可打开内置模拟工作台。')
  .replace(/<script type="module" src="\.\/crm\.js(?:\?[^"]*)?"><\/script>/, bootstrap + '\n' + entry);

if (!html.includes(banner) || html.indexOf(bootstrap) < 0 || html.indexOf(entry) < html.indexOf(bootstrap)
   || /\b(href|src)="\//.test(html)) {
  throw new Error('工作台入口变化，未能生成适合子目录的同步演示入口。');
}

await build({
  root: fileURLToPath(root),
  configFile: false,
  envDir: false,
  publicDir: false,
  build: {
    outDir: fileURLToPath(output),
    emptyOutDir: true,
    lib: { entry: fileURLToPath(new URL('demo/runtime.mjs', root)), formats: ['iife'], name: 'CreatorDeskDemo', fileName: () => 'demo-runtime.js' },
    minify: false,
    sourcemap: false,
  },
});

await Promise.all([
  writeFile(new URL('index.html', output), html),
  copyFile(new URL('demo/demo.css', root), new URL('demo.css', output)),
  ...assets.map(async asset => {
    const file = new URL(asset, output);
    await mkdir(new URL('./', file), { recursive: true });
    await copyFile(new URL('public/' + asset, root), file);
  }),
]);

const expected = new Set(['index.html', 'demo-runtime.js', 'demo.css', ...assets]);
const files = (await readdir(output, { recursive: true, withFileTypes: true })).filter(entry => !entry.isDirectory())
  .map(entry => relative(fileURLToPath(output), join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
if (files.length !== expected.size || files.some(file => !expected.has(file))) throw new Error('发布包出现清单之外的文件。');
console.log('CreatorDesk public demo built in dist-public-demo/');
