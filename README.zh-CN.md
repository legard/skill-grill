<div align="center">

[English](README.md) | **简体中文** | [Русский](README.ru.md)

# Skill Grill

**实战演练 [`mattpocock/skills`](https://github.com/mattpocock/skills)，五天冲上线。**

一款独立、非官方的浏览器卡牌策略游戏，用来上手演练 Matt Pocock 的 AI 工程工作流。在周五前把「两步结账」送上生产环境，别让你的 AI 编程助手跌进**降智区**。

[![立即开玩](https://img.shields.io/badge/%E7%AB%8B%E5%8D%B3%E5%BC%80%E7%8E%A9-GitHub_Pages-842950?style=for-the-badge)](https://legard.github.io/skill-grill/?lang=zh)
[![Skills](https://img.shields.io/badge/Practice-mattpocock%2Fskills-2b1c3d?style=for-the-badge)](https://github.com/mattpocock/skills)

[![CI](https://github.com/legard/skill-grill/actions/workflows/ci.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/legard/skill-grill/actions/workflows/deploy.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ffe174.svg)](LICENSE)

<img src="public/social-preview.png" alt="Skill Grill 封面图" width="820">

</div>

---

无需安装、无需注册、无后端依赖，进度自动保存在本地浏览器。页面会根据浏览器语言自动匹配，也支持在顶部一键实时切换 **`EN / 中文 / RU`**。

**[直接打开 Skill Grill →](https://legard.github.io/skill-grill/?lang=zh)**

<p align="center">
  <img src="docs/media/gameplay.gif" alt="Skill Grill 实机演示：上线周、自由局、每日拷问与实时 EN/ZH 切换" width="820">
</p>

## 核心玩法

你作为技术负责人，要在周五前和 AI 编程助手 **Bot** 一起上线「两步订阅结账」。

买家输入了第二张优惠券：应该覆盖第一张，还是叠加生效？如果 Bot 的**上下文栈**超过 **145k Token** 跌进**降智区**，它就会忘记之前定好的规则并触发**战术龙卷风**——失控的重写会直接在发布前把构建掀翻。

每一步都要消耗**工时预算**并往会话里塞入 Token。你需要把敲定的决策写进**仓库文件**，按**垂直切片**拆分工单，在**白班**（规划）和**夜班**（构建）之间及时 `/clear` 或 `/compact`，用最小代价平稳上线。

## 对应演练的技能（`mattpocock/skills`）

**技能图鉴（25 张卡）**完整收录了 [`mattpocock/skills`](https://github.com/mattpocock/skills) 中的 **20 个工程技能**与 **5 项上下文边界操作**：

| 分类 | 游戏内卡牌 |
|---|---|
| **规划与塑形（8）** | `/setup-matt-pocock-skills`、`/grill-with-docs`、`/grill-me`、`/prototype`、`/to-spec`、`/to-tickets`、`/wayfinder`、`/to-questionnaire` |
| **构建与交付（6）** | `/implement`、`/implement-spec`、`/tdd`、`/code-review`、`/pr`、`/retro` |
| **诊断与深潜（6）** | `/triage`、`/diagnosing-bugs`、`/improve-codebase-architecture`、`/research`、`/wizard`、`/wait-what` |
| **上下文边界（5）** | `Continue`、`/clear`、`/handoff`、`Subagent`、`/compact` |

> 想在自己的真实代码库里直接用上这些技能？可从 [`mattpocock/skills`](https://github.com/mattpocock/skills) 一键安装：
>
> ```bash
> npx skills@latest add mattpocock/skills
> ```

## 游戏模式

| 模式 | 玩法亮点 | 直达链接 |
|---|---|---|
| **上线周** | 3 幕 10 关主线战役，包含项目简报与本周路线图、办公室剧情对话、交互式工程工作坊与周五上线演示。 | [开始上线周 →](https://legard.github.io/skill-grill/play/?mode=campaign&lang=zh) |
| **自由局 + 无尽加班** | 5 天分支路线肉鸽模式，包含 4 名角色、随机突发事件、19 项持久 `/retro` 工程护栏（含高收益高代价选项）、产品经理加码需求、同事捷径与无尽加班。 | [开始自由局 →](https://legard.github.io/skill-grill/play/?mode=run&lang=zh) |
| **每日拷问 + 对决** | 按 `YYYY-MM-DD` 确定性生成的双关每日挑战，附带 11 项轮换词条、开放式 7 日归档、跨语言 `?challenge=` 对决与无剧透战绩分享卡。 | [挑战每日拷问 →](https://legard.github.io/skill-grill/play/?mode=daily&lang=zh) |
| **技能图鉴** | 交互式速查手册，覆盖全部 20 个工程技能与 5 项上下文边界操作，并追踪熟练度与可复制实战提示词。 | [打开技能图鉴 →](https://legard.github.io/skill-grill/play/?codex=1&lang=zh) |
| **暗黑 Matt · 规则制定者** | 可解锁双阶段 Boss 战，用干净的阶段边界操作反制破坏规则的攻击。 | 游戏内解锁 |

## 游戏截图

<table>
  <tr>
    <td><img src="docs/media/05-table-zh.png" alt="Skill Grill 简体中文主界面"><br><sub>上线周主牌桌（简体中文）：上下文栈、仓库文件与技能手牌</sub></td>
    <td><img src="docs/media/02-run-map-en.png" alt="自由局五天分支路线图"><br><sub>自由局：5 天分支路线图与风险/收益预告</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/03-daily-en.png" alt="每日拷问词条牌桌"><br><sub>每日拷问：确定性每日词条、风险区管理与跨语言对决</sub></td>
    <td><img src="docs/media/04-codex-en.png" alt="25 卡技能图鉴"><br><sub>技能图鉴：全部 20 个工程技能与 5 项上下文边界操作</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/01-table-en.png" alt="Skill Grill 英文主界面"><br><sub>无损实时切换至 English (EN)</sub></td>
    <td><img src="docs/media/06-table-ru.png" alt="Skill Grill 俄文主界面"><br><sub>无损实时切换至 Русский (RU)</sub></td>
  </tr>
</table>

## 本地开发与测试

需要 **Node.js 22.x**（`>=22.13.0 <23.0.0`）。

```bash
git clone https://github.com/legard/skill-grill.git
cd skill-grill
npm ci
npm run dev
```

打开 `http://127.0.0.1:4173/`。项目采用零构建原生 ES 模块（位于 `public/`），修改代码后刷新页面即可生效。

```bash
# 首次运行浏览器 E2E 检查前安装 Playwright Chromium
npx playwright install chromium

npm run check          # 一键运行 lint (--max-warnings=0)、preflight、单元测试与 E2E 冒烟
```

也可以按需单独运行：

```bash
npm run lint           # 严格 ESLint 检查（--max-warnings=0，隔离零 DOM 核心 / 浏览器 / Node）
npm run preflight      # Node >=22.13、语法、122/122 资源 SHA-256、本地链接与 EN/ZH/RU 翻译及 HTML 白名单校验
npm test               # 并行确定性规则、平衡、安全、性能与本地化单元测试套件
npm run test:balance   # 主线战役与发布策略平衡门禁
npm run test:smoke     # EN / ZH / RU 桌面端与移动端 CJK 冒烟测试
npm run test:e2e       # 完整 Playwright E2E 回归套件（Campaign、Run、Daily、Dark Matt）
node scripts/capture-roguelite-screenshots.mjs --check  # 36 帧 EN/ZH/RU 视觉与零溢出门禁
```

## 文档

- [架构与确定性内核（EN）](docs/ARCHITECTURE.md)
- [本地化指南 EN / ZH / RU（EN）](docs/LOCALIZATION.md)
- [贡献指南（EN）](CONTRIBUTING.md)
- [更新日志（EN）](CHANGELOG.md)
- [安全策略（EN）](SECURITY.md)

## 致谢与免责声明

- **灵感来源：** Skill Grill 是一款受 Matt Pocock 的 AI 工程工作流及 [mattpocock/skills](https://github.com/mattpocock/skills) 启发的独立非官方开源教育游戏，与 Matt Pocock 无隶属或背书关系。游戏中的工时、Token 消耗与风险阈值均为游戏机制，不代表真实模型表现。
- **字体：** 内置的 `Oswald`、`Onest` 与 `JetBrains Mono` 字体子集遵循 **SIL OFL-1.1** 协议（`public/play/assets/style-bold-comic/OFL.txt`），中文采用系统无衬线 CJK 字体栈。
- **音频：** 全部自适应配乐与音效均通过浏览器 Web Audio API 实时程序化合成。

## 开源协议

基于 [MIT License](LICENSE) 发布。
