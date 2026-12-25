# Skill Grill

Zero-build static HTML5 card strategy game deployed directly from `public/` to GitHub Pages (Node.js 22.x required for tooling and tests).

## Reference docs

- Architecture, module layout, and `window.__GA__` test harness: read `docs/ARCHITECTURE.md` before modifying runtime modules under `public/play/` or `agents/`.
- Trilingual localization (`en` / `zh` / `ru`) and terminology contract: read `docs/LOCALIZATION.md` and `test/fixtures/glossary.json` before editing player-facing strings or `public/play/i18n/`.

## Project invariants

- **Zero-build native ES modules**: edit `public/` directly; keep `public/play/ga-kernel.js` as a classic script (`sourceType: 'script'`, global `GAKernel`).
- **Deterministic zero-DOM core**: keep `rules.js`, `scenarios.js`, `solver.js`, `codex.js`, `i18n/index.js`, and `i18n/plural.js` DOM-independent and route all gameplay randomness through `GAKernel` (`state._rng`).
- **Asset and file integrity**: update SHA-256 entries in `public/play/assets/manifest.json` when changing files under `public/play/assets/`, and keep `REQUIRED_RUNTIME_FILES` in `scripts/preflight.mjs` aligned when adding or renaming runtime files.
- **i18n parity**: keep `public/play/i18n/{en,zh,ru}.json` in 100% key, shape, and `{placeholder}` parity (`en.json` is primary).

## Verification

- Full local gate: `npm run check` (`lint`, `preflight`, unit tests, desktop Playwright smoke).
- Headless check without Chromium (rules or i18n changes): `node scripts/preflight.mjs --no-browser && npm test`.
- Targeted E2E: `node test/browser.e2e.mjs --filter="<pattern>"`; full E2E suite: `npm run test:e2e`.

## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues for `legard/skill-grill` via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical triage roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.
