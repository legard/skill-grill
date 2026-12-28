# Architecture

Skill Grill is a zero-build static HTML5 card strategy game written in native ES modules. Every gameplay rule runs deterministically in both the browser and headless Node.js (`>=22.13.0 <23.0.0`).

## Directory Layout

```text
skill-grill/
├── public/                           # Static web root (deployed directly to GitHub Pages)
│   ├── .nojekyll                     # Disables Jekyll processing on GitHub Pages
│   ├── index.html                    # Trilingual (EN / ZH / RU) title & mode-select page (strict CSP)
│   ├── landing.js                    # Title page locale controller (shares skill-grill-lang-v1)
│   ├── i18n/                         # Lightweight landing catalogs: landing-{en,zh,ru}.json (<5 KB each)
│   ├── favicon.svg                   # Vector favicon
│   ├── social-preview.png            # Optimized 1280x640 Open Graph & Twitter preview image
│   └── play/                         # Playable game runtime (/play/)
│       ├── index.html                # Semantic HTML shell, strict CSP, direct CSS links, #mode-strip, #run-build-summary & modal containers
│       ├── style-pack/               # Bold-comic design tokens, font-face declarations, base kit (tokens.css, kit.css)
│       ├── layout.css                # Shell layout, header, responsive breakpoints, mobile dock
│       ├── cards-board.css           # Hand cards, Context Stack flask, Repo Files shelf, forecasts
│       ├── modals.css                # Codex, Guide, Comics, Debrief, Modes, End & Release Pass modals
│       ├── boss.css                  # Dark Matt 2-phase boss arena styles
│       ├── workshops.css             # Interactive engineering workshops & project dossier styles
│       ├── roguelite.css             # Free Run map, Overtime, Daily Grill banner, Archive & Duels styles
│       ├── ga-kernel.js              # Deterministic seeded kernel (classic script, global GAKernel)
│       ├── domain-core.js            # Shared PRNG (mulberry32Step), rank/scoring core, pure domain utilities
│       ├── rules.js                  # Core turn engine, context zones, reviews, campaign/run/daily rules
│       ├── boss.js                   # Dark Matt 2-phase boss engine & rematch pattern logic
│       ├── hints.js                  # Progressive L1/L2 hint engine & forecast-verified advice
│       ├── view-model.js             # Pure localized ViewModel projection for all game modes
│       ├── forecast.js               # O(N) hand & action forecast engine with deterministic cache keys
│       ├── scenarios.js              # 10 Ship Week stage slots, cast emotions, comic strips, personas
│       ├── run.js                    # Free Run 5-day branching map, caprices, Overtime & OT6+ escalation
│       ├── daily.js                  # Deterministic Daily Grill generator, 11 modifiers, archive & share cards
│       ├── duels.js                  # Cross-language compact v3 tuple duel codec (?challenge=), strict validation & verdicts
│       ├── solver.js                 # Pure observation-only policy solver used by hints, balance & E2E
│       ├── codex.js                  # 25-card Skill Codex (20 skills + 5 context-boundary moves) & Plan for Tomorrow
│       ├── sound-themes.js           # Pure procedural music theme definitions (8 adaptive scenes)
│       ├── act-one.js                # Ship Week Act 1 progression & onboarding state helpers
│       ├── project.js                # Project dossier, materials, cast reactions & checkout samples
│       ├── sources.js                # External source inspection & repo report tracking
│       ├── receipts.js               # Friday release receipts & verification trail
│       ├── release.js                # Ship Week Friday release pipeline & AccessGuard arc
│       ├── demo.js                   # Interactive Stage 10 live demo checks & express completion
│       ├── build-graph.js            # Dependency graph & vertical slice build model
│       ├── workshops.js              # Pure workshop logic & choices
│       ├── thursday.js               # Act 3 architecture, auth & billing stages
│       ├── main.js                   # App coordinator, unified UI/__GA__ step pipeline, guarded lazy loaders & #end fallback
│       ├── ui-shared.js              # BUILD_ID, safe escaping, clipboard, font & persona metadata
│       ├── storage.js                # Session-scoped localStorage persistence (incl. BOSS_SAVE_KEY), stale-tab & quota guards
│       ├── disclosures.js            # Card info popover, Ask Matt / pinned-info locale restore, keyboard/focus & disclosure controls
│       ├── fx-bridge.js              # Motion/VFX/audio bridge, idle asset prefetch, __GA_VFX__, __GA_SOUND__, __GA_PERF__
│       ├── board-ui.js               # Unified Variant C table shell (#mode-strip, hand, stack, shelf, HUD) & cached-rect pointer tilt
│       ├── modals-ui.js              # Codex, Guide, Boss, Dossier, Comics, Pause, Diagnostics & lazy-module prefetch/fallback controller
│       ├── run-map-ui.js             # Seamless 2-column Free Run map (#run-build-summary rail), route hints & Overtime UI (narrow ctx)
│       ├── modes-modal-ui.js         # 4-card above-the-fold Modes Hub, contextual detail pane & 7-day Daily Archive (lazy-imported)
│       ├── end-modal-ui.js           # Unified 2x2 #end layout, duel verdicts, badge showcase & accurate Release Pass PNG (lazy-imported)
│       ├── workshop-ui.js            # Interactive workshop modal UI (lazy-imported)
│       ├── desk.js                   # Office desk scene renderer (lazy-imported)
│       ├── guide.js                  # Interactive field guide, mastery tracking & lesson reviews
│       ├── sound.js                  # Procedural Web Audio API synthesizer (lazy AudioContext when unmuted)
│       ├── motion-vfx.js             # Canvas particle & camera-feel VFX engine (sleeps when idle)
│       ├── portrait-motion.js        # Character portrait beat animation controller
│       ├── game-feel.js              # Tactile feedback, shake & transition helpers
│       ├── i18n/                     # Zero-DOM runtime (index.js, plural.js), preload.js & en/zh/ru catalogs
│       └── assets/                   # 115 WebP illustrations, 6 OFL-1.1 WOFF2 fonts, OFL.txt, manifest.json (122 SHA-256)
├── agents/                           # Reference headless policies (policy.mjs, informed.mjs)
├── scripts/                          # Dev server, preflight, cover generator, screenshot & visual audit tools
├── test/                             # Parallel unit tests (test/unit/*.test.mjs), Playwright E2E & balance scripts
└── docs/                             # Public documentation, audit record, and optimized README media
```

