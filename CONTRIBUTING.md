# Contributing to Skill Grill

Thank you for contributing to Skill Grill.

## Prerequisites

- **Node.js 22.x** (`>=22.0.0 <23.0.0`)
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

This runs `npm run lint`, `npm run preflight`, `npm test`, and `npm run test:smoke`.

For translation-only changes without installing Chromium:

```bash
node scripts/preflight.mjs --no-browser && npm test
```

For targeted E2E runs:

```bash
node test/browser.e2e.mjs --filter="desktop-smoke"
```

## Localization Guidelines

- All player-facing strings live in `public/play/i18n/{en,zh,ru}.json`.
- `en.json` is the primary source of truth. Every key and `{placeholder}` must stay in 100% parity across `en`, `zh`, and `ru`.
- Preserve slash commands (`/grill-me`, `/tdd`, `/handoff`, `/compact`, `/clear`) verbatim. Follow `test/fixtures/glossary.json` for brand and domain terms (`Skill Grill` in `en`/`zh`, `Скилл-Гриль` in `ru`).
- See [docs/LOCALIZATION.md](docs/LOCALIZATION.md) for the full checklist.

## Pull Requests

1. Fork the repository and create a focused branch from `main`.
2. Keep changes scoped to one fix, feature, or localization improvement.
3. Add or update tests in `test/` when changing rules, UI, or localization behavior.
4. Ensure CI passes and attach screenshots for visual changes.
