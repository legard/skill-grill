# Localization Guide

Skill Grill ships with three complete localizations:

| Code | Language | Role |
|---|---|---|
| `en` | English | Primary / fallback language |
| `zh` | Simplified Chinese (`zh-CN`, 简体中文) | Full localization with CJK font stack & measure-word units |
| `ru` | Russian (`ru-RU`, Русский) | Full localization with Slavic 3-form pluralization |

## Locale Resolution Order

`public/play/i18n/index.js` resolves the active locale without mutating `localStorage`:

1. Explicit URL parameter: `?lang=en`, `?lang=zh` (or `?lang=zh-CN`), `?lang=ru`
2. Saved user preference: `localStorage['skill-grill-lang-v1']` (written only when the player clicks a language control)
3. Browser language list (`navigator.languages` / `navigator.language`):
   - `ru`, `uk`, `be`, `kk` → `ru`
   - `zh*` → `zh`
   - All other languages → `en`
4. Fallback: `en`

Players can switch languages live at any point using the `EN / 中文 / RU` control without losing their current run or modal state.

## Files & Checks

- `public/play/i18n/en.json`, `public/play/i18n/zh.json`, `public/play/i18n/ru.json` — 5,109 string entries + 24 integer panel numbers in identical structure.
- `public/play/i18n/plural.js` — locale-aware unit formatting (`formatUnit`), number formatting (`formatNumber`), and date formatting (`formatDate`).
- `test/fixtures/glossary.json` — canonical 45-concept terminology contract enforced across `en`, `zh`, and `ru`.
- `test/lib/i18n-check.mjs` — key parity, shape parity, placeholder parity, glossary verification, and `en-XA` pseudo-locale expansion.

## Adding or Updating Translations

1. Keep `en.json`, `zh.json`, and `ru.json` in 100% key, type, and `{placeholder}` parity.
2. Preserve slash commands (`/grill-me`, `/tdd`, `/handoff`, `/compact`, `/clear`), HTML tags, filenames, and the brand name **Skill Grill**.
3. For Chinese (`zh`) risky guardrail effects, keep the `收益，但代价` phrasing so the card preview parser highlights the risk clause cleanly.
4. Run validation before opening a PR:

```bash
npm run preflight
npm test
npm run test:smoke:desktop
```
