# Changelog

All notable changes to **Skill Grill** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-28

### Unified Table, Modes Hub, Visual Showcase & Mobile UX
- **Unified Variant C Table & 2-Column Free Run Map:** unified all 4 modes onto the Variant C shell with a dedicated non-clipping `#mode-strip`, removed `#side-mode-bridge-modal`, moved `#run-build-summary` into the left `#bot-world` rail (eliminating the duplicate `.story-row` / double Matt), and enabled **Ask Matt** route-tradeoff hints directly on the Free Run map.
- **4-Card Modes Hub & Returning-Player Landing:** upgraded `#modes-modal` to an above-the-fold 4-card row (including the locked Dark Matt `X/10` milestone beacon) with a shared contextual detail pane and 1-line collection bar; added a returning-player progress strip to the landing page, visible team stickers & numeric progress on the Trophy Board, `PROMOTED_TO_PROD` certificate reopen, Golden Bot styling, and My Desk new-item badges.
- **Desktop (`1024×768` / `1280×800`) & Mobile (`360×740` / `390×844`) Hardening:** resolved the `781–1150px` desktop height/overflow collapse so Daily hands and Free Run forks stay clickable, restored `#comics-close` and `#levels-close` handlers, fixed Dark Matt victory footer wrapping, fixed all night-shift WCAG 2.2 AA contrast failures (`--comic-night-fg`, `#modes-modal` Daily box, cursed `/retro`, `#project-journal`), and polished Pre-OT6 Pit-Stop, Lena 5/5 replacement slots, sticky mobile `#modes-modal` header, 1-tap mobile workshops, `>=44px` touch targets, `2×2` `#overtime-modal`, and non-clipping `#dilemma-banner` / `#mission-caprice-pill`.
- **Refreshed Showcase Media & Docs Sync:** recaptured `docs/media/gameplay.gif` (Variant C table, 4-card Modes Hub, 2-column Free Run map, live Daily Grill, EN/ZH switch), fixed `docs/media/04-codex-en.png` with realistic unlocked Codex progress, recaptured `docs/media/03-daily-en.png` with a clean live Daily Grill, unified **Free Run** across all docs, and synchronized `package.json` `"version"` and `BUILD_ID` to `1.1.0`.

### Gameplay, Balance & Duels v3
- **Duels v3 Compact Tuple Codec & Sharing:** replaced v2 JSON `?challenge=` payloads with compact v3 tuples (~50%+ shorter, zero-BC), added atomic best-attempt Daily snapshots that survive reload without defeat overwrites, fixed `$`-pattern replacement and surrogate-pair emoji clipping in nicknames, enforced strict v3 date/outcome bounds, moved `#end-viral-bar` above `#tally`, and locked stopped-Overtime Release Pass PNGs to `lastClosedSnapshot`.
- **Ship Week Hardening:** resolved the Stage 10 `0h` deadlock (`defer ↔ revise`), aligned Stage 7–8 rules and forecasts with target-aware context math, built rotated campaign Dossiers dynamically from active scenarios, removed dead `rotateFinale` and cosmetic Stage 5 slider, tightened Stage 10 budget to `15h`, and fixed Tomorrow's Plan defeat attribution.
- **Free Run + Overtime & Balance Simulators:** migrated balance simulators to the real kernel (eliminating `S.turn = NaN`), separated strict OT6 zero-hour conversion (`freeActionsCap === 0`) from OT3–OT5, added `blitz_grill` to `OT6_SHIFT_GUARDRAIL_IDS`, fixed `smart_compact` and review-risk forecast alignment, rebalanced `deep_modules`, `yolo_deploy`, and transparent persona cards, and guaranteed `spare_4h` feasibility.
- **Daily Grill & Dark Matt:** tuned `solver.js` `riskBuf` so `Ask Matt` L2 takes `/improve-codebase-architecture` cleanly on 6h debt stages and `denis_mud`, fixed hopeless `1h` deadline L2 advice, fixed non-lethal & lethal `feint_surge` feedback/keys (`boss_stamp_wrong_feint`), and tuned EX Break vs SUPER balance + Dark Matt WebP move icons & VFX.

