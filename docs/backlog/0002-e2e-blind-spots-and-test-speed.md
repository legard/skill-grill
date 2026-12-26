---
title: "Закрыть слепые зоны E2E, починить тесты Daily/баланса и ускорить npm test"
summary: "105 из 130 меток browser.e2e.mjs (включая Dark Matt и stageEntry) не запускаются в CI, две проверки Daily ложнозелёные, campaign-balance.mjs падает без каталога qa/, кампания флакует, а 31,9k-строчный rules.test.mjs идёт ~2 минуты однопоточно."
category: bug
priority: P1
created: 2026-12-26
files:
  - test/browser.e2e.mjs
  - test/daily.e2e.mjs
  - test/run.e2e.mjs
  - test/e2e-helper.mjs
  - test/rules.test.mjs
  - test/campaign-balance.mjs
  - test/release-balance.mjs
  - package.json
  - .github/workflows/ci.yml
---

**Связь с аудитом:** [docs/audits/2026-12-26-project-audit.md](../audits/2026-12-26-project-audit.md) — `SG-AUD-15`, `SG-AUD-24` (приоритет аудита **P1/P2**, направление D6: достоверная тестовая страховочная сеть перед геймплейными правками и рефакторингом).

**Проблема и доказательства:**
1. В `test/daily.e2e.mjs:238–241` проверки `no_compact` и `single_implement` выполняют `live.legal.includes('compact')` и `live.legal.includes('implement-spec')` на массиве объектов `{ id, ... }`, что всегда возвращает `false` — тесты проходят даже при сломанном запрете.
2. В `test/browser.e2e.mjs` (21 510 строк) **105 из 130** меток (`97,6%` файла), включая модульные `stageEntry` (`test/stage-entry.e2e.mjs`), `releaseMotion` (`test/release.e2e.mjs`) и все 25 блоков с `mode=boss` (Dark Matt), отфильтрованы regex-ом `package.json` и никогда не запускаются. В активном CI нет E2E-проверки босс-арены Dark Matt, отказов `localStorage` (`QuotaExceededError`/`SecurityError` с перезагрузкой) и интерактивного мобильного хода в кампании (`390×844` в `zh`).
3. `test/campaign-balance.mjs:153` безусловно пишет в `../qa/campaign-balance-v3.json` без `mkdirSync`, падая с `ENOENT` на чистом чекауте; ни `campaign-balance.mjs`, ни `release-balance.mjs` не входят в `package.json` и CI.
4. На одном и том же SHA `npm run test:e2e:campaign` прошёл только с 3-й попытки (сбои в `G2 act-one` на `#project-close` и `G5 graphs`), в `ci.yml` `e2e-full` не бегает на PR, Chromium ставится повторно без кэша, а при падении не сохраняются Playwright-трейсы.
5. `test/rules.test.mjs` (31 867 строк, 431 тест) выполняется ~116 с в один поток; в `run.e2e.mjs` и `daily.e2e.mjs` дублируются 66 строк хелперов (включая затирание `img.onload`/`img.onerror`); `test:smoke` и `test:smoke:desktop` дублируют друг друга.

**Ожидаемая польза:** Полное, честное и быстрое покрытие всех 3 режимов + Dark Matt на PR и push без флаков и мёртвого 21-тысячного балласта.

**Область изменений:**
- В скоупе: исправление `daily.e2e.mjs`, перевод `campaign-balance.mjs` в read-only по умолчанию (`--out` в `.tmp/`) и добавление `npm run test:balance`, создание/подключение модульных E2E (`test/boss.e2e.mjs`, `stageEntry`, `localStorage`-сбои, мобильный тап-ход кампании, префикс `/skill-grill/`), вычистка устаревшего мёртвого кода из `browser.e2e.mjs` и явный реестр сьютов, стабилизация `act-one`/`graph`, распараллеливание `e2e-full` с кэшем Playwright и trace-артефактами, разбиение `test/rules.test.mjs` на тематические `test/unit/*.test.mjs`, вынос общих E2E-хелперов в `test/e2e-helper.mjs`, унификация `test:smoke`.
- Вне скоупа: изменение игровых правил (`0005`–`0008`).

**Зависимости:**
- Блокируется: `0001` (координировать правки `.github/workflows/ci.yml`).
- Разблокирует: безопасную разработку `0005`–`0014`.

**Критерии приёмки:**
1. В `test/daily.e2e.mjs` проверки всех 11 модификаторов (включая `no_compact`, `single_implement`, `heavy_logs`, `clear_tax`, `no_subagent`) сверяют `a.id`, с положительным и отрицательным контролем.
2. `npm run test:balance` проходит на чистом дереве без создания неотслеживаемых файлов и подключён к CI.
3. Активный E2E покрывает Dark Matt (`mode=boss`), `stageEntry`, сбой/восстановление `localStorage`, мобильный тап-ход в кампании (`390×844`, `zh`) и работу под префиксом пути `/skill-grill/`; в `browser.e2e.mjs` не остаётся молча отфильтрованных мёртвых сьютов и Telegram-артефактов.
4. `npm run test:e2e:campaign` стабильно проходит 3 прогона подряд локально; в CI включён кэш Playwright, `fail-fast: false` между группами и выгрузка артефактов (trace/screenshot) при падении.
5. `npm test` запускает разбитые `test/unit/*.test.mjs` параллельно с заметным сокращением wall-clock времени относительно базовых ~116 с при сохранении всех 431+ проверок; `test:smoke` является единственным smoke-скриптом.
