<div align="center">

**English** | [简体中文](README.zh-CN.md) | [Русский](README.ru.md)

# Skill Grill

**Practice [`mattpocock/skills`](https://github.com/mattpocock/skills). Five days to ship.**

An independent, unofficial browser card strategy game for practicing Matt Pocock's AI engineering workflow. Ship two-click checkout by Friday while keeping your AI agent out of the **Dumb Zone**.

[![Play Now](https://img.shields.io/badge/Play_Now-GitHub_Pages-842950?style=for-the-badge)](https://legard.github.io/skill-grill/)
[![Skills](https://img.shields.io/badge/Practice-mattpocock%2Fskills-2b1c3d?style=for-the-badge)](https://github.com/mattpocock/skills)

[![CI](https://github.com/legard/skill-grill/actions/workflows/ci.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/legard/skill-grill/actions/workflows/deploy.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ffe174.svg)](LICENSE)

<img src="public/social-preview.png" alt="Skill Grill — Practice mattpocock/skills" width="820">

</div>

---

Runs in your browser with no install, no account, and no backend. Progress saves locally, language auto-detects from your browser, and the header switcher toggles **`EN / 中文 / RU`** live mid-run.

**[Open Skill Grill →](https://legard.github.io/skill-grill/)**

<p align="center">
  <img src="docs/media/gameplay.gif" alt="Skill Grill gameplay across Ship Week, 4-card Modes Hub, Free Run, Daily Grill, and live EN/ZH switching" width="820">
</p>

## How It Plays

You are the tech lead shipping two-click subscription checkout by Friday with **Bot**, your AI coding agent.

A shopper enters a second coupon. Does it replace the first one or stack with it? If Bot's **Context Stack** crosses **145k tokens** into the **Dumb Zone**, Bot forgets earlier decisions and triggers a **Tactical Tornado** — a runaway rewrite that breaks the build right before release.

Every move spends **Engineering hours** and fills Bot's session context. Write settled decisions to **Repo Files**, split implementation into **vertical slices**, clear or compact context between **Day Shift** (planning) and **Night Shift** (building), and decide when a quick prototype prevents hours of rework.

## Skills You Practice (`mattpocock/skills`)

The **25-card Skill Codex** covers **20 agent skills** from [`mattpocock/skills`](https://github.com/mattpocock/skills) and **5 context-boundary moves**:

| Category | Cards in Skill Grill |
|---|---|
| **Planning & Shaping (8)** | `/setup-matt-pocock-skills`, `/grill-with-docs`, `/grill-me`, `/prototype`, `/to-spec`, `/to-tickets`, `/wayfinder`, `/to-questionnaire` |
| **Building & Shipping (6)** | `/implement`, `/implement-spec`, `/tdd`, `/code-review`, `/pr`, `/retro` |
| **Diagnosis & Deep Work (6)** | `/triage`, `/diagnosing-bugs`, `/improve-codebase-architecture`, `/research`, `/wizard`, `/wait-what` |
| **Context Boundaries (5)** | `Continue`, `/clear`, `/handoff`, `Subagent`, `/compact` |

> Want to run these skills in your own codebase? Install them directly from [`mattpocock/skills`](https://github.com/mattpocock/skills):
>
> ```bash
> npx skills@latest add mattpocock/skills
> ```

## Game Modes

| Mode | What You Play | Direct Link |
|---|---|---|
| **Ship Week** | 3-act, 10-stage campaign with a stage dossier, office scenes, interactive engineering workshops, and a Friday live demo. | [Play Ship Week →](https://legard.github.io/skill-grill/play/?mode=campaign) |
| **Free Run + Overtime** | 5-day branching roguelite with 4 personas, random incidents, 19 permanent `/retro` guardrails (including cursed trade-offs), PM scope creep, coworker shortcuts, and endless Overtime. | [Play Free Run →](https://legard.github.io/skill-grill/play/?mode=run) |
| **Daily Grill + Duels** | Deterministic 2-stage daily challenge keyed by `YYYY-MM-DD`, with 11 rotating modifiers, an open 7-day archive, cross-language `?challenge=` duels, and spoiler-free share cards. | [Play Daily Grill →](https://legard.github.io/skill-grill/play/?mode=daily) |
| **Skill Codex** | Interactive field guide for all 20 skills and 5 context-boundary moves, with mastery tracking and copyable real-world prompts. | [Open Codex →](https://legard.github.io/skill-grill/play/?codex=1) |
| **Dark Matt · The Rulemaker** | Unlockable 2-phase boss arena where you counter rule-breaking attacks with clean phase boundaries. | Unlocked in-game |

## Screenshots

<table>
  <tr>
    <td><img src="docs/media/01-table-en.png" alt="Ship Week main table in English"><br><sub>Ship Week: Context Stack, Repo Files, and action hand</sub></td>
    <td><img src="docs/media/02-run-map-en.png" alt="Free Run 5-day branching roguelite map"><br><sub>Free Run: 5-day branching route map with risk/reward forecasts</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/03-daily-en.png" alt="Daily Grill table with rotating modifier banner"><br><sub>Daily Grill: deterministic daily modifier, Risk Zone management &amp; duels</sub></td>
    <td><img src="docs/media/04-codex-en.png" alt="25-card Skill Codex"><br><sub>Skill Codex: all 20 engineering skills and 5 context-boundary moves</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/05-table-zh.png" alt="Skill Grill in Simplified Chinese"><br><sub>Full live switching to 简体中文 (ZH)</sub></td>
    <td><img src="docs/media/06-table-ru.png" alt="Skill Grill in Russian"><br><sub>Full live switching to Русский (RU)</sub></td>
  </tr>
</table>

## Local Development

Requires **Node.js 22.x** (`>=22.13.0 <23.0.0`).

```bash
git clone https://github.com/legard/skill-grill.git
cd skill-grill
npm ci
npm run dev
```

Open `http://127.0.0.1:4173/`. The game runs on zero-build native ES modules under `public/`, so edits take effect on page reload.

### Verification

```bash
# Install Playwright Chromium once for browser E2E checks
npx playwright install chromium

npm run check          # Run lint (--max-warnings=0), preflight, unit tests, and E2E smoke
```

Or run checks individually:

```bash
npm run lint           # Strict ESLint (--max-warnings=0, zero-DOM/browser/Node split)
npm run preflight      # Node >=22.13, syntax, 122/122 SHA-256 assets, local links, EN/ZH/RU i18n, slash & HTML guards
npm test               # Parallel deterministic unit, simulation, security, perf & i18n test suites
npm run test:balance   # Ship Week & Release policy balance gates
npm run test:smoke     # Playwright smoke across EN, ZH, and RU (desktop + mobile CJK)
npm run test:e2e       # Full Playwright E2E regression suite (sharded Campaign, Free Run, Daily, Dark Matt)
npm run test:visual    # Blocking 36-frame EN/ZH/RU visual, control-visibility & zero-clipping gate
```

## Documentation

- [Architecture & Deterministic Kernel](docs/ARCHITECTURE.md)
- [Localization Guide (EN / ZH / RU)](docs/LOCALIZATION.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)
- [Security Policy](SECURITY.md)

## Credits & Disclaimer

- **Inspiration:** Skill Grill is an independent, unofficial open-source educational game inspired by Matt Pocock's AI engineering workflow and [mattpocock/skills](https://github.com/mattpocock/skills). It is not affiliated with or endorsed by Matt Pocock. In-game hours, token costs, and risk thresholds are game mechanics, not benchmarks of real-world models.
- **Fonts:** Bundled `Oswald`, `Onest`, and `JetBrains Mono` subsets are licensed under **SIL OFL-1.1** (`public/play/assets/style-bold-comic/OFL.txt`).
- **Audio:** Adaptive music and sound effects are synthesized in the browser via the Web Audio API.

## License

Released under the [MIT License](LICENSE).
