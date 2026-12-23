# Architecture

Skill Grill is a zero-build static HTML5 card strategy game written in native ES modules. Every gameplay rule runs deterministically in both the browser and headless Node.js.

## Directory Layout

```text
skill-grill/
├── public/                 # Static web root (deployed directly to GitHub Pages)
│   ├── index.html          # Dedicated trilingual (EN / ZH / RU) title & mode-select page
│   ├── landing.js          # Title page locale controller (shares skill-grill-lang-v1)
│   └── play/               # Playable game runtime (/play/)
│       ├── index.html      # Semantic HTML shell & modal containers
│       ├── scene.css       # Layout, responsive breakpoints, and game UI styles
│       ├── style-pack/     # Bold-comic design tokens, font-face declarations, base kit
│       ├── ga-kernel.js    # Deterministic seeded kernel (PRNG, snapshot/restore, legalActions)
│       ├── rules.js        # Core game rules, context zones, reviews, campaign & roguelite state
│       ├── scenarios.js    # 10 Ship Week stages, Free Run nodes, Daily Grill modifiers
│       ├── solver.js       # Pure observation-only policy solver used by hints and tests
│       ├── main.js         # DOM renderer, interaction handlers, localStorage saves, modals
│       ├── sound.js        # Procedural Web Audio API music (8 adaptive scenes) and SFX
│       ├── motion-vfx.js   # Canvas particle & camera-feel VFX engine
│       ├── codex.js        # 25-card Skill Codex (20 skills + 5 phase boundaries)
│       ├── workshops.js / workshop-ui.js / act-one.js / thursday.js / project.js / desk.js / guide.js / release.js
│       ├── i18n/           # Zero-DOM i18n runtime (index.js, plural.js) + en/zh/ru catalogs
│       └── assets/         # 106 WebP illustrations, 6 OFL-1.1 WOFF2 fonts, manifest.json (SHA-256)
├── agents/                 # Reference headless policies (policy.mjs, informed.mjs)
├── scripts/                # Dev server, preflight verification, screenshot capture
├── test/                   # 400+ deterministic unit tests, Playwright E2E suite, balance scripts
└── docs/                   # Public documentation and README media
```

## Core Design Principles

### 1. Shared Deterministic Rules
- All randomness lives inside state (`_rng`) managed by `public/ga-kernel.js` (`window.GAKernel`).
- Given the same seed (or YYYY-MM-DD date in Daily Grill) and sequence of actions, browser play and Node headless simulation produce byte-identical states.
- `window.__GA__` exposes `reset`, `state`, `status`, `legalActions`, `step`, `snapshot`, and `restore` for automated testing and policy evaluation.

### 2. Zero-DOM Simulation Layer
- `rules.js`, `scenarios.js`, `solver.js`, `codex.js`, and `i18n/index.js` + `i18n/plural.js` run with zero DOM dependencies in Node 22.
- `agents/policy.mjs` plays Ship Week, Free Run, Daily Grill, and Dark Matt using only public observations (`observe(S)`) and legal actions.

### 3. Procedural Audio & Verified Static Assets
- All adaptive music tracks and sound effects are synthesized in real time via Web Audio API in `public/sound.js` (zero audio files to fetch).
- All 106 `.webp` art assets and 6 `.woff2` font subsets are indexed in `public/assets/manifest.json` with SHA-256 checksums verified by `npm run preflight`.

### 4. Client-Only Persistence
- Progress, unlocked Codex cards, trophies, audio preferences, and explicit language choices are saved locally in `localStorage`.
- No backend server, user accounts, or external analytics are used.
