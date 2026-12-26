# Skill Grill — Roguelite Architecture & Polish Summary (`M1 → M5`)

Branch: `feat/roguelite-architecture-polish` (base `384ee17` → final `f2cb250`, 15 milestone commits; `main` untouched, zero remote pushes).

Every milestone (`M1 → M2a → M2b → M3 → M4 → M5`) passed the mandatory **Two-Stage Gate** executed by an independent adversarial `@verifier` (Gate 1 deterministic telemetry + Gate 2 diff, art, and baseline-vs-final visual audit across EN/ZH/RU desktop `1280×800` and mobile `390×844`).

---

## 1. Architecture & Modularization (`Baseline → Final`)

| Area | Baseline (`384ee17`) | Final (`f2cb250`) | Delta / Outcome |
|---|---:|---:|---|
| `public/play/rules.js` | 13,557 lines | 12,251 lines | **−1,306 lines** (even after M4 content expansion) |
| `public/play/scenarios.js` | 3,491 lines | 2,568 lines | **−923 lines** |
| `public/play/main.js` | 14,834 lines | 13,497 lines | **−1,337 lines** |
| `public/play/scene.css` | 21,185 lines (21 fragmented exact `@media (max-width: 780px)` blocks) | 19,953 lines (**1** consolidated `@media (max-width: 780px)` block) | **−1,232 lines**, clean cascade |
| Dedicated roguelite / shared modules | 0 dedicated `run`/`daily`/`duels` modules | **8 new ES/CSS modules** (`domain-core.js`, `run.js`, `daily.js`, `duels.js`, `run-map-ui.js`, `modes-modal-ui.js`, `end-modal-ui.js`, `roguelite.css`) | All runtime consumers (`rules.js`, `main.js`, `modes-modal-ui.js`, `end-modal-ui.js`, `duels.js`) import domain modules directly; `scenarios.js` keeps thin compatibility re-exports for legacy tests; all domain modules are 100% zero-DOM in Node 22 |
| `REQUIRED_RUNTIME_FILES` (`scripts/preflight.mjs`) | 38 files (missing 4 `style-pack/*` files) | **50 files** | All `style-pack/*` + all 8 new modules verified |
| Shared primitives | 3 copies of Mulberry32, 2 copies of FNV-1a, 3 duplicated ~120-line base-state blocks, divergent `getModePolicy` | Single canonical source in `public/play/domain-core.js` | Shared by `rules.js`, `solver.js`, `codex.js`, `run.js`, `daily.js`, `duels.js` |
| Action Forecast Layer | Repeated `structuredClone(S)` + `apply(clone)` on hover/render; RNG roll spoiling; badge/tooltip mismatch; Codex forecast disabled in `run`/`daily` | Unified `(fingerprint, locale, actId)` cached, non-mutating, `_forecastNoRng`-safe `buildUnifiedActionForecast` / `getHandForecastMap` / `canShowCodexForecast` in `codex.js` | Single source of truth for badges, tooltips, and live Codex `book-forecast` across `campaign`, `run`, and `daily` |
| End Modal & Landing i18n | 4 duplicated `renderEndModal` branches; hardcoded `pickLocaleCopy` blocks in `main.js`; separate `COPY` map in `public/landing.js` | Unified `renderEndModal` pipeline in `end-modal-ui.js`; 0 `pickLocaleCopy`; `public/landing.js` loads validated `landing` namespace from `i18n/{en,zh,ru}.json` | 100% EN/ZH/RU key, shape, placeholder & glossary parity (`5,216` strings + `17` landing strings) |

---

## 2. New Gameplay Content & Bold Comic Artwork

### Roguelite & Daily Expansion (`M4`)
- **Direct Wayfinder branch cards in `roguelite_v1`:** Enabled `directWayfinderBranchCards: true` in `MODE_POLICIES.roguelite_v1` (`domain-core.js`), eliminating the blocking `#wayfinder-choice-modal` in `run` and `daily` and verifying coexistence with `.denis-hack-btn` at `390×844` mobile (`0px` overflow).
- **4 new `/retro` upgrades (`15 → 19` total; 2 standard + 2 cursed):**
  - `prompt_cache` (common): 1/stage `−8k` on first planning skill, `−6%` `[Spec]` risk on clean `SPEC.md`.
  - `handoff_relay` (rare): 1/stage first `/handoff` `0h` + `30k` cap, `/prototype` & `/wayfinder` `−6k`.
  - `blitz_grill` (**cursed**): `/grill-with-docs` `1h` & `/to-spec` `0h`, but both `+10k` (`收益，但代价` in `zh`).
  - `glass_cannon_tdd` (**cursed**): `/implement` & `/diagnose` `−8k` & `−12%` risk, but `review_fix` `+1h` & `review_push` `+10%` Repo Health damage (`收益，但代价` in `zh`).
