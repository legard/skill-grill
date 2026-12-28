# Contributing to Skill Grill

Thank you for contributing to Skill Grill.

## Prerequisites

- **Node.js 22.x** (`>=22.13.0 <23.0.0`)
- **Playwright Chromium** (`npx playwright install chromium`) for browser E2E checks

## Local Development

```bash
npm ci
npm run dev
```

Open `http://127.0.0.1:4173/` in your browser. Switch locales via the `EN / 中文 / RU` button in the header (or override with `?lang=en`, `?lang=zh`, or `?lang=ru`).

The game uses zero-build native ES modules under `public/`. Edit files directly and reload the page.

## Quality Checks

Run the full verification pipeline before opening a pull request:

```bash
npm run check
```

This runs `npm run lint` (`--max-warnings=0`), `npm run preflight`, `npm test`, and `npm run test:smoke`.

Additional targeted checks:

```bash
# Headless check without Chromium (rules or localization edits)
npm run lint && node scripts/preflight.mjs --no-browser && npm test

# Balance & policy simulation gates (Ship Week + Release)
npm run test:balance

# Full Playwright E2E regression suite (sharded Campaign, Free Run, Daily Grill, Dark Matt)
npm run test:e2e

# Targeted E2E filter
node test/browser.e2e.mjs --filter="desktop-smoke"

# Blocking 36-frame visual, control-visibility & zero-clipping audit across EN/ZH/RU (desktop + mobile)
npm run test:visual
```

## Localization Guidelines

- Landing strings live in `public/i18n/landing-{en,zh,ru}.json` (each `< 5 KB`); full game strings live in `public/play/i18n/{en,zh,ru}.json`.
- `en` is the primary source of truth. Every key, shape, and `{placeholder}` must stay in 100% parity across `en`, `zh`, and `ru`.
- Restrict `data-i18n-html` strings to attribute-free `<b>`, `<code>`, and `<br>` tags.
- Preserve slash commands (`/grill-me`, `/tdd`, `/handoff`, `/compact`, `/clear`) verbatim. Follow `test/fixtures/glossary.json` for brand and domain terms (`Skill Grill` in `en`/`zh`, `Скилл-Гриль` in `ru`).
- See [docs/LOCALIZATION.md](docs/LOCALIZATION.md) for the full checklist.

## Pull Requests

1. Fork the repository and create a focused branch from `main`.
2. Keep changes scoped to one fix, feature, or localization improvement.
3. Add or update tests in `test/` when changing rules, UI, security, or localization behavior.
4. Keep `public/play/assets/manifest.json` (`source.sha256`) and `scripts/preflight.mjs` updated when adding or modifying runtime files or assets.
5. Ensure CI passes and attach screenshots for visual changes.