### Persistence, Lazy Modules, Performance & i18n
- **Save Integrity & Lazy Resilience:** closed all 5 unconfirmed personal save overwrite paths, resolved the `#stale-session-reload-btn` deadlock, preserved `archive` scope across `#restart`, cleared `?codex=1` on mode switch, tightened `sessionScope` isolation and `storage.js` / `landing.js` validation, restored all `#end` sections after offline fallback recovery, bound lazy module completions to `currentRunToken`, and added live locale switching parity in native `<dialog>` workshops & Wayfinder maps.
- **Cold-Start & Runtime Performance:** added `<link rel="modulepreload">` for the critical ESM graph, merged `theme.css` into `kit.css`, deduplicated `i18n/preload.js` fetches, deferred mode-aware idle prefetch until `window.load`, separated modal visibility updates from `renderDeck` (`0` redundant deck renders), removed scroll-time layout thrashing, and sped up Overtime `forecast.js` previews via lightweight state projections.
- **Trilingual Accuracy & Preflight Guards:** replaced internal slash IDs with real `mattpocock/skills` commands (`/to-questionnaire`, `/grill-with-docs`, `/diagnosing-bugs`), added `cardInfoDetailsAria`, fixed cold-start `#guide` rules & dynamic Daily S/A thresholds, switched cursed `/retro` cards to explicit `benefit`/`tradeoff` fields, fixed EN/ZH/RU pluralization via `formatUnit()`, cleaned up dead CSS/DOM/JS & `readCssFontVar`, added `301 /play` redirect in `dev-server.mjs`, and added 5 new `preflight.mjs` guards.

### CI, Verification & Release Engineering
- Sharded `e2e-full` campaign Playwright suites into `campaign-1`, `campaign-2`, `campaign-3` (with `validateSuiteRegistry()` completeness checks and inner step timeouts), wired `seams-fix-issue17` and `mobile-campaign-zh` into smoke/campaign suites, added `.nvmrc` (`22`) and `npm audit --audit-level=high`, and guarded `deploy.yml` against `refs/heads/main` HEAD.
- Added blocking `npm run test:visual` (`visual-audit` CI job) verifying all 36 EN/ZH/RU desktop+mobile frames for frame completeness, exact `docLang === lang` parity, above-the-fold key control visibility, `0` errors, `0 px` overflow, and `0` critical container clipping.
- Replaced fragile PR #26 source-regex unit tests (`#18`–`#24`) with genuine Playwright DOM & `360×740` mobile behavior assertions (`test/issue39-pr26-dom-behavior.e2e.mjs`).

### Security & Release Engineering (PR #11 / Audit-1 & Audit-2)
- Gated GitHub Pages deployment (`.github/workflows/deploy.yml`) strictly on passing CI (`workflow_run`), scoped `pages: write` / `id-token: write` to the deploy job only, and pinned all GitHub Actions to full commit SHAs.
- Fixed `scripts/preflight.mjs` to verify all 122 `source.sha256` asset checksums, bidirectional disk-to-manifest parity, local HTML/CSS links, `data-i18n-html` strict tag whitelist (`<b>`, `<code>`, `<br>` without attributes), lightweight landing catalog byte budgets, and `BUILD_ID` ↔ `package.json` version sync.
- Added strict Content Security Policy (`script-src 'self'`) to `public/index.html` and `public/play/index.html`, escaped all `localStorage`-sourced DOM values, hardened `?challenge=` duel payload bounds/BiDi validation, and added realpath/stream error handling in `scripts/dev-server.mjs`.
- Raised minimum Node.js engine requirement to `>=22.13.0 <23.0.0` and enforced `eslint --max-warnings=0` with strict zero-DOM core / browser runtime / Node tooling global boundaries (`0` warnings, down from `37`).
- Removed zero-BC legacy save migrations, `?duel=` / v1–v2 duels, unused `style-pack/*.mjs` files, and both ESM import cycles in `scenarios.js`; decomposed monoliths into modular zero-DOM core, modular UI, and 6 thematic stylesheets.

## [1.0.0] - 2026-12-24

### Added
- Standalone public release of **Skill Grill** as a zero-build HTML5 game deployed on GitHub Pages (`public/` landing page and `public/play/` game runtime).
- Full **Simplified Chinese (`zh-CN`)** localization alongside **English (`en`, primary)** and **Russian (`ru`)**, with live `EN / 中文 / RU` switching, browser locale auto-detection, CJK font stack, and Chinese measure-word units.
- 3-act **Ship Week** campaign (10 stages with stage dossier, office scenes, and interactive engineering workshops), 5-day branching roguelite mode with **Overtime**, **Daily Grill**, unlockable **Dark Matt · The Rulemaker** boss arena, and the 25-card **Skill Codex**.
- Deterministic game kernel (`public/play/ga-kernel.js`) shared with headless Node.js verification and reference policies (`agents/policy.mjs`).
- Automated verification pipeline: ESLint, standalone `preflight` (syntax, SHA-256 asset manifest, 3-locale i18n parity), unit tests, Playwright E2E suite, GitHub Actions CI, and automatic GitHub Pages deployment.
