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

Players can switch languages live at any point using the `EN / 中文 / RU` control without losing their current run or modal state. Request sequence guards prevent out-of-order locale fetches from overwriting a newer selection, and `document.documentElement.lang` always reflects the rendered locale.

## Files & Checks

- `public/i18n/landing-en.json`, `landing-zh.json`, `landing-ru.json` — lightweight landing-page catalogs (`1.4–2.1 KB`, 26 strings each, enforced `< 5 KB` budget; default `en` renders straight from HTML without a fetch).
- `public/play/i18n/en.json`, `public/play/i18n/zh.json`, `public/play/i18n/ru.json` — **5,602** string entries + **24** integer panel numbers in 100% key, type, and `{placeholder}` parity.
- `public/play/i18n/preload.js` — zero-dependency early loader that resolves the active locale and starts fetching `i18n/{locale}.json` in parallel with the ES module graph (deduplicated with `i18n/index.js`).
- `public/play/i18n/plural.js` — locale-aware unit formatting (`formatUnit`), number formatting (`formatNumber`), currency formatting (`formatRub`), token/signed formatting (`formatTokens`, `formatSigned`), and date formatting (`formatDate`).
- `test/fixtures/glossary.json` — canonical **45-concept** terminology contract enforced across `en`, `zh`, and `ru` (covering both landing and `/play/`, including canonical `Free Run` in `en`).
- `test/lib/i18n-check.mjs` & `scripts/preflight.mjs` — key parity, shape parity, placeholder parity, Unicode-aware glossary `avoid` boundary checks across all keys, literal JS i18n key verification against `en.json`, HTML ↔ JSON fallback alignment (`public/index.html ↔ landing-en.json` and `public/play/index.html ↔ en.json`), canonical slash-command whitelist across all 3 locales, `data-i18n-html` strict tag whitelist (`<b>`, `<code>`, `<br>` without attributes across all 76 HTML keys × 3 locales), `public/.nojekyll` presence, and `en-XA` pseudo-locale expansion.

## Adding or Updating Translations

1. Keep `public/play/i18n/{en,zh,ru}.json` and `public/i18n/landing-{en,zh,ru}.json` in 100% key, type, and `{placeholder}` parity.
2. Preserve canonical slash commands (`/grill-with-docs`, `/grill-me`, `/tdd`, `/handoff`, `/compact`, `/clear`, `/to-questionnaire`, `/diagnosing-bugs`), filenames, and allowed HTML tags verbatim — `npm run preflight` enforces the canonical slash-command whitelist.
3. For `data-i18n-html` strings, use only attribute-free `<b>`, `<code>`, and `<br>` tags — `npm run preflight` rejects any other tag or attribute.
4. Follow `test/fixtures/glossary.json` for the game title and domain terms: keep **Skill Grill** verbatim in `en` and `zh` (and **Скилл-Гриль** in `ru`), and use **Free Run** (`自由局` / `Свободный забег`) as the canonical Run mode name.
5. For risky `/retro` guardrails, populate explicit `synergy_<id>_benefit` and `synergy_<id>_tradeoff` fields across `en`, `zh`, and `ru` (instead of relying on punctuation parsing).
6. Verify your changes before opening a PR (requires **Node.js `>=22.13.0 <23.0.0`** and `npm ci`):

```bash
# Fast translation-only check (no Chromium required)
npm run lint
node scripts/preflight.mjs --no-browser
npm test

# Full check including Playwright browser smoke (run npx playwright install chromium once)
npm run check

# 36-frame EN/ZH/RU desktop + mobile visual & clipping audit gate
npm run test:visual
```