- **3 new Lena Caprices (`4 → 7` total):** `glossary_first` (`+60`), `no_risk_build` (`+70`), `single_clear_cap` (`+65`), with short-day and modifier exclusion guards.
- **2 new Denis Hacks (`3 → 5` total):** `hack_skip_tests` (`SKIP_HOOKS=1`) and `hack_force_push` (`git push -f`, integrated into `buildDeadline()` rescue detection).
- **3 new Mid-Stage Events / Overtime Escalations (`6` distinct `eventId`s):** `scope_creep`, `ci_flake`, `context_drift`, exposing structured `eventId` telemetry for dedicated VFX/SFX cues.
- **3 new `DAILY_MODIFIERS` (`8 → 11` total) & redesigned 11-day `DAILY_ROTATION`:** `heavy_logs`, `clear_tax`, `no_subagent` — mathematically guaranteeing **7 distinct modifiers in every rolling 7-day Archive window across all 365 days**.

### Bold Comic `.webp` Artwork (`106 → 115` WebPs; `113 → 122` Verified Manifest Assets)
All 9 new assets were generated via `image-generator`, visually inspected raw and post-conversion for strict **Bold Comic** compliance (thick `#241f3a` ink outlines, Ben-Day halftone, flat cel-shading, zero text/letters/digits/speech bubbles/border frames), converted via `cwebp`, and registered with SHA-256 checksums (`provider: "antigravity-image-generator"`, `license: "own"`, `derivedFrom: "characters/matt-calm.webp"`) in `public/play/assets/manifest.json` (total catalog size `2,246.8 KB <= 2,250 KB` budget):
- **5 `run-map` banners (`480×160`):** `overtime_fire.webp`, `daily_grill.webp`, `cursed_upgrade.webp`, `mid_event.webp`, `archive_trophy.webp`.
- **4 `/retro` upgrade cards (`480×360`, all `<= 55 KB`):** `cards/retro/prompt_cache.webp`, `cards/retro/handoff_relay.webp`, `cards/retro/blitz_grill.webp`, `cards/retro/glass_cannon_tdd.webp`.

---

## 3. Balance Simulation Corridors & Solver Parity

Both `public/play/solver.js` and `agents/policy.mjs` were updated for all new upgrades, caprices, hacks, events, Daily modifiers, and direct Wayfinder branch cards. Zero existing balance assertions were weakened.

| Simulation Suite | Target Corridor | Final Verified Result |
|---|---|---|
| `mode=run` `optimal` (50 seeds × 4 personas) | `>= 95%`, spread `<= 15pp` | **100%** across all 4 personas (`default`, `denis`, `matt`, `lena`), spread **0pp** |
| `mode=run` `realistic` (50 seeds × 4 personas) | `50–70%`, spread `<= 15pp` | **56–68%** (`default 60%`, `denis 56%`, `matt 66%`, `lena 68%`), spread **12pp** |
| `mode=run` Overtime survival | Median `3–7` days, `max <= 15d`, spread `<= 2d` | Medians **5–6 days** (`6, 6, 5, 6`), `max 10d`, spread **1d** (`50/50` entry all personas) |
| Isolated `/retro` upgrades (all 19, 30–35 seeds each) | High trigger rate, bounded Overtime | **26–30/30** trigger rate, `maxOt <= 9d` |
| `mode=daily` `optimal` (all 365 days, 11 modifiers) | `100%` win, overall S `>= 70%`, per-mod S `>= 60%` | **365/365 (100%)**, overall S **80.8%**, per-mod S **66.7%–93.9%** |
| `mode=daily` strategy separation | `cautious < optimal`, `risky` + Denis Hack `0% S` | `cautious` `279 < 295` S-ranks; `risky` + Denis Hack **0/365 (0% S)** |
| Rolling 7-day Archive distinctness (365 days) | `7/7` distinct modifiers every window | **365/365 windows have 7/7 distinct modifiers** |
| Ship Week `test/campaign-balance.mjs` & `test/release-balance.mjs` | Unregressed corridors (`lost <= 47`) | **PASS** (`trials=6720`, `lost=39 <= 47`, `stage 10 deferred=256`) |

---

## 4. Confirmed Bugfixes, UX / Audio / VFX & Codex Parity (`M3–M5`)

