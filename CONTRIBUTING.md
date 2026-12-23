# Contributing to Skill Grill

Thank you for your interest in contributing to Skill Grill!

## Prerequisites

- **Node.js 22.x** (`>=22.0.0 <23.0.0`)
- **Playwright Chromium** (`npx playwright install chromium`) for browser E2E checks

## Local Development

```bash
npm ci
npm run dev
```

Open `http://127.0.0.1:4173/` in your browser. Append `?lang=en`, `?lang=zh`, or `?lang=ru` to test a specific locale.

The game uses zero-build native ES modules under `public/`. Edit files directly and reload the browser.

## Quality Checks

Run the full verification suite before opening a pull request:

```bash
npm run lint
npm run preflight
npm test
npm run test:smoke:desktop
```

For targeted E2E runs:

```bash
node test/browser.e2e.mjs --filter="desktop-smoke"
```

## Localization Guidelines

- All player-facing strings live in `public/play/i18n/{en,zh,ru}.json`.
- `en.json` is the primary source of truth. Every key and `{placeholder}` must stay in 100% parity across `en`, `zh`, and `ru`.
- Preserve slash commands (`/grill-me`, `/tdd`, `/handoff`, `/compact`, `/clear`) and brand names (`Skill Grill`) consistently across locales.
- Run `npm run preflight` to verify JSON syntax, key parity, placeholder parity, and asset SHA-256 checksums.

## Pull Requests

1. Fork the repository and create a focused branch from `main`.
2. Keep changes scoped to one fix, feature, or localization improvement.
3. Add or update tests in `test/` when changing rules, UI, or localization behavior.
4. Ensure CI passes and include screenshots for visual changes.
