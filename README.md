<div align="center">

<img src="public/favicon.svg" width="56" height="56" alt="CreatorDesk Logo" />

# CreatorDesk

**面向出海红人营销团队的全链路工作台**<br />
从一份海外投放需求出发，找到合适的达人，核对报价与档期，再把跟进记录留给团队。

[![Tests](https://img.shields.io/badge/tests-689%20passing-2da44e?style=flat-square)](tests/)
[![Runtime](https://img.shields.io/badge/runtime-Cloudflare%20Workers-000000?style=flat-square)](package.json)
[![Database](https://img.shields.io/badge/DB-D1%20%2B%20Drizzle-f38020?style=flat-square)](db/schema.ts)
[![Node](https://img.shields.io/badge/node-%3E%3D22.13-339933?style=flat-square)](package.json)
[![Channels](https://img.shields.io/badge/channels-YT%20%C2%B7%20IG%20%C2%B7%20TT-4f46e5?style=flat-square)](#features)

**[在线体验 CreatorDesk ↗](https://open-bat-d1gmat0nxef735dce-1558188214.tcloudbaseapp.com/creatordesk-demo/)** · [样例操作](#demo) · [核心功能](#features) · [界面预览](#screenshots) · [系统架构](#architecture) · [技术栈与结构](#stack) · [快速启动](#quickstart) · [完整文档](#docs)

<br />

<img src="docs/images/02-sourcing.jpg" alt="AI 寻源工作台，按条件筛选美国美妆达人并查看推荐依据" width="100%" />

</div>

<a id="demo"></a>
## 体验美国美妆投放样例

[打开美国美妆达人筛选工作台](https://open-bat-d1gmat0nxef735dce-1558188214.tcloudbaseapp.com/creatordesk-demo/)，从「工作概览」开始。公开体验版由腾讯云 CloudBase 静态托管，使用默认测试域名。若出现腾讯云提示页，确认域名后点击「继续访问」。

公开体验版和团队版共用工作台界面。样例中的达人、频道、报价和沟通记录均为合成数据。无需登录或配置密钥，操作只影响当前页面，刷新或点击「重置演示数据」即可恢复。真实发信、密钥配置和团队备份均已停用。

1. 从**工作概览**进入「美国开架底妆首发」，查看今天需要跟进谁、谁已回复、哪个项目可能撞档。
2. 点击「查看符合条件的达人」进入 **AI 寻源**。样例中 8 位候选有 5 位符合条件，可切换到「待核实」或「已排除」查看原因。选择「YouTube AI 主动找人」查看四问决策卡，展开「查看资料与步骤」核对原文。
3. 打开「杏色试色台」的**达人档案**，点击「查看关联记录」核对另一位同事的合作档期。
4. 进入**合作测算**。10 条有效视频的中位播放量为 22,300。把报价从 680 美元改为 540 美元，预估 CPM 从 30.49 美元降至 24.22 美元。取消勾选一条视频，可继续比较样本变化。

[本地运行公开体验版](#quickstart) · [配置本地团队版](#team)

<a id="features"></a>
## 核心功能模块

| 模块 | 解决什么业务痛点 | 关键工程与风控机制 |
| :--- | :--- | :--- |
| **工作概览与待办** | 按负责人查看逾期、今日跟进、待处理回复和进行中的项目 | 从概览进入对应的待办列表，也可按项目查看寻源进度和候选分布 |
| **AI 寻源** | 把合作需求转成当地语言关键词，在 YouTube、Instagram、TikTok 搜索或按标杆账号找相似达人 | 区分硬性条件和可放宽条件，支持排除词与不匹配原因反馈。AI 拆词不扣聚星积分，真实模型调用单独计费，聚星探底预算默认 15 分 |
| **多步证据初筛** | 从「先看谁、为什么值得看、还缺什么、下一步做什么」四个问题核对推荐 | 程序先检查数值门槛，再做原文引证与独立复核。频道自设地区与受众地区分开判断，单个候选最多返工 2 轮、预留 12 次模型请求 |
| **合作测算** | 输入 YouTube 主页、账号、频道 ID 或视频链接，比较不同报价和样本下的预估成本 | 默认取最近 10 条符合条件的长视频，显示均值、中位数和 P25。报价影响 CPM，目标 CPM 和中位播放量决定报价上限 |
| **共享 CRM 与防撞单** | 联系前核对其他项目、负责人、报价与沟通时间线 | 同一达人共享一份档案，各项目独立保存合作记录。通过频道 ID 与账号归一化查重，支持全局「不再联系」标记和并发版本检查 |
| **邮件工作台** | 在团队版中连接飞书邮箱或 Gmail，人工预览后发信 | 邮件原文仅连接人可见，团队共享手工沟通摘要。发信结果不明确时锁定草稿，防止重复发送 |

<a id="screenshots"></a>
## 界面预览

以下截图均截自公开体验版，使用模拟数据。

<table>
  <tr>
    <td width="50%">
      <img src="docs/images/05-pricing.jpg" alt="合作测算与 CPM 报价评估" width="100%" />
      <br />
      <sub><b>合作测算与 CPM 评估</b> · 修改报价、调整视频样本，实时比较预估 CPM</sub>
    </td>
    <td width="50%">
      <img src="docs/images/01-workspace.jpg" alt="工作概览与今日待办" width="100%" />
      <br />
      <sub><b>工作概览与今日待办</b> · 按负责人查看到期待办、下一步行动与项目进度</sub>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/images/03-decision.jpg" alt="四问决策卡与人工复核" width="100%" />
      <br />
      <sub><b>四问决策卡与人工复核</b> · 核对推荐理由、原文依据、资料缺口与下一步</sub>
    </td>
    <td width="50%">
      <img src="docs/images/04-profile.jpg" alt="达人共享档案与跨项目沟通时间线" width="100%" />
      <br />
      <sub><b>达人共享档案与跨项目时间线</b> · 核对档期、项目报价、视频表现与沟通记录</sub>
    </td>
  </tr>
</table>

<a id="architecture"></a>
## 系统架构与数据流

下图展示团队版的数据流。公开体验版只加载静态文件，浏览器内的模拟接口负责提供演示数据与计算结果。

```mermaid
flowchart LR
    A["输入项目 Brief / 达人链接"] --> B["控本召回与硬门槛预检<br/>固定红线 · 可放宽条件 · 积分上限"]
    A --> C["合作测算引擎<br/>D1 24h 别名缓存 · 中位数 / P25 / CPM"]
    B --> D["多步证据校验与入库闸门<br/>原文引证 · 唯一身份 · 缺口勾选 · DNC"]
    C --> D
    D --> E["团队共享 CRM 与建联<br/>达人底表 · 项目合作单 · 飞书 / Gmail"]
```

<details>
<summary>已验证的工程指标与核心设计细节（点击展开）</summary>

1. **前置程序预检，把大模型留给真正需要语义判断的样本**
   - 订阅区间、近 10 条有效上传均播、同频道去重全部在规则层完成。[一次美国美妆项目的试跑记录](docs/superpowers/progress/2026-11-20-discovery.md#真实结果)显示，5 次 YouTube 搜索返回 155 个独立频道。规则预检剔除了 122 个不符合条件和 8 个缺少必需数据的频道。10 个通过预检进入深筛，达到数量上限后，其余 15 个未检查播放量。此处是历史试跑结果，页面截图使用独立的合成样例。
   - 过线候选再进入「事实与缺口提取 → 原文引证定档 → 独立校验纠偏」多步证据流，专门拦截无原文支撑的推断。

2. **合作测算的同构计算与合规保护**
   - 核心算法收口在零依赖共享模块 [`public/shared/evaluator-math.mjs`](public/shared/evaluator-math.mjs)，Node 服务端与浏览器原生 ESM 直接复用同一份 `evaluate()`，首次拉取样本后可在浏览器中改报价、改目标 CPM 和剔除视频，无须重复取样。
   - 预估 CPM = 单条报价 × 1,000 ÷ 中位播放量。报价上限 = 目标 CPM × 中位播放量 ÷ 1,000。样本无有效中位播放量时不输出估算。
   - 公开视频样本按频道 ID 与链接别名（`@handle` / 视频链接）在 D1 中缓存 24 小时。取样时清理超过 30 天的记录。团队版可使用个人 YouTube 连接，部署者可设置 `YOUTUBE_EVALUATOR_ANALYTICS_APPROVED=false` 关闭真实测算。

3. **自动化测试与发布安全护栏**
   - 离线测试 **689 项**（运行 `npm run test:offline` 复现），覆盖身份归一化查重、并发版本锁、全局「不再联系」实时拦截、单号测算公式边界与 D1 缓存策略。
   - 团队版对写入和测算请求进行来源与角色校验。发布脚本 [`scripts/prepare-screening-release.mjs`](scripts/prepare-screening-release.mjs) 自动清理构建产物中的本地 `.dev.vars`，防止密钥带入发布包。

</details>

<a id="stack"></a>
## 技术栈与项目结构

| 层次 | 选型 | 说明 |
| :--- | :--- | :--- |
| **应用框架与运行时** | Next.js 16 (Vinext) + Cloudflare Workers | API 路由与静态工作台统一部署 |
| **公开体验版** | Vite + 浏览器内模拟 API | 独立静态目录，已发布到腾讯云 CloudBase 的 `/creatordesk-demo/` 子目录 |
| **数据库与迁移** | Cloudflare D1 (SQLite) + Drizzle ORM | `0000`–`0007` 增量 SQL 迁移管理 |
| **前端交互** | 原生浏览器 ESM + CSS | 前后端复用 `public/shared/` 纯函数，工作台适配桌面与手机 |
| **外部服务集成** | YouTube Data API v3 · 聚星 · DeepSeek · 飞书 / Gmail | 个人 API 由服务端加密保存，保存后页面不回显完整密钥 |
| **测试与类型校验** | Node 内置 `node:test` · Zod · TypeScript | 边界参数严格 Schema 校验 |

```text
creator-desk/
├── app/api/                  # CRM、寻源、合作测算、个人 API、邮件与备份路由
├── db/ & drizzle/            # Drizzle 表定义与 0000~0007 SQL 迁移脚本
├── lib/
│   ├── crm.mjs               # 共享达人档案、项目关联与防撞单核心逻辑
│   ├── integrations/         # 个人 API AES-GCM 加密存储、验证与运行时解析
│   ├── screening/            # YouTube 初筛、多步证据校验与身份索引
│   └── evaluator/            # 合作测算 YouTube 适配、D1 24h 缓存与服务层
├── public/
│   ├── shared/               # 前后端同构纯函数（evaluator-math、nox-tiering 等）
│   ├── workspace.html        # 工作台主入口
│   ├── crm-*.mjs             # 寻源、合作测算、我的 API、项目管理与邮件视图
│   └── desk-ui.mjs / desk.css # 工作概览、寻源结果与达人详情组件和样式
├── demo/                     # 公开体验版的模拟接口、合成数据与浏览器入口
├── scripts/                  # 本地启动、静态体验版构建与发布前检查
└── tests/                    # 单元测试与集成测试
```

<a id="quickstart"></a>
## 本地快速启动

准备 Git 与 Node.js 22.13.0 或更高版本。进入仓库根目录后先执行一次 `npm run install:ci`。

### 公开体验版

以下命令使用 Python 3 启动本机静态服务，也可以用其他静态服务器托管 `dist-public-demo/`。

```sh
npm run build:public-demo
python3 -m http.server 5188 --bind 127.0.0.1 --directory dist-public-demo
```

打开 [本机公开体验版](http://127.0.0.1:5188/)。构建脚本只复制工作台所需的静态文件，入口为 `dist-public-demo/index.html`。模拟脚本先于工作台模块执行，浏览器的内容安全策略同时禁止真实网络接口请求。发布到静态托管时只上传 `dist-public-demo/` 内的文件，保留子目录结构。

<a id="team"></a>
### 本地团队版

同一站点可开通多个公司工作区。默认工作区保留原有数据，站点管理员可在「团队与设置」中新建工作区并指定首位管理员。同一账号加入多家公司后，可在顶部切换。每个工作区单独管理项目、达人、合作记录、个人 API、邮件和备份。详见[工作区操作与部署说明](docs/workspaces.md)。

```sh
npm run start:local
```

首次启动会初始化本地数据库、补齐迁移并生成本地加密配置。打开 [本机工作台](http://127.0.0.1:5173/)，默认进入「AI 寻源」。在「我的 API」中配置个人连接后可使用对应服务，真实请求可能消耗配额或产生费用。没有密钥时，仍可使用共享 CRM 和「合作测算 → 加载模拟样本」。

<details>
<summary>高级 / 手动初始化与环境变量配置（可选）</summary>

如需手动分步初始化或用于线上托管部署，可复制 [`.dev.vars.example`](.dev.vars.example) 为 `.dev.vars`，并参考 [本地环境、迁移与发布指南](docs/youtube-screening-setup.md) 依次执行 `drizzle/0000`–`0007` 迁移与 `scripts/prepare-screening-release.mjs` 发布清理。

</details>

### 离线测试与类型检查

```sh
npm run test:offline
npm run typecheck -- --incremental false
```

<a id="docs"></a>
## 延伸文档

| 文档 | 说明 |
| :--- | :--- |
| [系统完整操作手册](USER_GUIDE.md) | 工作台各模块的日常操作步骤与权限说明 |
| [连接个人 API](docs/personal-api-connections.md) | 网页内连接 YouTube、DeepSeek、聚星 Key 与常见排查 |
| [技术实现概览](docs/technical-overview.md) | 系统架构、寻源校验流、合作测算、安全边界与测试基线 |
| [本地环境、迁移与发布指南](docs/youtube-screening-setup.md) | D1 `0000`–`0007` 迁移顺序、环境变量与发布前清理步骤 |
| [工程与集成边界参考（英文）](INTEGRATION.md) | 凭据隔离、邮箱存储与回归测试契约 |
| [飞书邮箱接入配置](FEISHU_MAIL_SETUP.md) / [Gmail 接入配置](GMAIL_SETUP.md) | 团队版邮箱 OAuth 凭据部署指引 |