- **Logic (`M3` + Post-Review Hardening):** Fixed false-fatal deadline in `buildDeadline()` when `monorepo_steroids` makes `/implement-spec` cost `0h` or when a survivable legal `denis_hack` rescues the turn (unblocking `requestHint()`), backed by bounded `_forecastNoRng` `applyAction` simulation so dynamic `yolo_deploy` costs, Risk-Zone damage, and `clear`-unlocked `hack_force_push` switches match live execution; broadened `spare_4h` caprice exclusion to all short days (`hLimit <= 6`, including Persona Matt and Overtime); removed silent `.slice(0, 3)` truncation from `buildReleasePassData()`.
- **Release Pass PNG (`M3`):** Replaced nonexistent `"IBM Plex Mono"` with `"JetBrains Mono"` + shared `--ga-cjk-fallback` from `style-pack/tokens.css`, gated rendering on `document.fonts.load(...)` + `document.fonts.ready`, replaced whitespace-only `wrapCanvasText()` with `Intl.Segmenter`-aware wrapping for clean `zh` breaks, and rendered 4–5+ synergy pills cleanly with an explicit `+N` overflow badge.
- **Navigation & Cross-Tab Sync (`M3`):** Routed hotkey `L` in side modes (`run`/`daily`/`boss`) to `#modes-modal` (matching `#stage-badge`); wired `storage` sync for `DAILY_HISTORY_KEY`, `RUN_RECORD_KEY`, `AUDIO_STORAGE_KEY`, `AUDIO_MIX_STORAGE_KEY`, and `e.key === null` safely (including pre-AudioContext unlock).
- **VFX, Audio & Portrait Motion (`M4`):** Added dedicated comic VFX stamps & Web Audio SFX cues (`motion-vfx.js`, `sound.js`) for Lena caprice completion, mid-stage events, and Denis bomb detonation; shared `--ga-cjk-fallback` with Canvas comic stamps; fixed victory celebrations for clean 5-day `run`, `daily`, and locked Overtime stops (`overtimeStopped: true`); fixed `syncAudioMood()` for native `<dialog>` elements (`#project-journal`, `#week-desk`, `#workshop`); animated Matt's portrait in `portrait-motion.js` (`TEAM_POSES.matt`).
- **UX, Dates & A11y (`M4`):** Wired locale-aware `formatDate` (`i18n/plural.js`) across Daily HUD, 7-day Archive, End Modal, and Release Pass; added explicit `#archive-day-pill` + `.daily-archive-note` for past Archive days; added missing `hint_l1_*` / `hint_*` keys (`denis_hack`, `enter_overtime`, `retro_skip`, and new actions); added keyboard `focus`/`blur` preview + `D` hotkey with keycap badge on `.denis-hack-btn`.
- **Codex & Mastery Parity (`M5`):** Enabled live Skill Codex `lessonReview` (with run/Overtime/daily log segmentation and localized stage labels) and persistent skill mastery (`skill-grill-mastery-v1` with `run:d<day>` and `daily:<YYYY-MM-DD>:s<1|2>` evidence tokens) for `mode=run` and `mode=daily` while fencing guest `?challenge=` duels and preserving Ship Week campaign boundaries.

---

## 5. CI, Preflight & E2E Coverage (`Baseline → Final`)

| Gate / Suite | Baseline (`384ee17`) | Final (`f2cb250`) |
|---|---:|---:|
| `npm run lint` | 0 errors | **0 errors, 0 new warnings** |
| `scripts/preflight.mjs` | 38 files, 113 assets, no glossary or `landing.js` check | **50 files, 122/122 SHA-256 assets**, `localizationDiagnostics` + `glossary.json` + zero-DOM landing validation |
| Unit & balance tests (`npm test`) | 412 tests | **431/431 PASS** (+19 suites covering forecast, M3 fixes, M4 multi-seed content & 365/365 Archive windows, M5 Codex/Mastery, and Orca review regressions) |
| Desktop smoke (`npm run check` / `test:smoke:desktop`) | Campaign only (`1` suite) | **3/3 PASS** (`T00 desktop-smoke` + `run-smoke` + `daily-smoke`, ~10s smoke path) |
| Full Playwright E2E (`npm run test:e2e` & CI `e2e-full`) | 21 campaign suites (`run`/`daily` excluded; dead Telegram assertions) | **38/38 PASS** (`campaign` 21/21, modular `test/run.e2e.mjs` 9/9, modular `test/daily.e2e.mjs` 8/8; dead Telegram checks removed) |
| Screenshot audit (`scripts/capture-roguelite-screenshots.mjs`) | 36 baseline captures (`.tmp/visual-audit/baseline/`) | **36/36 final captures (`.tmp/visual-audit/final/`)**: `0` console errors, `0` page errors, `0` broken images, `0px` max horizontal overflow |

---

## 6. Visual Audit Highlights (`.tmp/visual-audit/baseline/` → `.tmp/visual-audit/final/`)

