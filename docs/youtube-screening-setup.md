# 本地运行、迁移与发布指南

本指南面向接手 CreatorDesk 本地开发、数据库迁移与线上发布的开发者。功能总览见 [README](../README.md)，个人 Key 网页配置见 [连接个人 API](personal-api-connections.md)，评估与对照接口见 [人工评估与对照 API](youtube-screening-evaluation.md)。

## 1. 最快本地启动（推荐）

准备 Git 与 Node.js 22.13.0 或更高版本。在 `creator-desk` 根目录先安装依赖：

```sh
npm run install:ci
```

### 启动本地团队版

```sh
npm run start:local
```

首次运行 `npm run start:local` 会自动完成以下准备：

1. 检查本地 D1 数据库（`.wrangler/state`）并按顺序应用缺失的 `drizzle/0000`–`0007` 迁移与本地预览种子。
2. 生成忽略提交的 `.dev.vars`，自动写入 `PROVIDER_CREDENTIALS_KEY` 和本地默认管理员 `INITIAL_ADMIN_EMAIL=seedy@sites.test`。
3. 启动开发服务器，打开 `http://127.0.0.1:5173/` 即可自动以本地管理员身份进入工作台（本机免登录仅在 loopback 开发环境生效，不会进入生产构建）。

### 构建并预览公开体验版

如果只需要预览或部署免登录的纯静态体验版，执行：

```sh
npm run build:public-demo
python3 -m http.server 5188 --bind 127.0.0.1 --directory dist-public-demo
```

打开 `http://127.0.0.1:5188/`。构建脚本 `scripts/build-public-demo.mjs` 只输出静态资源、同步 Mock 脚本与合成数据，并通过 CSP `connect-src 'none'` 阻止真实接口请求。

## 2. 手动初始化与 D1 迁移顺序

如需手动分步构建或在已有本地库上增量补迁移，先生成 `dist/server/wrangler.json`：

```sh
npm run build
```

以下步骤全部使用 `--local`，数据保存在忽略提交的 `.wrangler/state`。**请勿对生产库执行以下本地命令，也不要在已有本地库上重放已执行过的建表 SQL。**

全新空库按顺序执行 `0000`–`0007` 迁移：

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_free_leo.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_rainy_wildside.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_youtube_screening.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_colorful_pixie.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0004_identity_and_indexes.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0005_evaluator_cache.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0006_slimy_glorian.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0007_workspaces.sql
```

说明：

- `0004_identity_and_indexes.sql` 创建 `crm_creator_identities` 索引表并回填存量身份键，当前源码的写入与筛选核对依赖该表。
- `0005_evaluator_cache.sql` 创建合作测算 24 小时缓存表。
- `0006_slimy_glorian.sql` 创建个人 API 加密连接表与验证冷却字段。
- `0007_workspaces.sql` 登记原团队为默认工作区。已经完成 0006 的数据库只需执行 0007。升级前请备份数据库，详见[多工作区部署](workspaces.md)。

仅用于本地预览的合成管理员与演示项目种子（使用 `INSERT OR IGNORE`，不可用于生产库）：

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file scripts/seed-local-preview.sql
```

随后手动启动开发服务并走开发态登录入口：

```sh
npm run dev -- --hostname 127.0.0.1 --port 5173
```

访问 `http://127.0.0.1:5173/signin-with-chatgpt?return_to=%2Fworkspace.html%23discovery%2Flocal-screening-preview`。

## 3. 环境变量与个人 API 配置

如需手动管理本地变量，复制 `.dev.vars.example` 为 `.dev.vars`，并生成 32 字节的 `PROVIDER_CREDENTIALS_KEY`：

