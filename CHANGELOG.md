# Changelog

All notable changes to **Skill Grill** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security & Release Engineering
- Gated GitHub Pages deployment (`.github/workflows/deploy.yml`) strictly on passing CI (`workflow_run`), scoped `pages: write` / `id-token: write` to the deploy job only, and pinned all GitHub Actions to full commit SHAs.
- Fixed `scripts/preflight.mjs` to verify all 122 `source.sha256` asset checksums, bidirectional disk-to-manifest parity, local HTML/CSS links, `data-i18n-html` strict tag whitelist (`<b>`, `<code>`, `<br>` without attributes), lightweight landing catalog byte budgets, and `BUILD_ID` ↔ `package.json` version sync (`1.0.0`).
- Added strict Content Security Policy (`script-src 'self'`) to `public/index.html` and `public/play/index.html`, escaped all `localStorage`-sourced DOM values, hardened `?challenge=` v2 duel payload bounds/BiDi validation, and added realpath/stream error handling in `scripts/dev-server.mjs`.
- Raised minimum Node.js engine requirement to `>=22.13.0 <23.0.0` and enforced `eslint --max-warnings=0` with strict zero-DOM core / browser runtime / Node tooling global boundaries (`0` warnings, down from `37`).

### Gameplay, Balance & Persistence (Ship Week, Open Run + Overtime, Daily Grill)
- **Persistence & Guest Isolation:** introduced `sessionScope` (`personal | archive | duel | seeded`) so guest `?challenge=` duels and `?seed=` runs cannot leak into personal records, unlocks, or Daily history; protected active saves against stale tabs, `QuotaExceededError`, and corrupted storage fields; fixed `buildDeadline()` (`no_subagent`/`compact`) and forecast cache keys.
- **Ship Week, Dark Matt & Codex:** fixed campaign replay so Friday release and demo persist across rotations, tightened Acts 2–3 pacing, compressed Stage 10 demo with express completion, added rematch variety to Dark Matt, expanded Skill Codex mastery tracking, and surfaced the Codex/Replay controls on the campaign end screen.
- **Open Run + Overtime:** locked 5-day rank and closed-day duel snapshots across Overtime, ensured `spare_4h` caprice feasibility, rebalanced cursed guardrails (`hotfix_gremlin`, `yolo_deploy`, `glass_cannon_tdd`), fixed `hack_skip_tests` debt tax & Denis hack rehabilitation, balanced all 4 personas, and added pre-OT6 build replacement and threat variety.
- **Daily Grill, Archive & Duels:** eliminated self-sabotaging L2 `/clear` hints across all 365 calendar dates, displayed score/threshold/`sChecks` breakdown on end screens, tuned S-rank thresholds for restrictive modifiers, opened the 7-day Daily Archive, preserved `liveWin` across midnight, and unified Wordle share cards with `?challenge=` links and Release Pass PNGs.

### Mobile UX, Accessibility & Performance
- Fixed `390×844` mobile layout overlaps (`.c-badges`, `#mobile-confirm-dock` focus occlusion, touch target heights, `#workshop` focus restore), lifted all failing WCAG 2.2 AA contrast pairs to `>= 4.5:1`, hardened keyboard/IME hotkeys (`e.code`, `isComposing`, `M` in modals), reduced `aria-live` chatter, prevented `AudioContext` startup when muted, fixed live locale-switch race conditions, and localized currency formatting (`formatRub`).
- Cut cold-start payload dramatically via lightweight `public/i18n/landing-{en,zh,ru}.json` (`< 1.5 KB`), parallel `/play/` locale preload (`i18n/preload.js`), `loading="lazy"` off-screen art, direct thematic CSS links, dynamic `import()` for heavy modals, `O(N)` hand forecasts, and cached pointer geometry.

### Architecture, Testing & Showcase
- Removed zero-BC legacy save migrations, `?duel=` / v1 duels, unused `style-pack/*.mjs` files, and both ESM import cycles in `scenarios.js`.
- Decomposed monoliths into modular zero-DOM core (`boss.js`, `hints.js`, `view-model.js`, `forecast.js`, `sound-themes.js`), modular UI (`ui-shared.js`, `storage.js`, `disclosures.js`, `fx-bridge.js`, `board-ui.js`, `modals-ui.js` with unified UI/`__GA__` step pipeline), and 6 thematic stylesheets (`layout.css`, `cards-board.css`, `modals.css`, `boss.css`, `workshops.css`, `roguelite.css`).
- Split unit tests into parallel `test/unit/*.test.mjs` suites, added dedicated `test/boss.e2e.mjs`, connected `npm run test:balance` and matrix E2E groups (`campaign`, `run`, `daily`, `boss`) to CI, and added `--check` gate to `scripts/capture-roguelite-screenshots.mjs`.
- Optimized `public/social-preview.png` (`<= 300 KB`), removed duplicate `docs/media/cover.png`, refreshed `docs/media/*` screenshots and `gameplay.gif` across all 3 modes, and synchronized all public documentation.

## [1.0.0] - 2026-12-24

### Added
- Standalone public release of **Skill Grill** as a zero-build HTML5 game deployed on GitHub Pages (`public/` landing page and `public/play/` game runtime).
- Full **Simplified Chinese (`zh-CN`)** localization alongside **English (`en`, primary)** and **Russian (`ru`)**, with live `EN / 中文 / RU` switching, browser locale auto-detection, CJK font stack, and Chinese measure-word units.
- 3-act **Ship Week** campaign (10 stages with stage dossier, office scenes, and interactive engineering workshops), 5-day branching roguelite mode with **Overtime**, **Daily Grill**, unlockable **Dark Matt · The Rulemaker** boss arena, and the 25-card **Skill Codex**.
- Deterministic game kernel (`public/play/ga-kernel.js`) shared with headless Node.js verification and reference policies (`agents/policy.mjs`).
- Automated verification pipeline: ESLint, standalone `preflight` (syntax, SHA-256 asset manifest, 3-locale i18n parity), unit tests, Playwright E2E suite, GitHub Actions CI, and automatic GitHub Pages deployment.
