---
title: "Разомкнуть циклы ESM и вырезать zero-BC легаси-балласт (>750 строк)"
summary: "scenarios.js создаёт два цикла ESM через 23 реэкспорта, duels.js меняет результат в зависимости от порядка импорта rules.js, а при отсутствии живых игроков в коде висят >750 строк миграций сейвов v3/v4/v5, ?duel=, неиспользуемый style-pack/*.mjs и дубли русских текстов."
category: refactoring
priority: P1
created: 2026-12-26
files:
  - public/play/scenarios.js
  - public/play/run.js
  - public/play/daily.js
  - public/play/duels.js
  - public/play/rules.js
  - public/play/main.js
  - public/play/sound.js
  - public/play/domain-core.js
  - public/play/index.html
  - public/play/style-pack/engines.mjs
  - public/play/style-pack/recipes.mjs
  - public/play/style-pack/tokens.mjs
  - public/play/style-pack/pack.json
  - public/play/i18n/en.json
  - public/play/i18n/zh.json
  - public/play/i18n/ru.json
  - scripts/preflight.mjs
---

**Связь с аудитом:** [docs/audits/2026-12-26-project-audit.md](../audits/2026-12-26-project-audit.md) — `SG-AUD-25` и Раздел 4 «Карта быстрых упрощений» (приоритет аудита P3 по критичности для игрока, но **P1 в очередности выполнения swarm** — выполнение до `0004`/`0005` избавляет от доработки и валидации 750+ строк обречённого легаси-кода).

**Проблема и доказательства:**
1. **2 цикла ESM (`scenarios.js:7–59`):** `scenarios.js → run.js → scenarios.js` и `scenarios.js → daily.js → scenarios.js` существуют исключительно ради 23 совместимостных реэкспортов, которые не импортирует ни один модуль внутри `public/` (только 12 импортов в тестах).
2. **Скрытый сервис-локатор (`duels.js:9–16`):** `registerDuelViewResolver` делает поведение `createDuelPayload(S)` зависимым от того, был ли ранее импортирован `rules.js` (`score: 0, rank: A` против `200, B`).
3. **>750 строк легаси-совместимости при 0 живых игроков:**
   - миграции сейвов v3/v4/v5 (`rules.js:11842–12162`, включая мёртвые `rebuildCampaignMissionFromCurrentDefs`/`hasStructuralMissionMismatch`, точечный хак `BILLING-70`), `CAMPAIGN_BACKUP_KEY`, `#migration-notice-bar` (`index.html:36–38`, `main.js`, i18n `migration*`);
   - ремап старых ID (`LEGACY_TROPHY_MIGRATION` `on_the_edge → clean_boundary`, `fan_out_implement → spec_fanout`) и `LEGACY_AUDIO_STORAGE_KEY` (`sound.js:8, 191, 1677`);
   - алиас `?duel=` и v1 payload (`duels.js:106–128, 251–291`, `main.js:3038, 13399`, 2 упоминания в `capture-roguelite-screenshots.mjs:218` и `test/daily.e2e.mjs:412`);
   - неиспользуемые рантаймом `style-pack/{engines,recipes,tokens}.mjs` (Phaser/Three адаптеры) и `pack.json` (перенести нужные метаданные шрифтов для тестов в `test/fixtures/` или `docs/`, сохранив рабочие CSS и `OFL.txt`);
   - дублирующие русские строки в `scenarios.js` (241 свойство `SCENARIO_POOL`, одно уже разошлось с `ru.json:4071`), `daily.js:9–74` и `rules.js:188–474`, плюс старый массив `tourSteps` рядом с `tourStepsV2` и двойная запись `window.__GA_SOUND__` (`sound.js:2949` vs `main.js:4364`);
   - мёртвые функции/переменные с ESLint warning'ами (`isTourSeen`, `scheduleAudioCue`, `userExplicitLocaleChoice`, `zoneHudLabel`, `inSection`, `no-useless-assignment`, 4 обёртки `play*` в `sound.js`, `persistCampaign`).
4. **Предусловия (установлены сверкой координатора):**
   - `hydrateLegacyMissionInPlace` вызывается при обычном входе в этап (`rules.js:5162`) — перед удалением убедиться, что все генераторы миссий сразу ставят нужные ключи, и убрать вызов.
   - `ship_week_v2` пока используется по умолчанию в `domain-core.js:94`, на `?codex=1` (`main.js:8171`) и в `test/fixtures/path-v2.json` — перевести живых потребителей на `ship_week_v3` перед удалением v2-веток.
   - `storageSaveWarning` (`main.js:1730`) **не удалять** — он подключается в `0005`.

**Ожидаемая польза:** Ациклический граф модулей, чистая основа для задач `0004`–`0014`, минус >750 строк хрупкого балласта и закрытие большинства ESLint-предупреждений в `public/`.

**Область изменений:**
- В скоупе: удаление перечисленных циклов, прослоек, легаси-миграций, `?duel=`/v1, `style-pack/*.mjs`, русских дублей в JS и мёртвого кода + синхронное обновление `scripts/preflight.mjs` и затронутых тестов.
- Вне скоупа: сохранение `ga-kernel.js` как classic script (инвариант `AGENTS.md`), сохранение защиты `rev`/`sessionId`/поколения сброса и актуального формата сейвов (`0005`).

**Зависимости:**
- Блокируется: `0001`, `0002` (надёжный preflight и тесты).
- Разблокирует: `0004`, `0005`, `0006`–`0008`, `0010`, `0012`, `0013`, `0014`.

**Критерии приёмки:**
1. Статический анализ графа импортов `public/` показывает **0 циклических зависимостей** (удалены 23 реэкспорта `scenarios.js`).
2. `duels.js` не имеет скрытого реестра `registerDuelViewResolver`; `createDuelPayload` возвращает детерминированный одинаковый результат независимо от импорта `rules.js`; в проекте остался один канонический параметр `?challenge=` и формат v2.
3. Удалены миграции сейвов v3/v4/v5, `#migration-notice-bar`, `CAMPAIGN_BACKUP_KEY`, `LEGACY_TROPHY_MIGRATION`, `LEGACY_AUDIO_STORAGE_KEY`, `style-pack/{engines,recipes,tokens}.mjs`, `pack.json` (с сохранением `tokens.css`/`OFL.txt` и шрифтовых метаданных для тестов) и дублирующие русские литералы в `scenarios.js`/`daily.js`/`rules.js`.
4. `node scripts/preflight.mjs --no-browser`, `npm test` и `npm run check` проходят полностью с 0 ошибками.