```sh
cp .dev.vars.example .dev.vars
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

关键配置约束：

- `INITIAL_ADMIN_EMAIL`：本地开发可设为 `seedy@sites.test`，真实部署填实际初始管理员邮箱。
- `PROVIDER_CREDENTIALS_KEY`：只生成一次并妥善保存，切勿提交到仓库或发到聊天。它与邮箱加密密钥独立；变更后旧的个人连接密文将无法解密。
- `YOUTUBE_EVALUATOR_ANALYTICS_APPROVED`：团队版默认允许已连接个人 YouTube 的成员拉取真实样本；设为 `false` 可强制合作测算仅开放模拟样本。
- `YOUTUBE_API_KEY`、`DEEPSEEK_API_KEY`、`DEEPSEEK_MODEL`、`NOXINFLUENCER_API_KEY`：仅作为初始管理员的兼容预置，其他成员与其他管理员不可回退；初始管理员手动断开后也不再回退。普通成员直接在网页「我的 API」连接自己的 Key。
- 生产环境密钥必须通过托管平台运行时 Secret 注入，不要从本地 `.dev.vars` 打包。

## 4. 验收合成流程与个人连接界面

- **固定合成筛选样例**：在「AI 寻源」选择本地预览项目，展开「连接状态与处理范围」，点击 **「查看合成流程样例」**，可不消耗外部额度体验 3 个固定合成频道的完整角色流程（样例不可入库）。
- **合作测算模拟样本**：打开 **合作测算**，点击 **「加载模拟样本」**，改报价、改目标 CPM 或取消勾选单条视频，验证即时重算与 D1 缓存。
- **零外网个人连接预览**：运行以下命令启动内存态独立预览服务，只接受 `demo-` 前缀的测试 Key（例如 `demo-youtube-key`、`demo-deepseek-key`、`demo-nox-key`），退出即清空：

```sh
npm run preview:api
```

打开输出地址或 `http://127.0.0.1:4187/workspace.html#integrations`。该服务仅验证前端交互与成员隔离，不替代真实供应商连通测试。

## 5. 常见中断、未知状态与恢复

- **切页暂停**：筛选流程由浏览器逐步推进，离开或关闭页面后停止发起新步骤，重新打开任务后手动点击继续。
- **付费结果未知**：请求超时导致结果不明时，先查看协作记录再手动确认是否重试；重试计入预算（单候选上限 12 次模型请求，单任务搜索上限 5 次）。
- **证据过期**：公开资料 TTL 为 7 天，按访问惰性过期，刷新资料需新建任务。
- **表已存在报错**：停止重放已执行过的旧迁移，核对本地库已应用的迁移版本，不要为排查启动问题直接删库。
- **本地成员未识别**：确认已执行本地种子或改用 `npm run start:local` 启动。
- **受控对照 `COMPARISON_NOT_READY`**：按 [人工评估与对照 API](youtube-screening-evaluation.md) 使用相同参数和 `request_id` 重试初始化。

## 6. 回归测试与发布前清理顺序

运行全量离线回归测试与发布清理测试：

```sh
node --test tests/screening-release.test.mjs
npm run test:offline
npm run typecheck -- --incremental false
```

`npm run test:offline` 会拦截任何未模拟的外部网络请求（当前共 689 项测试）。

发布负责人按以下顺序执行，**禁止并发写入 `dist/`**：

1. 执行生产构建（独立本地校验可用 `npm run build`；托管部署使用对应构建入口）。
2. 在项目根目录运行发布清理脚本：

```sh
node scripts/prepare-screening-release.mjs
```

3. 清理通过后再归档或发布；清理失败立即停止。

Cloudflare Vite 插件会在构建时把本地配置复制到 `dist/server/.dev.vars`，仅靠 `.gitignore` 无法阻止打包带入。`scripts/prepare-screening-release.mjs` 会先扫描整棵 `dist/` 目录树（遇到符号链接或特殊文件直接报错退出），再递归删除其中的 `.env*` 与 `.dev.vars*`。每次重新构建后都必须重新执行清理。不要归档根目录 `.dev.vars`、`.sites-runtime/`、`.wrangler/`、`.vinext/` 或 `node_modules/`。

## 历史交付记录

- [2026-11-04 样例优先与清理脚本交付](superpowers/progress/2026-11-04-youtube-screening.md)
- [2026-11-20 主动找人与工作台改造进度](superpowers/progress/2026-11-20-discovery.md)
- [2026-12-07 个人 API 连接交付记录](superpowers/progress/2026-12-07-personal-api-connections.md)