## Core Design Principles

### 1. Shared Deterministic Rules & Unified Step Pipeline
- All gameplay randomness lives inside state (`_rng`) managed by `public/play/ga-kernel.js` (`window.GAKernel`).
- Given the same seed (or `YYYY-MM-DD` date in Daily Grill) and sequence of actions, browser play and Node headless simulation produce identical states.
- Both UI interactions and direct `window.__GA__.step(...)` calls run through one unified step pipeline in `public/play/main.js`, keeping persistence, Codex progression, VFX triggers, and state invariants identical.

### 2. Strict Zero-DOM Core vs. Browser Runtime Split
- 24 core modules (`domain-core.js`, `rules.js`, `boss.js`, `hints.js`, `view-model.js`, `forecast.js`, `scenarios.js`, `run.js`, `daily.js`, `duels.js`, `solver.js`, `codex.js`, `sound-themes.js`, `act-one.js`, `project.js`, `sources.js`, `receipts.js`, `release.js`, `demo.js`, `build-graph.js`, `workshops.js`, `thursday.js`, `i18n/index.js`, `i18n/plural.js`) run with zero DOM dependencies and zero Node-only globals (`process`, `require`, `Buffer`).
- `eslint.config.mjs` enforces this split with `--max-warnings=0`: zero-DOM core forbids both DOM and Node globals; browser UI files allow browser globals only; classic `ga-kernel.js` stays `sourceType: 'script'`.
- There are zero circular ES module imports across `public/play/`.
- `agents/policy.mjs` plays Ship Week, Free Run, Daily Grill, and Dark Matt using only public observations (`observe(S)`) and legal actions.

### 3. Cold-Start & Runtime Performance
- The title page (`public/index.html` + `public/landing.js`) fetches only lightweight `public/i18n/landing-{lang}.json` (`1.4–2.1 KB`, `< 5 KB` budget; zero fetch on default `en`).
- `/play/` starts locale JSON preload in parallel via `<head>` `public/play/i18n/preload.js` (sharing an in-flight fetch registry with `i18n/index.js`), declares `<link rel="modulepreload">` for the critical ESM chain, loads 8 stylesheets directly (2 `style-pack/` + 6 thematic CSS files, zero `@import` waterfalls), keeps off-screen guide/codex art `loading="lazy"`, defers mode-aware idle asset/module prefetch until after `window.load`, and dynamically imports heavy modals (`workshop-ui.js`, `modes-modal-ui.js`, `end-modal-ui.js`, `desk.js`) on demand — backed by `currentRunToken` & `lazyInFlight` guards, retry toasts, and an inline `#end` fallback screen (`renderEndFallbackModal`).
- All desktop and mobile modes share the Variant C unified table shell (`#mode-strip` for non-clipping Daily/Overtime/event/JIT alerts, `#run-build-summary` in the `#bot-world` left rail on Free Run Map, and `#side-mode-bridge-modal` removed).
- Modal toggles use `syncModalVisibilityAndFocus()` without redundant `renderDeck` passes, `forecast.js` computes `O(N)` hand previews on a lightweight projection (stripping historical logs and disabling nested recommendation traces), and `board-ui.js` caches pointer geometry on `pointerenter` to avoid forced layouts during `pointermove` and scroll.

### 4. Client-Only Security & Scoped Persistence
- Both `public/index.html` and `public/play/index.html` enforce a strict Content Security Policy (`script-src 'self'`, `object-src 'none'`, `form-action 'none'`).
- `public/play/storage.js` isolates sessions by `sessionScope` (`personal`, `archive`, `duel`, `seeded`) so guest `?challenge=` v3 duels and seeded links cannot overwrite personal records, Daily history, or unlocks, persists active Dark Matt boss runs via `BOSS_SAVE_KEY` (`skill-grill-boss-v1`), clears one-shot boot URL params on mode switch, and guards active saves with multi-tab revision checks and `QuotaExceededError` handling.
- All 122 static asset files (115 `.webp` illustrations, 6 `.woff2` font subsets, and `OFL.txt`) are verified by real SHA-256 checksums and bidirectional disk-to-manifest parity in `npm run preflight`.

### 5. Test & Diagnostics Harness (`window.__GA__*`)
- `window.__GA__`: `reset`, `state`, `status`, `legalActions`, `step`, `snapshot`, `restore`
- `window.__GA_READY__`: `true` once boot, locale load, and initial render complete
- `window.__GA_PERF__`: `{ renderDeckCount, syncDomCount }` for cold-start and render-budget assertions
- `window.__GA_VFX__` & `window.__GA_SOUND__`: deterministic inspection of active Canvas VFX/rAF sleep state and procedural Web Audio state
- Pause → **Copy diagnostics** (`#copy-diagnostics`) emits JSON containing `BUILD_ID` (synchronized with `package.json` `"version"`), active mode, stage, seed, locale, and viewport dimensions.
