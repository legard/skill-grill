/swarm

# Автономная отработка аудита Skill Grill (`docs/backlog/0001`–`0014`)

## Цель
Автономно, поэтапно и полностью закрыть все 14 задач бэклога по итогам аудита (`docs/audits/2026-12-26-project-audit.md` и `docs/backlog/0001-*.md`..`0014-*.md`), доведя **Skill Grill** до состояния профессионального публичного open-source showcase во всех трёх игровых режимах (Ship Week + Dark Matt + Skill Codex, Свободный забег + Овертайм, Гриль дня + Архив + Дуэли).

## Стартовые условия и Git-дисциплина
1. **Проверь стартовую ветку и наличие бэклога:**
   - Файлы аудита и бэклога находятся в ветке `docs/project-audit-2026-12` (если уже вмержены в `main` — стартуй от `main`, иначе создай рабочую ветку `feat/audit-hardening-and-polish` от `docs/project-audit-2026-12` через Orca worktree).
   - **Никогда не правь главный checkout на `main` и не пушь в remotes** (`git push` запрещён, итоговый результат остаётся чистыми атомарными коммитами в рабочей ветке).
   - Сохраняй чистоту корня репозитория — **никаких** `SUMMARY.md`, `TEAMWORK_BRIEF.md` или временных файлов в корне! В Волне 7 удали этот служебный файл `docs/audits/2026-12-26-swarm-prompt.md`, чтобы в публичной истории перед релизом остались только продуктовые артефакты и отчёт аудита.
2. **Операционные решения уже приняты (не останавливаться на уточнениях):**
   - **Живых игроков нет → обратная совместимость не требуется:** миграции сейвов v3/v4/v5, `CAMPAIGN_BACKUP_KEY`, `#migration-notice-bar`, `?duel=`, v1-дуэли, `LEGACY_TROPHY_MIGRATION`, `LEGACY_AUDIO_STORAGE_KEY`, неиспользуемый `style-pack/{engines,recipes,tokens}.mjs` и `pack.json`, а также 23 реэкспорта `scenarios.js` вырезаются без сохранения совместимости (с предварительным переводом живых потребителей `hydrateLegacyMissionInPlace` и `ship_week_v2`).
   - **Гостевые дуэли (`?challenge=`):** жёсткая изоляция через `sessionScope: 'personal' | 'archive' | 'duel' | 'seeded'` — гостевая дуэль не обновляет личные рекорды, историю Daily, `selectedPersona`, Codex и не открывает Лену (допускается только трофей `duel_challenger`).

## Незыблемые инварианты проекта (см. `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/LOCALIZATION.md`)
1. **Zero-build native ES modules:** править `public/` напрямую, без сборщиков и новых runtime-зависимостей. Сохранять `public/play/ga-kernel.js` как classic script (`sourceType: 'script'`, глобал `GAKernel`).
2. **Детерминированное zero-DOM ядро:** все доменные модули (`domain-core.js`, `rules.js`, `scenarios.js`, `run.js`, `daily.js`, `duels.js`, `solver.js`, `codex.js`, `i18n/index.js`, `i18n/plural.js` и все вновь выделяемые `boss.js`, `view-model.js`, `hints.js`, `forecast.js`) обязаны загружаться и работать в Node 22 без DOM; случайность ходов идёт через `GAKernel` (`state._rng`).
3. **Целостность ассетов и рантайма:** при добавлении/переименовании/удалении файлов в `public/` обновлять `REQUIRED_RUNTIME_FILES` / `REQUIRED_LANDING_FILES` в `scripts/preflight.mjs`; при изменении ассетов в `public/play/assets/` пересчитывать `source.sha256` в `public/play/assets/manifest.json`.
4. **Трёхъязычный паритет (`en` / `zh` / `ru`):** 100% паритет ключей, типов, `{placeholder}` и терминов из `test/fixtures/glossary.json` (`Skill Grill` в `en`/`zh`, `Скилл-Гриль` в `ru`, сохранять slash-команды и `收益，但代价` для проклятых/рискованных защит в `zh`).
5. **Запрет ослабления тестов (no reward hacking):** не ослаблять существующие балансовые и регрессионные проверки ради зелёного CI; при осознанной корректировке балансных порогов (`0006`–`0008`) обосновывать новый коридор и подтверждать симуляциями (вайбкодинг и игра без границ обязаны давать `0%` побед во всех режимах).

## Топология роя, модели и владение файлами
- **Загрузи `swarm_pane` перед спавном первых воркеров.**
- **Модели:** оставляй `model` неуказанным (воркеры наследуют флагманскую модель координатора) — **не** понижай кодеров и верификатора на лёгкие модели.
- **Workspaces:** все авторы кода работают в `workspace: "share"` (с обязательным слиянием коммитов в рабочую ветку координатора **до** `kill` воркера); независимый `@verifier` (и опциональный редкий `@monitor` с интервалом 15–20 мин) — в `workspace: "inherit"`.
- **Разделение общих файлов:** внутри одной волны у двух параллельных воркеров не должно быть пересечений по `rules.js`, `main.js`, `scene.css`, `scripts/preflight.mjs` и `public/play/i18n/{en,zh,ru}.json`. Правки `en/zh/ru.json` в многотрековых волнах (Волны 4 и 5) сериализуй через короткий шаг `i18n-integrator` после слияния кодовых веток, чтобы исключить JSON-конфликты.

