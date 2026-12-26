---
title: "Устранить потерю сохранений, изолировать гостевые дуэли и починить дедлайны/прогнозы"
summary: "Устаревшая вкладка, рестарт ?seed= и QuotaExceededError на финише теряют прогресс, гостевые дуэли протекают в личный профиль и открывают Лену, битые поля localStorage валят игру, а buildDeadline(), кэш codex.js, hack_skip_tests и glass_cannon_tdd содержат логические баги."
category: bug
priority: P1
created: 2026-12-26
files:
  - public/play/main.js
  - public/play/modes-modal-ui.js
  - public/play/end-modal-ui.js
  - public/play/rules.js
  - public/play/run.js
  - public/play/daily.js
  - public/play/codex.js
---

**Связь с аудитом:** [docs/audits/2026-12-26-project-audit.md](../audits/2026-12-26-project-audit.md) — `SG-AUD-10`, `SG-AUD-11`, `SG-AUD-12`, часть `SG-AUD-08` (`hack_skip_tests`), часть `SG-AUD-29` (приоритет аудита **P1**, направление D2: базовая стабильность всех 3 режимов и целостность состояния).

**Проблема и доказательства:**
1. **Потеря прогресса (`SG-AUD-10`):**
   - В устаревшей вкладке B (`#stale-session-reload-btn`) клик `L → new-run` / `new-daily` без подтверждения перезаписывает более свежую партию вкладки A (`rev=4 → rev=1`, `modes-modal-ui.js:91–122`).
   - В кампании, открытой по `?mode=campaign&seed=123`, поражение на 1-м этапе и `#restart` молча стирают личный слот `skill-grill-campaign-v3` (`main.js:3450–3516`).
   - При `QuotaExceededError` на записи `skill-grill-daily-history-v1` (или рекорда Run) `saveJson` возвращает `false`, который игнорируется, а рабочий слот завершённой партии удаляется — победа теряется навсегда (`main.js:6492–6507, 2871–2884`).
   - Флаг `storageSaveWarning` (`main.js:1730`) выставляется в 13 местах, но нигде не читается → спам тостов на каждом ходе при отказе хранилища и молчаливая потеря несохранённых ходов при смене режима; синтаксически битый JSON в `loadJson` возвращает `null` и не очищается.
2. **Утечка гостевых сессий и падения на битом `localStorage` (`SG-AUD-11`):**
   - Гостевые `?challenge=` и `?seed=` пишут в `RUN_RECORD_KEY`, `DAILY_HISTORY_KEY`, `META_KEY` (`selectedPersona`, `run_winner` → навсегда открывают Лену) и `CODEX_SEEN_KEY` (`main.js:3220, 6450–6556`, `modes-modal-ui.js:326`). По согласованному решению пользователя гостевая дуэль должна выдавать только трофей `duel_challenger` (перенести из рендера `end-modal-ui.js:1288` в обработчик исхода).
   - `skill-grill-meta-v1 = {"clearedStages":[{"toString":null}]}` роняет бут всех режимов; `state.future[0] = null` и `state.mission.midEventsFired = null` проходят загрузку и падают на следующем переходе; `e.key === null` (`localStorage.clear()` в другой вкладке) не очищает in-memory прогресс и воскрешает его на следующем клике; `Retry` принимает отсутствующий или чужой `levelEntrySnapshot`, а `retryCurrentStage()` сбрасывает `runHintsUsed`.
