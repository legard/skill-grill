---
title: "Ускорить холодный старт лендинга и /play/ и убрать O(N²) пересчёт прогнозов"
summary: "Лендинг скачивает 425-610 KB игрового JSON ради 0,8-1,4 KB текста, /play/ тянет 4,16-4,48 MB (19 скрытых eager-картинок и лишний preload) с ~4,8 с пустого стола, а getHandForecastMap перевызывает actions(S) на каждую карту (420 расчётов на проход)."
category: refactoring
priority: P1
created: 2026-12-26
files:
  - public/index.html
  - public/landing.js
  - public/play/index.html
  - public/play/main.js
  - public/play/codex.js
  - public/play/end-modal-ui.js
  - public/play/style-pack/entry.css
  - public/play/i18n/index.js
  - scripts/preflight.mjs
---

**Связь с аудитом:** [docs/audits/2026-12-26-project-audit.md](../audits/2026-12-26-project-audit.md) — `SG-AUD-14`, `SG-AUD-22` (приоритет аудита **P1/P2**, направление D5/D3: скорость первого контакта и отзывчивость zero-build приложения).

**Проблема и доказательства:**
1. **Перегрузка лендинга (`SG-AUD-14`):** `public/landing.js:90–108, 143` качает весь игровой словарь `play/i18n/{en,zh,ru}.json` (**435–624 KB raw**, 61–67% веса страницы) ради 17 строк `landing` (`0,8–1,4 KB` = 0,2%), даже на `EN`, где текст уже вшит в `public/index.html`.
2. **Тяжёлый холодный старт `/play/` (`SG-AUD-14`):** на холодном старте грузится **4,16–4,48 MB raw** (72–75 запросов):
   - 19 скрытых `<img>` в `#guide` и `#phase-tree-trigger` (`public/play/index.html:124, 844–1013`) без `loading="lazy"` сразу качают ~500+ KB;
   - безусловный `<link rel="preload" as="image" href="assets/cutscenes/strip_act1_open-p1.webp">` (`index.html:21`, 73 KB) грузится в Run/Daily/Codex, а на `?codex=1` дополнительно качаются все 4 панели комикса (~272 KB, `main.js:13483–13493`);
   - 68-байтный `style-pack/entry.css` создаёт синхронный CSS `@import`-водопад;
   - все 31 ES-модуль (`1,89 MB`) грузятся синхронно до запроса `i18n/*.json`; на 500 KB/s + CPU×4 медианный разрыв между FCP (пустой англоязычный стол с активными кнопками) и `ga:first-playable-frame` — **4,79 с**.
3. **Избыточная работа в рантайме (`SG-AUD-22`):**
   - `getHandForecastMap` (`codex.js:1664–1674`) вызывает `rulesApi.actions(S)` заново для каждой карты → на 9-м этапе **20 вызовов × 21 действие = 420 расчётов** на один рендер руки.
   - На старте кампании `renderDeck` отрабатывает дважды (`G.restore` + `boot` `syncDOM`).
   - `pointermove` над картами (`main.js:4240–4256`) на каждое событие синхронно вызывает `getBoundingClientRect()` и пишет CSS-переменные; раскрытие «Ещё действий» пересоздаёт 187 узлов с чередованием записей и чтений геометрии.

**Ожидаемая польза:** Сокращение веса лендинга на >60%, существенное ускорение входа в `/play/` с мобильной сети без пустого «мёртвого» каркаса и многократное ускорение рендера прогнозов руки.

**Область изменений:**
- В скоупе: выделение лёгкого файла локализации лендинга (`~2–3 KB`, валидируемого `preflight.mjs`, без fetch на `EN`); `loading="lazy" decoding="async"` на скрытых `<img>`; удаление безусловного preload комикса и пропуска комикса на `?codex=1`; замена `style-pack/entry.css` прямыми `<link>`; параллельный fetch локали + состояние загрузки с `inert`/`aria-busy` до готовности; перевод тяжёлых отложенных экранов (`workshop-ui`, `end-modal-ui` / PNG-экспорт, `modes-modal-ui`, `desk`) на динамический `import()` по требованию; переиспользование списка допустимых ID в `getHandForecastMap`, устранение двойного стартового `renderDeck` и кэширование `getBoundingClientRect()` на `pointerenter`.
- Вне скоупа: сохранение zero-build инварианта (никаких бандлеров!); полная архитектурная разбивка `main.js` (`0013`).

**Зависимости:**
- Блокируется: `0001` (`scripts/preflight.mjs`), `0011` (`style-pack`).
- Координировать с: `0009`, `0013`.

**Критерии приёмки:**
1. Холодная загрузка лендинга `/` не запрашивает `play/i18n/{en,zh,ru}.json`; на `EN` нет лишнего fetch локали, на `RU`/`ZH` скачивается `<= 5 KB` переводов лендинга; `preflight.mjs` валидирует паритет и глоссарий лендинга.
2. На холодном старте `/play/?mode=campaign`, `?mode=run`, `?mode=daily` и `?codex=1` скрытые изображения `#guide` и комиксы вне кампании не скачиваются до открытия; `style-pack/entry.css` `@import`-цепочка устранена; до готовности локали пустой стол защищён `inert`/`aria-busy` с локализованным индикатором загрузки.
3. В Node-проверке `getHandForecastMap` на всех 10 этапах кампании вызывает `rulesApi.actions(S)` не более 1 раза на проход при побитово (`deepStrictEqual`) идентичных прогнозах; на чистом старте `renderDeck` вызывается 1 раз; `pointermove` не вызывает `getBoundingClientRect()`.
4. Все `npm run check` и E2E (включая отложенные модалки и PNG-экспорт) зелёные.
