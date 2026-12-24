<div align="center">

**English** | [简体中文](README.zh-CN.md) | [Русский](README.ru.md)

# Skill Grill

**Practice [`mattpocock/skills`](https://github.com/mattpocock/skills). Five days to ship.**

An independent, unofficial browser card strategy game for practicing Matt Pocock's AI engineering workflow. Ship two-click checkout by Friday while keeping your AI agent's **Context Stack** out of the **Dumb Zone**.

[![Play Now](https://img.shields.io/badge/Play_Now-GitHub_Pages-842950?style=for-the-badge)](https://legard.github.io/skill-grill/)
[![Skills](https://img.shields.io/badge/Practice-mattpocock%2Fskills-2b1c3d?style=for-the-badge)](https://github.com/mattpocock/skills)

[![CI](https://github.com/legard/skill-grill/actions/workflows/ci.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/legard/skill-grill/actions/workflows/deploy.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ffe174.svg)](LICENSE)

<img src="docs/media/cover.png" alt="Skill Grill — Practice mattpocock/skills" width="820">

</div>

---

## Play in Your Browser

No install, no account, no backend — runs 100% locally in your browser with automatic local save (`localStorage`) and live **`EN / 中文 / RU`** switching.

- **Title Page:** https://legard.github.io/skill-grill/
- **Ship Week (10-Stage Campaign):** https://legard.github.io/skill-grill/play/?mode=campaign&lang=en
- **Free Run (5-Day Roguelite + Overtime):** https://legard.github.io/skill-grill/play/?mode=run&lang=en
- **Daily Grill (Shared Daily Seed):** https://legard.github.io/skill-grill/play/?mode=daily&lang=en
- **Skill Codex (25 Cards):** https://legard.github.io/skill-grill/play/?codex=1&lang=en

Append `?lang=en`, `?lang=zh`, or `?lang=ru` to any URL to launch directly in that language.

<p align="center">
  <img src="docs/media/gameplay.gif" alt="Skill Grill gameplay preview: landing page, playing /setup-matt-pocock-skills and /grill-with-docs, Skill Codex, and live EN/ZH language switching" width="820">
</p>

## What Makes It Tick

A shopper enters a second coupon. Does it replace the first one or stack with it? If Bot forgets your decision because the **Context Stack** overflowed past **145k tokens** into the **Dumb Zone**, a **Tactical Tornado** tears through the build right before Friday release.

Every move spends **Hours to Ship** and adds tokens to Bot's session. Write decisions to **Repo Files**, split work into **vertical slices**, clear or compact context between **Day Shift** (planning) and **Night Shift** (building), and decide when a quick prototype saves two hours of rework.

## Skills You Practice (`mattpocock/skills`)

Every card in the **25-card Skill Codex** maps directly to an agent skill or context-boundary habit from [`mattpocock/skills`](https://github.com/mattpocock/skills):

| Category | Cards in Skill Grill |
|---|---|
| **Planning & Shaping (8)** | `/setup-matt-pocock-skills`, `/grill-with-docs`, `/grill-me`, `/prototype`, `/to-spec`, `/to-tickets`, `/wayfinder`, `/to-questionnaire` |
| **Building & Shipping (6)** | `/implement`, `/implement-spec`, `/tdd`, `/code-review`, `/pr`, `/retro` |
| **Diagnosis & Deep Work (6)** | `/triage`, `/diagnosing-bugs`, `/improve-codebase-architecture`, `/research`, `/wizard`, `/wait-what` |
| **Context Boundaries (5)** | `Continue`, `/clear`, `/handoff`, `Subagent`, `/compact` |

> Ready to use the real skills in your own codebase? Install them directly from [`mattpocock/skills`](https://github.com/mattpocock/skills):
> `npx skills@latest add mattpocock/skills`

### Game Modes

| Mode | What You Play |
|---|---|
| **Ship Week** | 3-act, 10-stage story campaign with an evolving Ship Week Dossier, office scenes, and interactive engineering workshops. |
| **Free Run + Overtime** | 5-day branching roguelite route with Stage Incidents, Env Guardrails (and Risky Guardrails), Lena's Stretch Goals, Denis's shortcuts, and endless Overtime. |
| **Daily Grill** | Deterministic 2-stage challenge keyed by `YYYY-MM-DD` with rotating modifiers, streak tracking, and spoiler-free share cards. |
| **Dark Matt · The Rulemaker** | Secret 2-phase boss arena where you counter rule-breaking attacks using phase boundaries and clean habits. |
| **Skill Codex** | Interactive 25-card field guide covering 20 engineering skills and 5 phase boundary operations. |

## Screenshots

<table>
  <tr>
    <td><img src="docs/media/01-table-en.png" alt="Skill Grill main table in English"><br><sub>Ship Week main table (Context Stack, Repo Files, and action hand)</sub></td>
    <td><img src="docs/media/02-dossier-en.png" alt="Ship Week Project Brief dossier"><br><sub>2-tab Project Brief Dossier &amp; Week Map</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/03-codex-en.png" alt="25-card Skill Codex"><br><sub>25-card Skill Codex (20 skills + 5 phase boundaries)</sub></td>
    <td><img src="docs/media/04-table-zh.png" alt="Skill Grill in Simplified Chinese"><br><sub>Full live switching between EN, 简体中文, and RU</sub></td>
  </tr>
</table>

## Local Development

Requires **Node.js 22.x** (`>=22.0.0 <23.0.0`).

```bash
git clone https://github.com/legard/skill-grill.git
cd skill-grill
npm ci
npm run dev
```

Open `http://127.0.0.1:4173/`. Because the game uses zero-build native ES modules under `public/`, edits take effect immediately on reload.

### Verification & Testing

```bash
# Install Playwright Chromium once for browser E2E checks
npx playwright install chromium

npm run lint                # ESLint across public/, agents/, scripts/, test/
npm run preflight           # Node 22, JS/JSON syntax, SHA-256 asset manifest, EN/ZH/RU i18n parity
npm test                    # 400+ deterministic simulation, balance, audio, VFX & i18n unit tests
npm run test:smoke:desktop  # Fast Playwright smoke across EN, ZH, and RU (desktop + mobile CJK)
npm run test:e2e            # Full Playwright E2E regression suite
```

## Documentation

- [Architecture & Deterministic Kernel](docs/ARCHITECTURE.md)
- [Localization Guide (EN / ZH / RU)](docs/LOCALIZATION.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)
- [Security Policy](SECURITY.md)

## Credits & Disclaimer

- **Domain Inspiration:** Skill Grill is an independent, unofficial open-source educational game inspired by Matt Pocock's AI engineering workflow and [mattpocock/skills](https://github.com/mattpocock/skills). It is not affiliated with or endorsed by Matt Pocock. Game hours, token costs, and risk thresholds are game mechanics and do not predict real-world model behavior.
- **Fonts:** Bundled `Oswald`, `Onest`, and `JetBrains Mono` subsets are licensed under **SIL OFL-1.1** (`public/play/assets/style-bold-comic/OFL.txt`).
- **Audio:** All adaptive music and sound effects are synthesized procedurally in the browser via the Web Audio API.

## License

Released under the [MIT License](LICENSE).