## План из 7 волн (строго по графу зависимостей `docs/backlog/0001..0014`)

Перед запуском каждой задачи воркер **обязан полностью прочитать** соответствующий файл `docs/backlog/NNNN-*.md` и связанные карточки `SG-AUD-XX` в `docs/audits/2026-12-26-project-audit.md`.

### Волна 1 — Релизный гейт и тестовая сеть
- **`ci-preflight-dev`** → `docs/backlog/0001-ci-deploy-gate-preflight-sha256.md` + удаление `SUMMARY.md` и `TEAMWORK_BRIEF.md` (владеет `.github/workflows/*`, `scripts/preflight.mjs`, unit-тестом preflight).
- **`test-safety-dev`** (параллельно) → `docs/backlog/0002-e2e-blind-spots-and-test-speed.md` (владеет `test/*`, `package.json`; правки `.github/workflows/ci.yml` вносит после слияния `0001` либо отдаёт `ci-preflight-dev`).
- → Слияние → **Волновой гейт `@verifier`** (в т.ч. негативные тесты SHA-256, `npm run test:balance`, 3 прогона `test:e2e:campaign`, Dark Matt E2E).

### Волна 2 — Zero-BC зачистка и размыкание циклов ESM
- **`legacy-cleaner`** → `docs/backlog/0011-zero-bc-legacy-cleanup-esm-cycles.md` (0 циклов ESM, удаление >750L миграций v3/v4/v5, `?duel=`, `style-pack/*.mjs`, сервис-локатора `duels.js`, русских копий в JS, с переводом `hydrateLegacyMissionInPlace` и `ship_week_v2`; `storageSaveWarning` не удалять).
- → Слияние → **Волновой гейт `@verifier`** (0 циклов импортов, `npm run check`, `npm run test:e2e`).

### Волна 3 — Стабильность состояния, логика и безопасность периметра
- **`stability-dev`** → `docs/backlog/0005-persistence-isolation-deadline-forecast-fixes.md` (владеет `rules.js`, `run.js`, `daily.js`, `codex.js`, `main.js`, `modes-modal-ui.js`, `end-modal-ui.js`).
- **`security-dev`** (параллельно по непересекающимся файлам, с финализацией 3 экранирований `main.js` после слияния `stability-dev`) → `docs/backlog/0004-client-security-csp-duels-validation.md` (CSP в `public/index.html` и `public/play/index.html`, `duels.js`, `guide.js`, `scripts/dev-server.mjs`, whitelist `data-i18n-html` в `scripts/preflight.mjs`).
- → Слияние → **Волновой гейт `@verifier`** (двухвкладочные тесты, `QuotaExceededError`, изоляция гостевых дуэлей, CSP 0 нарушений, негативные тесты `duels.js`).

### Волна 4 — Геймдизайн, баланс и удержание по 3 режимам
- Выполнять последовательно по общим `rules.js`/`solver.js`/`end-modal-ui.js` (либо с параллельной разработкой автономных модулей и последовательной интеграцией):
  1. **`campaign-dev`** → `docs/backlog/0006-ship-week-replay-pacing-boss-codex.md` (повтор Ship Week с демо, сложность Актов 2–3, сжатие демо, Dark Matt, Кодекс).
  2. **`run-balance-dev`** → `docs/backlog/0007-run-overtime-ranks-balance-personas.md` (фиксация ранга 5-дневки/дуэлей в Овертайме, значимость веток и `/retro`, `spare_4h` `seed=179`, проклятия, хаки Дениса, 4 персоны, OT6+).
  3. **`daily-duels-dev`** → `docs/backlog/0008-daily-scoring-hints-archive-duels.md` (фикс L2 `/clear` на 365 датах, прозрачный финал Daily/Run, порог S, открытый Архив + полночь, Wordle + `?challenge=` + PNG).
  4. **`i18n-integrator`** (короткий сериализованный проход) → синхронизация `public/play/i18n/{en,zh,ru}.json` и глоссария.
- → Слияние → **Волновой гейт `@verifier`** (полные многосидовые симуляции всех 3 режимов, 365 дат Daily, `npm run test:balance`, `npm run check`, `npm run test:e2e`).

