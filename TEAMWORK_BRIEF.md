# Skill Grill — Teamwork Brief (`mode=run`, `mode=daily` & Shared Architecture)

## Mission

Elevate **Skill Grill** across **Run Mode** (`mode=run`, including Overtime, Personas, Denis Hacks, Lena Caprices, Retro Upgrades/Synergies, and Run Map), **Daily Grill** (`mode=daily`, including Modifiers, 7-Day Archive, Share Card, and Cross-Language Duels), and **shared subsystems with Ship Week** (`mode=campaign`).

Deliver both cleaner modular architecture (matching Ship Week's 11-module structure) and tangible player-facing improvements in UX, game feel, audio/VFX, content variety, Bold Comic artwork, CJK/mobile polish, and automated E2E coverage.

## Scope Freedom & Non-Negotiable Invariants

### Freedom
- **No backwards-compatibility constraint:** No live players yet. Calendar rotations (`DAILY_MODIFIERS`), save schemas, duel token formats, and legacy migration shims may be redesigned cleanly where it improves architecture or gameplay.
- **New content & Bold Comic artwork encouraged:** Add gameplay variety (Retro upgrades/cursed modules, Lena caprices, Denis hacks, mid-stage events, Overtime escalations, Daily modifiers, and optional node types/trophies) and generate cohesive `.webp` art wherever it elevates visual clarity or replayability.
- **No artificial time cap:** Complete all 5 milestones with full adversarial verification and high-capability models across roles.

### Hard Invariants
1. **Zero-build native ES modules:** Edit `public/` directly. Keep `public/play/ga-kernel.js` as a classic script (`sourceType: 'script'`, global `GAKernel`). No bundlers or new runtime dependencies.
2. **Zero-DOM deterministic simulation:** Keep `rules.js`, `scenarios.js`, `solver.js`, `codex.js`, `i18n/index.js`, `i18n/plural.js`, and all newly extracted domain modules (`run.js`, `daily.js`, `duels.js`, etc.) 100% DOM-independent in Node 22. Route all gameplay randomness through `GAKernel` (`state._rng`).
3. **Preflight & manifest integrity:**
   - Every added or renamed runtime file under `public/play/` MUST be registered in `REQUIRED_RUNTIME_FILES` in `scripts/preflight.mjs`.
   - Every new or updated file under `public/play/assets/` MUST be converted to `.webp` (via `cwebp` / Pillow, already installed locally) and indexed with SHA-256 in `public/play/assets/manifest.json` following the existing `generated` schema (`provider: "antigravity-image-generator"`, `license: "own"`, `derivedFrom: "characters/matt-calm.webp"`).
   - Visual art style contract: **Bold Comic** — thick ink-indigo `#241f3a` outlines, Ben-Day halftone, flat cel-shading, no border frame, **strictly zero text, zero letters, zero numbers, zero speech bubbles**.
4. **Trilingual i18n parity (`en` / `zh` / `ru`):**
   - Keep `public/play/i18n/{en,zh,ru}.json` in 100% key, shape, and `{placeholder}` parity (`en.json` primary).
   - Enforce `test/fixtures/glossary.json` (`Skill Grill` in `en`/`zh`, `Скилл-Гриль` in `ru`; preserve slash commands, HTML tags, filenames verbatim; preserve `收益，但代价` phrasing for risky guardrails in `zh`).
5. **Balance guardrails (no reward hacking):**
   - Never weaken existing unit or balance assertions in `test/rules.test.mjs` to force green tests.
   - Maintain simulation corridors:
     - `mode=run`: `optimal >= 95%`, `realistic 50–70%`, persona spread `<= 15pp`, Overtime median `3–7` days (`max <= 15d`).
     - `mode=daily`: `optimal 100%` across all 365 days, S-rate `>= 70%` overall and `>= 60%` per modifier, `cautious < optimal`, `risky` with Denis Hack `0% S`.
   - Cover every new upgrade, caprice, hack, event, or Daily modifier with isolated multi-seed simulation tests (30–50 seeds) and update `public/play/solver.js` and `agents/policy.mjs` wherever strategy needs to adapt.
6. **Git discipline:** Stay on branch `feat/roguelite-architecture-polish` in this worktree. Never touch `main` and never push to remotes. Produce clean, atomic commit(s) per milestone.

---

## Five Sequenced Milestones

### Milestone 1 — Safety Net (Modular E2E, Visual Harness, Preflight)
Close the coverage blind spot before refactoring or adding features:
- **Modular E2E suites for `run` and `daily`:** Extract/revive and modernize `run` and `daily` coverage from the 102 excluded suites in `test/browser.e2e.mjs` into dedicated `test/run.e2e.mjs` and `test/daily.e2e.mjs` (matching `test/release.e2e.mjs` / `test/thursday.e2e.mjs`).
  - Cover Run Map, real end-to-end Overtime entry (without state-injection shortcuts), Personas, Denis Hack, 5th Lena slot, Daily 8+ modifiers, 7-day Archive, Cross-lang Duels, Mobile Hybrid M2 (`390×844`), and CJK (`zh`) layout checks.
  - Remove dead legacy assertions (e.g. deleted Telegram button check at `test/browser.e2e.mjs:1865`).
- **CI & script wiring:**
  - Add a fast (~10 s) `run` + `daily` smoke path into `npm run check` (`test:smoke:desktop`) so local checks stay around ~2–2.5 min.
  - Wire `test/run.e2e.mjs` and `test/daily.e2e.mjs` (full EN/ZH/RU + mobile matrix) into `npm run test:e2e` and `.github/workflows/ci.yml` (`e2e-full`).
- **Preflight hardening (`scripts/preflight.mjs`):**
  - Add missing style-pack files (`style-pack/{engines,recipes,tokens}.mjs`, `style-pack/pack.json`) to `REQUIRED_RUNTIME_FILES`.
  - Wire `localizationDiagnostics` / `test/fixtures/glossary.json` into preflight and validate landing strings (`public/landing.js`).
- **Visual baseline harness:** Verify `scripts/capture-roguelite-screenshots.mjs` (baseline already captured in `.tmp/visual-audit/baseline/`) and extend it if additional screens are needed (e.g. Release Pass PNG export, Wayfinder hand cards).

### Milestone 2 — Architecture Modularization & Unified Forecast Layer
Eliminate the structural gap between modular Ship Week (11 modules) and monolithic `run`/`daily` (0 modules):
- **Domain extraction (zero-DOM):** Extract from `public/play/rules.js` (13.5k lines) and `public/play/scenarios.js` (3.5k lines) clean ES modules (register all in `scripts/preflight.mjs`):
  - `public/play/run.js` — Run Map forks, node builders, Overtime escalation/state transitions, mid-stage events, Denis hacks & Lena caprices helpers.
  - `public/play/daily.js` — Daily modifiers, date/seed utilities, 7-day Archive, stats, share strip.
  - `public/play/duels.js` — Cross-language duel payload encoding, parsing, banner & verdict logic (`DUEL_*`, ~547 lines in `rules.js:8005–8552`).
  - Shared helpers: unified base-state factory (replacing 3 duplicated ~120-line blocks in `campaignBase`, `startRunState`, `startDailyState`), single PRNG/FNV-1a utility (removing 3 copies of Mulberry32 and 2 of FNV-1a), single `getModePolicy` source of truth shared across `rules.js`, `solver.js`, and `codex.js`.
- **UI extraction from `public/play/main.js` (14.8k lines):**
  - Extract `public/play/run-map-ui.js`, `public/play/modes-modal-ui.js`, and `public/play/end-modal-ui.js` (unifying the 4 duplicated branches of `renderEndModal`).
  - Move hardcoded `pickLocaleCopy(...)` strings (`main.js:3000–3065, 14718–14764`) and `public/landing.js` `COPY` into `public/play/i18n/{en,zh,ru}.json` (or unify landing with the validated i18n catalog).
- **Unified declarative/cached action forecast (`codex.js:782–1097`, `main.js:5303–5525`):**
  - Replace repeated `structuredClone(S)` + `apply(clone)` on every render and hover in `roguelite_v1` with a declarative (or `(stepSeq, locale, actId)`-cached, non-mutating) forecast layer.
  - Eliminate RNG roll spoiling and badge/tooltip mismatch (`main.js:11343` vs `5505`), and automatically enable live `book-forecast` inside Skill Codex for `run` and `daily` (`main.js:7977`).

### Milestone 3 — Confirmed Logic, Canvas PNG, Navigation & Cross-Tab Bugfixes
Fix every verified functional bug in `run`, `daily`, and shared systems:
- **Deadline & caprice logic (`rules.js`):**
  - Fix false-fatal deadline in `buildDeadline()` (`rules.js:4555–4587`) when `monorepo_steroids` makes `/implement-spec` cost `0h` or when `denis_hack` can rescue the turn, preventing `requestHint()` from blocking Ask Matt.
  - Broaden `spare_4h` caprice exclusion (`rules.js:2240–2260`) to short `run` days (Persona Matt `hoursDelta: -1`) and Overtime days (`hLimit <= 6`).
- **Release Pass PNG export (`main.js:1388–1460`, `rules.js:7859`):**
  - Replace nonexistent `"IBM Plex Mono"` with `"JetBrains Mono"` + shared CJK fallback stack from `style-pack/tokens.css`, awaiting `document.fonts.ready` before drawing.
  - Replace whitespace-only `wrapCanvasText()` splitting with `Intl.Segmenter`-aware wrapping so `zh` lines wrap cleanly without premature `…` truncation.
  - Fix silent `.slice(0, 3)` truncation of synergies in `buildReleasePassData()` by displaying all 4–5 slots or an explicit `+N` overflow badge.
- **Navigation & cross-tab sync (`main.js`, `sound.js`):**
  - Fix hotkey `L` (`main.js:14472–14476`) in side modes (`run`/`daily`/`boss`) to open `#modes-modal` (matching `#stage-badge` click) instead of campaign `#levels-modal`.
  - Complete `storage` event handling (`main.js:1800–1803`) so `DAILY_HISTORY_KEY`, `RUN_RECORD_KEY`, and audio preference keys (`AUDIO_STORAGE_KEY`, `AUDIO_MIX_STORAGE_KEY`) re-render open `#modes-modal` / `#run-map-panel` / `#end` and sync audio settings across tabs.

### Milestone 4 — Content Expansion, Bold Comic Art & UX/VFX/Audio Polish
Make `run`, `daily`, and shared systems feel as alive, readable, and replayable as Ship Week:
- **Content & balance expansion (all EN/ZH/RU, tested with balance simulations & updated solver):**
  - Add **3–5 new `/retro` upgrades** (including risky `cursed` trade-off guardrails with distinct strategic hooks).
  - Add **2–3 new Lena Caprices**, **2 new Denis Hacks**, **2–3 new mid-stage events / Overtime escalations**, and **2–4 new `DAILY_MODIFIERS`** (with updated rotation ensuring every rolling 7-day Archive displays 7 distinct modifiers).
  - Generate cohesive **Bold Comic `.webp` art** via `image-generator` where it adds visual distinction (e.g., new Run Map node/Overtime banners, Daily modifier badges/art, new event/trophy visuals), convert with `cwebp`, and register SHA-256 entries in `public/play/assets/manifest.json`.
- **Game feel, VFX & audio parity:**
  - Add dedicated VFX stamps and SFX cues in `motion-vfx.js` and `sound.js` for Lena caprice completion, mid-stage events (`oauth_wall`, `jargon_burst`, `debt_spike`, plus new events), and Denis bomb detonation.
  - Fix victory celebrations (`playVictory`, `celebrate`, `vfxEngine.spawnBurst` in `main.js:5077, 7074–7076, 7268`) for clean 5-day `run` victory, `daily` victory, and locked Overtime victory (`overtimeStopped: true`).
  - Animate Matt's portrait in `portrait-motion.js` (`469–491`, matching `bot`/`lena`/`denis`/`dark`) across all modes.
  - Fix `syncAudioMood()` (`main.js:5139–5143`) so opening native `<dialog>` elements (`#project-journal`, `#week-desk`, `#workshop`) engages the `reading` low-pass filter.
  - Share the CJK font stack from `tokens.css` with Canvas comic stamps (`motion-vfx.js:567`).
- **UX clarity, hints & accessibility:**
  - Convert `wayfinder_epic` in `roguelite_v1` (`rules.js:140`) to **direct branch cards in hand** (removing blocking `#wayfinder-choice-modal`), verified at `390×844` mobile with `denis_hack` present so the hand never overflows.
  - Wire existing `formatDate` from `public/play/i18n/plural.js:126–157` across Daily Grill, 7-day Archive, and Release Pass instead of raw `YYYY-MM-DD` / `MM-DD`.
  - Add an explicit **"Archive Day"** HUD badge and note when playing past days from the 7-day Archive (clarifying live streak and autosave semantics).
  - Add missing `hint_l1_*` / `hint_*` i18n keys for `denis_hack`, `enter_overtime`, `retro_skip`, and any new actions.
  - Add keyboard focus preview (`showStackHoverPreview` + `showCustomInfo`) and hotkey support to `.denis-hack-btn` (`main.js:11826–11842`), and improve font size/contrast/readability of 7-day Archive cards (`.archive-day-btn`, currently `9–10px` in `scene.css:8631–8660`) across `en`/`zh`/`ru` and `<= 780px`.

### Milestone 5 — CSS Consolidation, Codex/Mastery Parity & Final Audit
- **CSS hygiene (`public/play/scene.css`):** Consolidate the 20 fragmented `@media (max-width: 780px)` blocks and cleanly organize `run-map`, `modes-modal`, and `daily` rules (optionally splitting dedicated stylesheets linked from `index.html` and registered in `preflight.mjs`).
- **Codex & Mastery parity (`main.js:670, 7920`, `guide.js:82`):** Enable `lessonReview` (mistake review in Skill Codex) and skill mastery progression for `run` and `daily` rather than restricting them exclusively to `isMainCampaignState(S)` stages `1..10`.
- **Final end-to-end verification & release report:**
  - Run full `npm run check`, full `npm run test:e2e`, `node test/campaign-balance.mjs`, `node test/release-balance.mjs`, and fresh screenshot capture into `.tmp/visual-audit/final`.
  - Write `SUMMARY.md` in repo root summarizing architecture changes, new content & art, balance simulation metrics, CI/E2E coverage gains, and key visual before/after improvements (baseline vs final).

---

## Mandatory Two-Stage Milestone Gate

Every milestone MUST pass both gates before moving to the next milestone:

### Gate 1 — Deterministic Verification (Code & Telemetry)
1. `npm run check` (`lint` + `preflight` + all unit/balance tests + desktop smoke) passes with 0 errors.
2. Full `npm run test:e2e` (including `test/run.e2e.mjs` and `test/daily.e2e.mjs`) passes with 0 errors.
3. `node scripts/capture-roguelite-screenshots.mjs --out .tmp/visual-audit/m<N>` reports:
   - `totalConsoleErrors === 0`
   - `totalPageErrors === 0`
   - `totalBrokenImages === 0`
   - `maxHorizontalOverflowPx === 0` across all 36 desktop & mobile EN/ZH/RU captures.

### Gate 2 — Adversarial Code & Visual Audit (Veto Power)
An independent Critic / Auditor agent (distinct from the implementer) inspects:
1. `git diff` against all Hard Invariants (no weakened tests, clean module seams, `REQUIRED_RUNTIME_FILES` & `manifest.json` updated, full EN/ZH/RU parity).
2. Side-by-side visual inspection of screenshots in `.tmp/visual-audit/baseline/` vs `.tmp/visual-audit/m<N>/` across `en`, `zh`, `ru` on both `1280×800` desktop and `390×844` mobile, scoring 1–5 on:
   - **Visual Clarity & Hierarchy** (readable typography, zero overlapping text/badges, scannable state).
   - **CJK & Mobile Hygiene** (clean `zh` line breaks, zero clipping or cramped 9px labels at `390×844`).
   - **Game Feel & Polish** (cohesive Bold Comic style, clear feedback for `run`/`daily`/Overtime states).
   - **Gameplay Depth & Balance** (new content creates meaningful choices without breaking solver/simulation corridors).
   - **Architectural Cleanliness** (genuine decoupling, no new monoliths or dead code).

Any confirmed defect, visual regression, or score drop blocks milestone sign-off until fixed and re-verified.

---

## Swarm Execution Topology (Waves, File Ownership & Models)

Use **staged waves** (`M1 → M2a → M2b → M3 → M4 → M5`) with **disjoint file ownership** inside each wave to avoid merge conflicts across the large monolithic files (`rules.js`, `main.js`, `scene.css`, `i18n/*.json`):

- **Models:** Keep the coordinator, all coding workers, and `@verifier` on the **session's flagship model** (leave `model` unset so workers inherit the coordinator's flagship model — **never** downgrade coding or verifier roles to `Hydrogen` / lightweight models).
- **Workspaces:** Authors use `workspace: "share"`; `@verifier` and `@monitor` use `workspace: "inherit"`. Always land/merge a worker's commits into the coordinator's branch (`feat/roguelite-architecture-polish`) **before** killing the worker.
- **Wave plan:**
  - **Wave M1 (Safety Net):** `e2e-dev` (`test/run.e2e.mjs`, `test/daily.e2e.mjs`, `test/browser.e2e.mjs`, `package.json`, `.github/workflows/ci.yml`) ∥ `preflight-dev` (`scripts/preflight.mjs`, landing i18n validation) → merge → `@verifier` runs Gate 1 + Gate 2.
  - **Wave M2a (Domain Extraction & Unified Forecast):** `domain-architect` exclusively owns `rules.js`, `scenarios.js`, `solver.js`, `codex.js`, `run.js`, `daily.js`, `duels.js`, `scripts/preflight.mjs` → merge → `@verifier` verifies 412+ unit tests & forecast invariants.
  - **Wave M2b (UI Extraction & i18n Consolidation):** `ui-architect` exclusively owns `main.js`, `run-map-ui.js`, `modes-modal-ui.js`, `end-modal-ui.js`, `public/landing.js`, `public/play/i18n/{en,zh,ru}.json`, `scripts/preflight.mjs` → merge → `@verifier` runs Gate 1 + Gate 2.
  - **Wave M3 (Confirmed Bugfixes):** `logic-fixer` (`rules.js`, `run.js`, `test/rules.test.mjs`) ∥ `canvas-fixer` (`end-modal-ui.js`, Release Pass PNG, `tokens.css`) ∥ `nav-sync-fixer` (`main.js` hotkey `L` + `storage` sync, `sound.js`) → merge → `@verifier` runs Gate 1 + Gate 2.
  - **Wave M4 (Content, Art, VFX/Audio, UX):** `content-dev` (`run.js`, `daily.js`, `rules.js`, `scenarios.js`, `solver.js`, `agents/policy.mjs`, `test/rules.test.mjs`) ∥ `art-vfx-audio` (`image-generator` + `cwebp` + `public/play/assets/**`, `manifest.json`, `motion-vfx.js`, `portrait-motion.js`, `sound.js`) ∥ `ux-polish` (`main.js`, UI modules, `scene.css` archive/a11y, `wayfinder_epic` hand cards). Keep `public/play/i18n/{en,zh,ru}.json` edits serialized in a single short `i18n-integrator` pass after merging M4 tracks (zero JSON merge conflicts) → `@verifier` runs Gate 1 + Gate 2.
  - **Wave M5 (CSS Hygiene, Codex/Mastery Parity & Final Audit):** `css-cleaner` (`scene.css` `@media (max-width: 780px)` consolidation + modular styles) ∥ `codex-parity` (`guide.js`, `codex.js`, `main.js` `lessonReview`/Mastery for `run`/`daily`) → merge → `@verifier` runs full final audit (`npm run check`, `npm run test:e2e`, `campaign-balance.mjs`, `release-balance.mjs`, `.tmp/visual-audit/final` vs `baseline`) → coordinator writes `SUMMARY.md`.
- **Watchdog:** If spawning `@monitor`, use a slow watchdog interval (15–20 min) to avoid noisy board chatter.

