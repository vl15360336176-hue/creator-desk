# CreatorDesk 技术实现概览

本文说明 CreatorDesk 的系统架构、核心业务流、安全边界与测试验证方式。面向日常操作请看 [系统完整操作手册](../USER_GUIDE.md)，面向本地环境与发布步骤请看 [本地运行与交付指南](youtube-screening-setup.md)。

## 系统定位与两种运行形态

CreatorDesk 把海外红人寻源、多步证据初筛、合作报价测算、团队共享 CRM 与个人邮箱外联放在同一个 Web 工作台。

- **团队版（全栈运行）**：基于 Next.js 16 (Vinext)、Cloudflare Workers 与 Cloudflare D1 (SQLite)。所有状态持久化在 D1，通过角色权限、同源校验与并发版本锁保护写入。
- **公开体验版（纯静态运行）**：由 `scripts/build-public-demo.mjs` 打包到 `dist-public-demo/`。构建产物通过同步加载 `demo-runtime.js` 拦截浏览器内的 `/api/*` 请求，并设置 CSP `connect-src 'none'` 阻止真实网络请求。操作只保留在当前页面会话，刷新或点击「重置演示数据」即可恢复。

## 核心业务模块与工程设计

### 1. 聚星多平台寻源与 YouTube AI 主动找人

系统支持两种找人路径：

- **聚星多平台找人（YouTube / Instagram / TikTok）**：由 `lib/nox-plan.mjs`、`lib/nox-http.mjs` 与 `public/nox-search.mjs` 实现。先用 DeepSeek 按目标市场语言生成细分赛道词和排除词（不扣聚星积分），再按条件检索或通过标杆账号找相似达人。探底预算默认 15 分，支持把打回原因反哺给下一轮策划。
- **YouTube AI 主动找人与名单导入**：由 `lib/screening/` 与 `public/crm-screening.mjs` 实现。填写 Brief 后先生成待确认的 Rubric 和搜索词；确认前不调用 YouTube。确认后按步骤搜索、按频道去重、核验已有 CRM 身份，先用订阅数、近 10 条均播和频道自设地区等硬条件做程序预检，再进入大模型深筛。手动导入模式支持一次粘贴最多 1,000 行链接或 `@handle`，每批最多开放 20 位。

DeepSeek 在初筛中承担四个固定角色，由确定性控制器管理状态、预算和恢复（未使用 LangGraph）：

| 角色 | 职责与边界 |
| :--- | :--- |
| `planner` | 从 Brief 整理待确认的标准；主动找人时同时拟定搜索方案 |
| `researcher` | 读取当前频道资料，记录已知事实与资料缺口，可调用受限补查工具（最多扩展至 20 条视频） |
| `analyst` | 输出 `priority`、`consider`、`not_fit` 或 `insufficient`，附理由、原文引用与缺口 |
| `reviewer` | 独立复核建议并交给人工，或退回补查与修订（单个候选最多返工 2 轮） |

关键约束：

- 所有引用都经过原文位置核对，API 数值快照与频道撰写文本分开引用。
- 频道自设地区不代表粉丝受众地区，检索语言不代表口播语言。系统不观看完整视频，也不推断报价或合作意愿。
- 每个主动找人任务最多预约 5 次 YouTube 搜索；每个候选最多预留 12 次模型请求（一批最多 242 次，含 `planner` 的 2 次）。
- 公开证据快照有效期为 7 天，按访问惰性过期；过期后隐藏旧原文与旧结论，刷新资料需新建任务。
- 流程依赖页面逐步推进，没有后台长任务队列。离开页面停止新步骤，重开任务后需手动继续。结果未知的付费请求必须经人工明确确认才允许重试。

任务协作抽屉（`public/agent-collaboration.mjs`）展示任务总览与单候选角色交接记录，接口各自返回最近最多 100 条事件，不展示模型内部思考。

### 2. 合作测算与 D1 缓存

合作测算由 `lib/evaluator/` 与 `public/crm-evaluator.mjs` 实现，核心纯函数收口在 `public/shared/evaluator-math.mjs`：

- Node 服务端与浏览器原生 ESM 复用同一份 `evaluate()`。首次拉取样本后，修改报价、调整目标 CPM 或取消勾选单条视频全部在浏览器内即时重算，不重复消耗 YouTube 配额。
- 默认取最近 10 条符合条件的公开长视频，计算均值、中位数与 P25。预估 CPM = 单条报价 × 1,000 ÷ 中位播放量；报价上限 = 目标 CPM × 中位播放量 ÷ 1,000。
- 公开样本按频道 ID 与链接别名（`@handle`、视频链接）缓存在 D1 的 `evaluator_cache` 表中，有效期 24 小时，取样时清理超过 30 天的旧记录。

### 3. 共享 CRM、身份索引与防撞单

CRM 核心逻辑在 `lib/crm.mjs` 与 `db/schema.ts`：

