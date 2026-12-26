---
title: "Внедрить CSP, закрыть localStorage-XSS и ужесточить валидацию дуэлей и dev-server"
summary: "В HTML нет CSP несмотря на отсутствие inline-скриптов, 3 поля из localStorage попадают в innerHTML без экранирования, парсер дуэлей пропускает Infinity/BiDi/неограниченную длину и невалидный modifierId, а dev-server не проверяет realpath."
category: bug
priority: P2
created: 2026-12-26
files:
  - public/index.html
  - public/play/index.html
  - public/play/main.js
  - public/play/guide.js
  - public/play/duels.js
  - scripts/preflight.mjs
  - scripts/dev-server.mjs
---

**Связь с аудитом:** [docs/audits/2026-12-26-project-audit.md](../audits/2026-12-26-project-audit.md) — `SG-AUD-18`, часть `SG-AUD-23` (приоритет аудита **P2**, направление D4: защита клиентского периметра перед публичным распространением `?challenge=`-ссылок на общем origin `legard.github.io`).

**Проблема и доказательства:**
1. **Отсутствие CSP:** в `public/index.html` и `public/play/index.html` нет `<meta http-equiv="Content-Security-Policy">`, хотя приложение содержит 0 inline-скриптов, 0 `eval`/`new Function` и 0 внешних runtime-CDN и готово к `script-src 'self'`.
2. **Stored DOM XSS на общем origin `legard.github.io`:** 3 пути из `localStorage` проходят без приведения к числу и попадают в `innerHTML` без экранирования: `public/play/main.js:6968` (`e.forecast.reviewRisk`), `public/play/main.js:7083` (`hoursLeft`/`hoursLimit`) и `public/play/guide.js:336` (`count` из `wayfinderMap`/`ticketsDoneCount`). Дополнительно `escapeHtml` (`main.js:2158`) не экранирует `'`, `Array.from({ length: totalStages / ticketsTotal })` (`main.js:7039, 9806`) не имеет верхнего предела (OOM при битом сейве), а `scripts/preflight.mjs` не валидирует белый список тегов (`<b>`, `<code>`, `<br>` без атрибутов) в 78 игровых ключах `data-i18n-html`.
3. **Уязвимости парсера `?challenge=` (`public/play/duels.js`):**
   - `fromBase64Url` не ограничивает длину входа (1 MB payload принимается).
   - `dayNumber`, `score`, `moves`, `days` пропускают `Infinity` (`1e309` создаёт непобедимую дуэль).
   - `sanitizeDuelNickname` пропускает Unicode BiDi (`\u202E`) и C0-символы, переворачивающие баннер дуэли.
   - `sanitizeDuelModifierId` (`duels.js:94–103`) возвращает невалидную строку в обеих ветках → тихое скрытие баннера/вердикта.
   - `sanitizeDuelRank` пропускает `Z+` вместо `S/A/B/C`.
4. **`scripts/dev-server.mjs`:** не резолвит симлинки через `fs.realpathSync`, отдаёт dotfiles (`/.nojekyll`), не выставляет `X-Content-Type-Options: nosniff` и не вешает `stream.on('error')` на `createReadStream`.

**Ожидаемая польза:** Надёжная защита от XSS, BiDi-спуфинга, поддельных `Infinity`-дуэлей и DoS по ссылкам перед публичным распространением.

**Область изменений:**
- В скоупе: CSP `<meta>` на обеих страницах (с проверкой загрузки, смены языка, PNG-экспорта через `blob:` и E2E), экранирование всех 3 точек + `'` в `escapeHtml` + верхние лимиты числовых/массивных полей при загрузке `localStorage`, whitelist тегов `data-i18n-html` в `preflight.mjs`, строгая схема `duels.js` (`v: 2`, `ruleset: 2`, длина `<= 1024..2048`, `Number.isSafeInteger` + диапазоны, удаление `[\p{Cc}\p{Cf}]` и `<bdi>` в UI, строгие `rank` и `modifierId`), укрепление `scripts/dev-server.mjs`.
- Вне скоупа: бизнес-правила изоляции сессий (`0005`), изменение геймплея дуэлей (`0008`).

**Зависимости:**
- Блокируется: `0001` (изменения `preflight.mjs`), `0011` (удаление v1-дуэлей и `?duel=` упрощает валидацию `duels.js`).
- Координировать с: `0005` по правкам `main.js` и `duels.js`.

**Критерии приёмки:**
1. Обе HTML-страницы содержат `<meta http-equiv="Content-Security-Policy">` с `script-src 'self'`, `object-src 'none'`, `form-action 'none'`; все E2E и экспорт Release Pass PNG проходят с 0 CSP-нарушений в консоли.
2. Попытка подставить HTML-строку в `reviewRisk`, `hoursLeft`, `hoursLimit`, `wayfinderMap`, `ticketsDoneCount` или гигантские `totalStages`/`ticketsTotal` через `localStorage` безопасно нормализуется/экранируется (покрыто тестом).
3. `preflight.mjs` проверяет все ключи `data-i18n-html` во всех 3 локалях на допустимость только `<b>`, `<code>`, `<br>` без атрибутов.
4. `decodeDuelPayload` отклоняет payload > лимита длины, невалидный `modifierId`/`rank`, не-конечные или внедиапазонные числа (`Infinity`, `1e309`), а `nickname` очищен от `[\p{Cc}\p{Cf}]` и изолирован в `<bdi>` (покрыто unit-тестами).
5. `scripts/dev-server.mjs` проверяет `realpathSync`, отклоняет dotfiles, отдаёт `X-Content-Type-Options: nosniff` и обрабатывает `stream.on('error')`.
