---
title: "Декомпозировать rules.js, codex.js, scenarios.js, sound.js и solver.js"
summary: "rules.js (12,4k строк) смешивает 6 подсистем с 2 107-строчной applyAction и глобалом activeKernelTools, codex.js на 54% состоит из движка прогнозов с мутацией экспортов на месте, scenarios.js дважды собирает миссию, а Mulberry32 продублирован трижды."
category: refactoring
priority: P3
created: 2026-12-26
files:
  - public/play/rules.js
  - public/play/codex.js
  - public/play/scenarios.js
  - public/play/domain-core.js
  - public/play/ga-kernel.js
  - public/play/sound.js
  - public/play/solver.js
  - public/play/i18n/plural.js
  - scripts/preflight.mjs
---

**Связь с аудитом:** [docs/audits/2026-12-26-project-audit.md](../audits/2026-12-26-project-audit.md) — `SG-AUD-26`, часть `SG-AUD-29` (приоритет аудита **P3**, направление D3: читаемость и сопровождаемость zero-DOM ядра для open-source showcase).

**Проблема и доказательства:**
1. `public/play/rules.js` (12 435 строк, 118 экспортов): в одном файле смешаны таблицы правил, `applyAction` на **2 107 строк** (263 `if`, 101 `return`), полностью автономный файтинг Dark Matt (`L6038–6848`, ~810L), подсказки (`L4161–4750`, ~590L), слой проекций `observe`/`buildStageGoals`/`getViewModel` (`L10429–11841`, ~1 413L) и скрытый модульный глобал `let activeKernelTools = null` (`L5501`). 14 из 118 экспортов вообще не используются вне файла.
2. `public/play/codex.js` (1 702 строки): 53,6% файла (`L791–1702`, 913L) занимает движок прогноза действий, а `SKILL_CODEX` / `CODEX_CATEGORIES` / `PHASE_BOUNDARY_TREE` / `SKILL_FLAVOR` мутируются in-place через `onLocaleRegistered`.
3. `public/play/scenarios.js`: `buildCampaignStage` вызывает `buildScenarioStage`, затем перезаписывает 52 поля поверх (41 из них дублируется); `buildCampaignQueue` и `buildVariedEnvQueue` дублируют обход.
4. Тройная копипаста Mulberry32 (`ga-kernel.js`, `domain-core.js`, `main.js:2440`); в `rules.js`/`run.js` часть игровых бросков обходит `state._rng` через `deterministicFloat`; `sound.js` (2 965L) смешивает декларативные партитуры `THEMES` и синтезатор; `solver.js` держит 586-строчную `chooseOptimalAction`; `plural.js` экспортирует 13 неиспользуемых обёрток.

**Ожидаемая польза:** Чистая, предсказуемая и навигабельная модульная архитектура zero-DOM ядра в духе уже вынесенных `run.js`/`daily.js` и 9 кампанийных модулей — без сборщика и без лишних слоёв абстракции.

**Область изменений:**
- В скоупе: выделение zero-DOM модулей `public/play/boss.js`, `public/play/view-model.js`, `public/play/hints.js`, `public/play/forecast.js` (из `codex.js`), `public/play/sound-themes.js`; структурирование `applyAction` с сохранением точного порядка оплат и проверок; удаление `activeKernelTools` (явная передача `tools`/`nextRand`), снятие неиспользуемых экспортов и `SKILL_CODEX` in-place мутации (перевести потребителей на `getCodex`), объединение двойной сборки миссии в `scenarios.js`, дедупликация Mulberry32 (сохраняя classic script `ga-kernel.js` по `AGENTS.md`), декомпозиция `chooseOptimalAction` в `solver.js`, чистка неиспользуемых обёрток `plural.js` + регистрация всех новых модулей в `REQUIRED_RUNTIME_FILES` (`scripts/preflight.mjs`).
- Вне скоупа: изменение геймплея/баланса (рефакторинг обязан сохранять поведение 1-в-1!).

**Зависимости:**
- Блокируется: `0002`, `0005`, `0006`, `0007`, `0008`, `0011` (выполнять поверх всех логических и геймплейных правок, чтобы избежать конфликтов в `rules.js`).
- Разблокирует: `0013` (`main.js` импортирует чистые модули), `0003` (обновление `docs/ARCHITECTURE.md` и `AGENTS.md`).

**Критерии приёмки:**
1. Новые zero-DOM модули (`boss.js`, `view-model.js`, `hints.js`, `forecast.js`, `sound-themes.js`) загружаются в Node 22 без DOM, зарегистрированы в `scripts/preflight.mjs`, в графе импортов 0 циклов.
2. `let activeKernelTools` удалён; `codex.js` не мутирует экспортируемые массивы на месте; `ga-kernel.js` остаётся classic script (`window.GAKernel`).
3. Размер `public/play/rules.js` существенно сокращён (ориентировочно `< 7 500` строк), `applyAction` разбит на читаемые фазовые обработчики с явной последовательностью проверок и оплат.
4. Все unit-тесты, балансные симуляции (`npm run test:balance`), `npm run check` и `npm run test:e2e` проходят с идентичными результатами.
