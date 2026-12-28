# Skill Grill

Zero-build static HTML5 card strategy game deployed directly from `public/` to GitHub Pages (Node.js `>=22.13.0 <23.0.0` required for tooling and tests).

## Reference docs

- Architecture, module layout, and `window.__GA__` / `window.__GA_PERF__` harness: read `docs/ARCHITECTURE.md` before modifying runtime modules under `public/play/` or `agents/`.
- Trilingual localization (`en` / `zh` / `ru`) and terminology contract: read `docs/LOCALIZATION.md` and `test/fixtures/glossary.json` before editing player-facing strings, `public/i18n/`, or `public/play/i18n/`.

## Project invariants

- **Zero-build native ES modules**: edit `public/` directly; keep `public/play/ga-kernel.js` as a classic script (`sourceType: 'script'`, global `GAKernel`).
- **Deterministic zero-DOM core**: keep `domain-core.js`, `rules.js`, `boss.js`, `hints.js`, `view-model.js`, `forecast.js`, `scenarios.js`, `run.js`, `daily.js`, `duels.js`, `solver.js`, `codex.js`, `sound-themes.js`, `act-one.js`, `project.js`, `sources.js`, `receipts.js`, `release.js`, `demo.js`, `build-graph.js`, `workshops.js`, `thursday.js`, `i18n/index.js`, and `i18n/plural.js` free of DOM and Node-only globals (enforced by `eslint.config.mjs`) and route gameplay randomness through `GAKernel` (`state._rng`).
- **Asset, runtime, and version integrity**: update `source.sha256` entries in `public/play/assets/manifest.json` when changing files under `public/play/assets/`, keep `REQUIRED_LANDING_FILES` and `REQUIRED_RUNTIME_FILES` in `scripts/preflight.mjs` aligned when adding/renaming files under `public/`, and keep `BUILD_ID` in `public/play/ui-shared.js`, `package.json` `"version"`, and `package-lock.json` root version synchronized.
- **i18n parity & HTML whitelist**: keep `public/play/i18n/{en,zh,ru}.json` and `public/i18n/landing-{en,zh,ru}.json` in 100% key, shape, and `{placeholder}` parity (`en` is primary), and restrict `data-i18n-html` values to attribute-free `<b>`, `<code>`, and `<br>` tags.

## Verification

- Full local gate: `npm run check` (`lint --max-warnings=0`, `preflight`, unit tests, desktop/mobile Playwright smoke).
- Headless check without Chromium (rules or i18n changes): `npm run lint && node scripts/preflight.mjs --no-browser && npm test`.
- Balance gate: `npm run test:balance`.
- Full E2E suite: `npm run test:e2e` or parallel shards `npm run test:e2e:parallel` (CI shards campaign across `test:e2e:campaign-1`, `campaign-2`, `campaign-3` + `run`, `daily`, `boss`); targeted E2E: `node test/browser.e2e.mjs --filter="<pattern>"`.
- Visual audit gate (36 EN/ZH/RU desktop+mobile frames, blocking in CI): `npm run test:visual` (`node scripts/capture-roguelite-screenshots.mjs --check`).

## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues for `legard/skill-grill` via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical triage roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`test/fixtures/glossary.json`, `GLOSSARY.md`, and `docs/adr/` at the repo root). See `docs/agents/domain.md`.