3. **Логические баги правил и прогнозов (`SG-AUD-12`, `D2-A-03`, `D2-A-11`, `D2-A-12`, `D2-C-19`, `D2-C-20`):**
   - `buildDeadline()` (`rules.js:4494`) игнорирует Daily `no_subagent` (скрывает фатальность `review_fix`) и не рассматривает `compact` при `clear_tax` (ложный `fatal=true` на `2026-02-12`).
   - `codex.js:1053, 1244, 1303` теряет `target` у `/handoff` (на Stage 4 `32k` вместо `56k`), не включает `project.checkoutSample` в ключ кэша (старый бейдж после выбора образца на S1→S2), а `_forecastNoRng` скрывает гарантированную бомбу `hack_make_pretty` (`finalPrettyJargon`).
   - `hack_skip_tests` (`rules.js:8095–8099`) немедленно увеличивает `trail.unresolvedDebt`, из-за чего налог `+6k` и риск долга на текущем этапе не снимаются (а при прошлом `archDebtCleared` новый долг исчезает).
   - `glass_cannon_tdd` (`rules.js:2515, 2536`) режет `−12%` только у `specRisk`, не действуя на риск Standards/долга (а у `/diagnose` в roguelite риск всегда `0%`).
   - Мелкие баги: `handoff_relay`/`blitz_grill`/`subagent_pool` при `freeActionsCap = 0` на OT6+; устаревший дефолт `totalRetroCount = 15` в `run.js:822`; `buildDailyArchiveEntries('1970-01-01')` падает в `Date.now()` (`daily.js:244`); загрузка на карте Run меняет `hoursLimit: 0 → 1`; после общего сброса вторая вкладка блокирует 1-й ход.

**Ожидаемая польза:** Игрок не может случайно потерять прогресс или испортить профиль чужой ссылкой, а числа прогнозов, дедлайнов и эффектов апгрейдов/хаков честно соответствуют исполнению.

**Область изменений:**
- В скоупе: все перечисленные дефекты стабильности, `sessionScope: 'personal' | 'archive' | 'duel' | 'seeded'`, строгая валидация актуального формата сохранений, исправления `buildDeadline()`, `codex.js`, `hack_skip_tests`, `glass_cannon_tdd`, `daily.js`, `run.js` + регрессионные unit/E2E-тесты.
- Вне скоупа: геймдизайнерский ребаланс персон/проклятий/порогов (`0006`–`0008`), CSP (`0004`), архитектурная разбивка `rules.js`/`main.js` (`0012`–`0013`).

**Зависимости:**
- Блокируется: `0011` (удаление старых миграций v3/v4/v5 упрощает чистую валидацию текущего формата) и `0002` (для регрессионных тестов).
- Разблокирует: `0006`, `0007`, `0008`, `0012`, `0013`.

**Критерии приёмки:**
1. В двухвкладочном Chromium-тесте устаревшая вкладка не может перезаписать более свежий Run/Daily без явного подтверждения; рестарт `?mode=campaign&seed=123` не трогает личный слот кампании; при `QuotaExceededError` на записи истории завершённый слот не удаляется и показывается однократное уведомление без спама.
2. Гостевая `?challenge=`-дуэль (в т.ч. с заблокированной Леной или несовместимым `ruleset`) и `?seed=`-партия не меняют `RUN_RECORD_KEY`, `DAILY_HISTORY_KEY`, `selectedPersona`, `CODEX_SEEN_KEY` и не разблокируют Лену; для совместимой дуэли допускается только `duel_challenger`.
3. Подстановка `{"clearedStages":[{"toString":null}]}`, `future[0]=null`, `midEventsFired=null`, синтаксически битого JSON и подменённого `levelEntrySnapshot` не роняет загрузку и переходы; `e.key === null` очищает все in-memory коллекции прогресса.
4. Регрессионные тесты подтверждают: `buildDeadline()` учитывает `no_subagent` и `compact` (`2026-02-12`), `codex.js` учитывает `target` (`/handoff`), `checkoutSample` и гарантированную бомбу `hack_make_pretty`, `hack_skip_tests` снимает налог долга на текущем этапе и переносит его при закрытии, `glass_cannon_tdd` снижает общий риск (и описание согласовано для `/diagnose`), а краевые случаи OT6+, `1970-01-01`, `totalRetroCount` и карты Run исправлены.