Side-by-side audit across all 36 EN / ZH / RU desktop (`1280×800`) and mobile (`390×844`) captures:
- **7-Day Archive & Modes Modal (`08-modes-modal-{en,zh,ru}-desktop.png`, `12-modes-modal-*-mobile.png`):** Replaced cramped `9–10px` archive labels and raw `MM-DD` strings with `>= 12px` high-contrast cards, locale-formatted dates, `0px` CJK/RU clipping, and Bold Comic `daily_grill.webp` & `archive_trophy.webp` banners.
- **Overtime & Run Map (`03-run-overtime-modal-*-desktop.png`, `04-run-overtime-map-*-desktop.png`, `09-run-map-zh-mobile.png`):** Mounted Bold Comic `overtime_fire.webp` banner art across Overtime modal and Run Map strip; fixed `zh` mobile `.run-trade-pill strong` wrapping so `奖励：` and `风险：` render cleanly on one line.
- **Daily Table & Archive Day HUD (`05-daily-table-*-desktop.png`, `11-daily-table-ru-mobile.png`):** Locale-formatted dates (`2026年6月15日`, `15 июн. 2026 г.`), explicit `#archive-day-pill` + `.daily-archive-note`, desktop `D` hotkey cap on Denis Hack, and fixed 390px RU `"Спросить Мэтта"` top-bar button clipping.
- **Dark Late-Shift Mobile Contrast (`10-run-table-en-mobile.png`):** Upgraded `.stack-thresh` (`limit 100k`) legibility on dark mobile risk/dumb backgrounds.

### Independent `@verifier` Rubric Progression (1–5)

| Rubric Axis | Baseline (`M1`) | Final (`M5`) |
|---|---:|---:|
| Visual Clarity & Hierarchy | 4/5 | **5/5** |
| CJK & Mobile Hygiene | 4/5 | **5/5** |
| Game Feel & Polish | 4/5 | **5/5** |
| Gameplay Depth & Balance | 4/5 | **5/5** |
| Architectural Cleanliness | 4/5 | **5/5** |

---

## 7. Atomic Milestone Commit Log (`feat/roguelite-architecture-polish`)

- **M1 (Safety Net):** `de5a4b5` (preflight hardening), `a038629` (modular `run.e2e.mjs` / `daily.e2e.mjs` & CI wiring)
- **M2a (Domain & Forecast):** `8afb001` (extract `domain-core.js`, `run.js`, `daily.js`, `duels.js` & unified cached forecast), `9a0612c` (pre-transition Risk-Zone build forecast & fingerprint fix from `@verifier` Gate 2 veto)
- **M2b (UI & i18n):** `70dfc22` (extract `run-map-ui.js`, `modes-modal-ui.js`, `end-modal-ui.js`, wire unified forecast & consolidate `landing.js` / `pickLocaleCopy` i18n)
- **M3 (Confirmed Bugfixes):** `1b185fe` (honest `buildDeadline`, `spare_4h` short-day exclusion, full Release Pass synergies), `f8e5ad9` (`JetBrains Mono` + CJK stack, `Intl.Segmenter` wrap, 4–5+ synergy pills & `+N` badge), `589740b` (hotkey `L` side-mode routing & cross-tab storage/audio sync)
- **M4 (Content, Art, VFX/Audio & UX):** `98793ed` (roguelite & Daily content expansion + direct Wayfinder branch cards + solver/balance), `1d40f3d` (5 Bold Comic `run-map` WebPs, VFX stamps/CJK stack, Matt portrait motion, SFX cues), `0ad3b0e` (4 Bold Comic `/retro` card WebPs), `2f74328` (victory celebrations, `<dialog>` audio mood, `formatDate`, Archive Day HUD, Denis Hack focus/`D` hotkey, mobile polish), `e6f2d53` (serialized trilingual M4 i18n integration + VFX/art/E2E wiring)
- **M5 (CSS Hygiene & Codex Parity):** `fadb5c6` (consolidate `<=780px` media queries & extract `roguelite.css`), `f2cb250` (Skill Codex `lessonReview` & Mastery parity for `run`/`daily`)
- **Post-Review Hardening (`orca-review` R1–R3 + Minor Sweep):** `6d0ccac` (R1-F1..R1-F4: exact Denis Hack HP loss, Run mastery log-seq gating, carried-bomb `maxEvents` cap, kernel `state._rng` for M4 incident rolls), `d6ec26d` (R2-F1 follow-up damage tests), plus final hardening replacing `buildDeadline()` analytical Denis-rescue with bounded `_forecastNoRng` `applyAction` simulation (`R2-F1`/`R3-F1`) and closing all 7 Minor findings (`R1-F5..R1-F11`).