- 达人基础档案（`crm_creators`）全团队共享，项目合作记录（`crm_links`）按项目独立存储报价、状态、负责人与跟进日期。
- 身份查重依赖 `crm_creator_identities` 归一化索引表（由 `drizzle/0004_identity_and_indexes.sql` 引入），在写入和入库时按当前候选身份键做作用域校验，兼顾大库性能与并发隔离。
- 写入操作使用 `version` 乐观锁防止多人覆盖，并与审计日志（`crm_audit`）在同一批处理中原子提交。
- 标记全局「不再联系」会清空该达人在所有项目中的跟进日期，并拦截手工外联与系统内发信；只有管理员可凭原因解除。
- 只有在 `live` 模式下经人工填写说明、勾选缺口确认后，筛选候选才会关联进项目。详见 [项目工作台说明](project-workspace.md)。

### 4. 个人 API 连接与邮箱隐私边界

- **个人 API 连接**（`lib/integrations/`、`public/crm-integrations.mjs`）：成员在「我的 API」绑定自己的 YouTube、DeepSeek 与聚星 Key。凭据使用独立主密钥 `PROVIDER_CREDENTIALS_KEY` 做 AES-GCM 加密并存入 `crm_provider_connections`（`drizzle/0006_slimy_glorian.sql`），AAD 绑定站点、成员、服务商、连接 ID 与密钥版本。保存后不回显明文，不进入普通导出与团队备份。管理员不能代其他成员执行消耗其个人 Key 的步骤。详见 [连接个人 API](personal-api-connections.md)。
- **邮箱集成**（`lib/mail.mjs`、`lib/gmail.mjs`、`lib/feishu-mail.mjs`）：飞书邮箱与 Gmail 的 OAuth 令牌、邮件正文和系统草稿均按成员隔离并加密存储，仅连接本人可见；团队只共享手工录入的沟通摘要。发信超时或结果不明时锁定草稿，避免重复发送。

## 本地运行与验证命令

要求 Git 与 Node.js >= 22.13.0。进入仓库根目录先安装依赖：

```sh
npm run install:ci
```

启动本地团队版（自动检查并应用 `drizzle/0000`–`0006` 迁移、生成本地 `.dev.vars` 并开启本机免登录）：

```sh
npm run start:local
```

构建并预览公开体验版：

```sh
npm run build:public-demo
python3 -m http.server 5188 --bind 127.0.0.1 --directory dist-public-demo
```

执行离线回归测试、类型检查与生产构建：

```sh
npm run test:offline
npm run typecheck -- --incremental false
npm run build
```

离线测试套件 `npm run test:offline` 启用外部网络拦截护栏，任何未模拟的外网请求都会直接失败（当前共 689 项测试）。生产发布前须在构建后执行 `node scripts/prepare-screening-release.mjs`，清理 `dist/` 内可能带入的 `.env*` 与 `.dev.vars*`。完整手工迁移与恢复步骤见 [本地运行与交付指南](youtube-screening-setup.md)。

## 代码结构与延伸文档

- 后端核心：`lib/crm.mjs`、`lib/screening/`、`lib/evaluator/`、`lib/integrations/`、`lib/nox-plan.mjs`、`lib/mail.mjs`
- 前端工作台：`public/workspace.html`、`public/crm.js`、`public/desk-ui.mjs`、`public/nox-search.mjs`、`public/crm-screening.mjs`、`public/crm-evaluator.mjs`、`public/crm-integrations.mjs`、`public/agent-collaboration.mjs`
- 公开体验版：`demo/`、`scripts/build-public-demo.mjs`
- 延伸阅读：
  - [项目工作台说明](project-workspace.md)
  - [连接个人 API](personal-api-connections.md)
  - [本地运行与交付指南](youtube-screening-setup.md)
  - [备份与恢复说明](backup-and-restore.md)
  - [YouTube 初筛设计与验证](youtube-screening-design-and-validation.md)
  - [人工评估与对照 API](youtube-screening-evaluation.md)
  - [工程与集成边界参考（英文）](../INTEGRATION.md)

## 历史验证记录

- 2026-11-04 至 2026-11-05：样例优先版本与发布清理脚本交付，记录见 [2026-11-04 开发进度](superpowers/progress/2026-11-04-youtube-screening.md)。
- 2026-11-20 至 2026-11-24：Brief 主动找人、工作台改造及小样本真实 YouTube 试跑（5 次搜索返回 155 个独立频道，程序预检剔除 130 个，10 个进入深筛得到 7 位 `priority` 与 3 位 `consider`），记录见 [2026-11-20 开发进度](superpowers/progress/2026-11-20-discovery.md)。
- 2026-12-07：个人 API 加密存储与前端接入两波交付，记录见 [2026-12-07 开发进度](superpowers/progress/2026-12-07-personal-api-connections.md)。
