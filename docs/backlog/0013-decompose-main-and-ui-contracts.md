---
title: "Декомпозировать main.js, унифицировать путь хода и сузить контракты UI-модулей"
summary: "main.js (13,5k строк) объединяет 14 слоёв с 96-98 модульными let и 1 345-строчной syncDOM, путь хода UI расходится с __GA__.step, а modes-modal-ui.js и end-modal-ui.js принимают 28-34-ключевые ctx-мешки."
category: refactoring
priority: P3
created: 2026-12-26
files:
  - public/play/main.js
  - public/play/modes-modal-ui.js
  - public/play/end-modal-ui.js
  - public/play/run-map-ui.js
  - public/play/motion-vfx.js
  - public/play/game-feel.js
  - scripts/preflight.mjs
---

**Связь с аудитом:** [docs/audits/2026-12-26-project-audit.md](../audits/2026-12-26-project-audit.md) — `SG-AUD-27`, часть `SG-AUD-29` (приоритет аудита **P3**, направление D3: поддерживаемость и ясность браузерного слоя).

**Проблема и доказательства:**
1. `public/play/main.js` (13 514 строк, 569 KB, 346 функций) держит 355 DOM-ссылок в `ui`, **96–98 мутабельных модульных `let`** и god-functions: `syncDOM` (**1 345L**), `renderDeck` (**816L**), `orchestrateMoveVfx` (**433L**), `openProjectDetails` (**422L**).
2. Путь хода через UI (`activeUiStepContext`, 23 поля) и прямой вызов `window.__GA__.step` расходятся (`main.js:6580–6695, 6906–6944, 13294–13337`); UI напрямую мутирует поля состояния `S.project.seen` и поля босса (`toggleAskMatt`).
3. Вынесенные UI-модули привязаны к внутренностям `main.js` через гигантские `ctx`-объекты: `modes-modal-ui.js` (**34 ключа**, сама `renderModesModal` — 407L, читает и пишет `localStorage` прямо во время рендера), `end-modal-ui.js` (**28 ключей**, принимает одновременно `view` и сырой `kernel.S`), `run-map-ui.js` (**13 ключей**). Внутри того же проекта `workshop-ui.js` чисто работает на 6 явных параметрах.
4. Дублирование `FALLBACK_CJK_STACK` / `readCssFontVar` (`end-modal-ui.js` и `motion-vfx.js`) и `PERSONA_AVATARS` / `PERSONA_PORTRAIT_MAP` (`modes-modal-ui.js` и `run-map-ui.js`).

**Ожидаемая польза:** Короткий, понятный координатор `main.js`, одинаковое поведение UI и `__GA__`, переиспользуемые и тестируемые UI-модули без скрытых мутаций при рендере.

**Область изменений:**
- В скоупе: выделение модулей `public/play/storage.js` (ключи `localStorage`, ревизии, `storage`-sync, `sessionScope`), `public/play/disclosures.js`, `public/play/board-ui.js` (стек, полка, HUD, рука), `public/play/modals-ui.js` (Кодекс, дебриф, босс-арена, досье), `public/play/fx-bridge.js`; группировка модульных `let` в явный `appState`; единый путь обработки принятого хода для UI и `__GA__` (без скрытой мутации `S` из UI); сужение `ctx` в `modes-modal-ui.js`, `end-modal-ui.js`, `run-map-ui.js` до контейнера, готовых данных и узкого объекта команд (вынос чтения/записи `localStorage` из рендера); дедупликация `FALLBACK_CJK_STACK`/`PERSONA_AVATARS`; регистрация новых модулей в `scripts/preflight.mjs`.
- Вне скоупа: сохранение публичного контракта `window.__GA__` / `window.__GA_SOUND__` / `window.__GA_VFX__` для E2E.

**Зависимости:**
- Блокируется: `0002`, `0004`, `0005`, `0009`, `0010`, `0011`, `0012` (выполняется поверх всех функциональных и UX-правок UI и нового графа ядра).
- Разблокирует: `0003` (актуализация `docs/ARCHITECTURE.md`).

**Критерии приёмки:**
1. `public/play/main.js` сокращён до тонкого координатора (ориентировочно `< 2 500` строк), все новые UI/storage-модули зарегистрированы в `scripts/preflight.mjs`, в `public/` 0 циклических импортов.
2. `modes-modal-ui.js`, `end-modal-ui.js` и `run-map-ui.js` не принимают глобальный 355-ключевой `ui` и сырой `kernel.S`, не пишут в `localStorage` во время рендера и используют узкий типизированный контракт данных и команд.
3. Ход через UI и прямой `window.__GA__.step` проходят единую обработку игровых фактов; `window.__GA__` сохраняет полную совместимость со всеми E2E.
4. `npm run check`, полный `npm run test:e2e` и `scripts/capture-roguelite-screenshots.mjs --check` проходят с 0 ошибками.
