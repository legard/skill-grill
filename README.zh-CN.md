<div align="center">

[English](README.md) | **简体中文** | [Русский](README.ru.md)

# Skill Grill

**实战演练 [`mattpocock/skills`](https://github.com/mattpocock/skills)，五天冲上线。**

一款独立、非官方的浏览器卡牌策略游戏，用来上手演练 Matt Pocock 的 AI 工程工作流（[`mattpocock/skills`](https://github.com/mattpocock/skills)）。在周五前把「两步结账」送上生产环境，别让 Bot 的**上下文栈**挤爆进**降智区**。

[![立即开玩](https://img.shields.io/badge/%E7%AB%8B%E5%8D%B3%E5%BC%80%E7%8E%A9-GitHub_Pages-842950?style=for-the-badge)](https://legard.github.io/skill-grill/?lang=zh)
[![CI](https://github.com/legard/skill-grill/actions/workflows/ci.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/legard/skill-grill/actions/workflows/deploy.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ffe174.svg)](LICENSE)

<img src="docs/media/cover.png" alt="Skill Grill 封面图" width="820">

</div>

---

## 浏览器直接开玩

无需安装、无需注册、无后端依赖，进度全部保存在本地浏览器（`localStorage`），支持游戏内实时一键切换 **`EN / 中文 / RU`**。

- **游戏首页：** https://legard.github.io/skill-grill/?lang=zh
- **上线周（10 关主线战役）：** https://legard.github.io/skill-grill/play/?mode=campaign&lang=zh
- **自由局（5 天分支肉鸽 + 无尽加班）：** https://legard.github.io/skill-grill/play/?mode=run&lang=zh
- **每日拷问（全球同种子每日挑战）：** https://legard.github.io/skill-grill/play/?mode=daily&lang=zh
- **技能图鉴（25 张核心卡牌）：** https://legard.github.io/skill-grill/play/?codex=1&lang=zh

在任意链接后附加 `?lang=zh`、`?lang=en` 或 `?lang=ru` 即可指定启动语言。

<p align="center">
  <img src="docs/media/gameplay.gif" alt="Skill Grill 实机演示" width="820">
</p>

## 核心玩法

买家输入了第二张优惠券：应该覆盖第一张，还是叠加生效？如果 Bot 因为**上下文栈**超过 **145k Token** 跌进**降智区**而忘了你的决定，**战术龙卷风**就会在周五发布前把构建掀翻。

每一步都要消耗**剩余工时**并往 Bot 会话里塞入 Token。你需要把关键决策写进**仓库文件**，按**垂直切片**拆分工单，在**白班**（规划）和**夜班**（构建）之间及时 `/clear` 或 `/compact`，用最小代价平稳上线。

## 对应演练的技能（`mattpocock/skills`）

**技能图鉴（25 张）**中的每一张牌都对应 [`mattpocock/skills`](https://github.com/mattpocock/skills) 中的工程技能或上下文边界习惯：

| 分类 | 游戏内卡牌 |
|---|---|
| **规划与塑形（8）** | `/setup-matt-pocock-skills`、`/grill-with-docs`、`/grill-me`、`/prototype`、`/to-spec`、`/to-tickets`、`/wayfinder`、`/to-questionnaire` |
| **构建与交付（6）** | `/implement`、`/implement-spec`、`/tdd`、`/code-review`、`/pr`、`/retro` |
| **诊断与深潜（6）** | `/triage`、`/diagnosing-bugs`、`/improve-codebase-architecture`、`/research`、`/wizard`、`/wait-what` |
| **上下文边界（5）** | `Continue`、`/clear`、`/handoff`、`Subagent`、`/compact` |

### 游戏模式

| 模式 | 玩法亮点 |
|---|---|
| **上线周** | 3 幕 10 关剧情战役，包含双标签项目简报档案、办公室对话场景与交互式工程工作坊。 |
| **自由局 + 无尽加班** | 5 天分支路线肉鸽模式，包含突发事件、环境护栏 / 高风险护栏、Lena 的加码需求、Denis 的捷径与无尽加班。 |
| **每日拷问** | 按 `YYYY-MM-DD` 确定性生成的双关挑战，附带每日词条、连胜统计与无剧透战绩分享卡。 |
| **暗黑 Matt · 规则制定者** | 隐藏双阶段 Boss 战，用阶段边界操作和干净的工程习惯反制破坏规则的攻击。 |
| **技能图鉴** | 收录 20 个工程技能与 5 项阶段边界操作的 25 卡交互图鉴。 |

## 游戏截图

<table>
  <tr>
    <td><img src="docs/media/04-table-zh.png" alt="Skill Grill 简体中文主界面"><br><sub>上线周主牌桌（简体中文：上下文栈、仓库文件与技能手牌）</sub></td>
    <td><img src="docs/media/02-dossier-en.png" alt="项目简报与上线周总览"><br><sub>双标签项目简报档案与本周路线图</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/03-codex-en.png" alt="25 卡技能图鉴"><br><sub>25 卡技能图鉴（20 个技能 + 5 项阶段边界）</sub></td>
    <td><img src="docs/media/01-table-en.png" alt="Skill Grill 英文主界面"><br><sub>支持 EN / 简体中文 / RU 无损实时切换</sub></td>
  </tr>
</table>

## 本地开发与测试

需要 **Node.js 22.x**（`>=22.0.0 <23.0.0`）。

```bash
git clone https://github.com/legard/skill-grill.git
cd skill-grill
npm ci
npm run dev
```

打开 `http://127.0.0.1:4173/?lang=zh`。项目采用零构建原生 ES 模块（位于 `public/`），修改代码后刷新页面即可生效。

```bash
npx playwright install chromium

npm run lint                # ESLint 检查
npm run preflight           # Node 22、语法、资源 SHA-256 与 EN/ZH/RU 翻译一致性校验
npm test                    # 400+ 确定性规则、平衡、音频、特效与本地化单元测试
npm run test:smoke:desktop  # EN / ZH / RU 桌面端与移动端 CJK 冒烟测试
npm run test:e2e            # 完整 Playwright E2E 回归套件
```

## 文档

- [架构与确定性内核（EN）](docs/ARCHITECTURE.md)
- [本地化指南（EN / ZH / RU）](docs/LOCALIZATION.md)
- [贡献指南](CONTRIBUTING.md)
- [更新日志](CHANGELOG.md)
- [安全策略](SECURITY.md)

## 致谢与免责声明

- **领域灵感：** Skill Grill 是一款受 Matt Pocock 的 AI 工程工作流及 [mattpocock/skills](https://github.com/mattpocock/skills) 启发的独立非官方开源教育游戏，与 Matt Pocock 无隶属或背书关系。游戏中的工时、Token 消耗与风险阈值均为游戏机制，不代表真实模型表现。
- **字体：** 内置的 `Oswald`、`Onest` 与 `JetBrains Mono` 字体子集遵循 **SIL OFL-1.1** 协议（`public/play/assets/style-bold-comic/OFL.txt`），中文采用系统无衬线 CJK 字体栈。
- **音频：** 全部自适应配乐与音效均通过浏览器 Web Audio API 实时程序化合成。

## 开源协议

基于 [MIT License](LICENSE) 发布。