### Волна 5 — Мобильный UX, быстрый старт, a11y, аудио и живая локализация
- **`ux-a11y-dev`** → `docs/backlog/0009-mobile-ux-a11y-audio-i18n-polish.md` (`390×844` Daily бейджи, `#mobile-confirm-dock`, тач-цели `>= 28–36 px`, фокус `#workshop`, контрасты `>= 4.5:1`, хоткеи `e.code`/`M`/`？`/`isComposing`, `aria-live`, `AudioContext` при mute, гонка языков, `formatRub`, Canvas-жетон).
- **`perf-coldstart-dev`** (после слияния `main.js`/`index.html` от `ux-a11y-dev`, либо с чётким разделением: `landing.js`/`landing-i18n` + `codex.js` `O(N²)` параллельно, затем `public/play/index.html`/`main.js`) → `docs/backlog/0010-cold-start-and-runtime-performance.md`.
- **`i18n-integrator`** (если затронуты переводы).
- → Слияние → **Волновой гейт `@verifier`** (Playwright замеры `1280×800` и `390×844` по EN/ZH/RU: вес лендинга, ленивые картинки `/play/`, 0 пересечений на картах, контраст, `AudioContext`, `0 px` overflow).

### Волна 6 — Архитектурная декомпозиция монолитов (поведение 1-в-1)
- **`core-architect`** → `docs/backlog/0012-decompose-rules-codex-scenarios.md` (`boss.js`, `view-model.js`, `hints.js`, `forecast.js`, `sound-themes.js`, `applyAction`, удаление `activeKernelTools`, дедупликация Mulberry32).
- **`css-architect`** (параллельно, 0 пересечений файлов!) → `docs/backlog/0014-consolidate-and-split-scene-css.md` (консолидация `scene.css`, коллизия `.archive-day-pill`, разбивка на 5–6 тематических CSS).
- После их слияния → **`ui-architect`** → `docs/backlog/0013-decompose-main-and-ui-contracts.md` (`storage.js`, `disclosures.js`, `board-ui.js`, `modals-ui.js`, `fx-bridge.js`, единый путь хода UI/`__GA__`, сужение `ctx` в `modes-modal-ui`/`end-modal-ui`/`run-map-ui`).
- → Слияние → **Волновой гейт `@verifier`** (0 циклов, все новые файлы в `preflight.mjs`, `npm run check`, `npm run test:e2e`, `npm run test:balance`, визуальная сверка скриншотов до/после).

### Волна 7 — Финальная OSS-витрина, ESLint `--max-warnings=0`, медиа и сквозная приёмка
- **`oss-polish-dev`** → `docs/backlog/0003-oss-hygiene-docs-eslint-media.md` (ESLint zero-DOM/browser split + `--max-warnings=0`, `BUILD_ID` ↔ `package.json`, `Node >=22.13.0`, обновление `README*.md`, `docs/ARCHITECTURE.md`, `docs/LOCALIZATION.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `AGENTS.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `docs/agents/domain.md`, пересъёмка и сжатие `docs/media/*` и `public/social-preview.png` `<= 300 KB`, флаг `--check` для `capture-roguelite-screenshots.mjs`).
- Обновить статус закрытых находок в `docs/audits/2026-12-26-project-audit.md`, удалить закрытые файлы из `docs/backlog/` и удалить этот служебный `docs/audits/2026-12-26-swarm-prompt.md` после приёмки.

## Обязательный двухступенчатый гейт после каждой волны (`@verifier` с правом вето)
1. **Детерминированный гейт:**
   - `npm run lint` (0 errors; после Волны 7 — `--max-warnings=0`)
   - `npm run preflight` (100% реальных SHA-256, ссылок, i18n и глоссария)
   - `npm test` (все unit- и симуляционные тесты)
   - `npm run test:balance` (начиная с Волны 1)
   - `npm run test:e2e` (все группы Campaign + Run + Daily + Boss)
   - На Волнах 4, 5, 6, 7: `node scripts/capture-roguelite-screenshots.mjs --out .tmp/visual-audit/w<N> --check` (`0` console errors, `0` page errors, `0` broken images, `0 px` horizontal overflow на всех 36 EN/ZH/RU desktop+mobile кадрах).
2. **Независимое ревью кода и критериев приёмки:**
   - `@verifier` (отдельный агент, не автор кода) сверяет `git diff` с каждым критерием приёмки из `docs/backlog/NNNN-*.md` и всеми инвариантами `AGENTS.md`.
   - Если замечания к одному новому механизму повторяются 2 раунда подряд — остановись, упрости архитектуру вместо очередного патча.
   - При любом неподтверждённом дефекте или регрессии волна не закрывается до исправления и повторной проверки.

## Финальный отчёт пользователю (на русском языке)
После прохождения Волны 7 и финального сквозного прогона на последнем коммите представь краткий отчёт:
- таблица выполненных задач `0001`–`0014` и закрытых находок `SG-AUD-01`–`SG-AUD-29` со ссылками на коммиты;
- итоговые замеры до/после (вес лендинга и `/play/`, время `npm test`, покрытие E2E, число предупреждений ESLint, размеры `rules.js`/`main.js`/`scene.css`, ключевые балансные коридоры 3 режимов);
- подтверждение, что `main` не тронут, пушей нет, корень чист от временных файлов, и ветка готова к ревью и созданию PR.
