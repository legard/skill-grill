---
title: "Очистить OSS-витрину, синхронизировать документацию, медиа и ужесточить ESLint"
summary: "В корне закоммичены рабочие файлы роя PR #10, вся публичная документация и диагностическая версия 0.3.0-rc отстают от кода, ESLint разрешает Node-глобалы в браузере с 37 warning'ами, а docs/media весит 5,87 MB без показа Run/Daily."
category: other
priority: P1
created: 2026-12-26
files:
  - SUMMARY.md
  - TEAMWORK_BRIEF.md
  - README.md
  - README.ru.md
  - README.zh-CN.md
  - docs/ARCHITECTURE.md
  - docs/LOCALIZATION.md
  - docs/agents/domain.md
  - CHANGELOG.md
  - CONTRIBUTING.md
  - AGENTS.md
  - SECURITY.md
  - CODE_OF_CONDUCT.md
  - eslint.config.mjs
  - package.json
  - public/play/main.js
  - test/release.e2e.mjs
  - scripts/capture-roguelite-screenshots.mjs
  - scripts/build-cover.mjs
  - docs/media/
  - public/social-preview.png
---

**Связь с аудитом:** [docs/audits/2026-12-26-project-audit.md](../audits/2026-12-26-project-audit.md) — `SG-AUD-03`, `SG-AUD-23` (приоритет аудита **P0/P2**, направление D6/D4: готовность репозитория к публичному распространению как профессионального OSS showcase).

**Проблема и доказательства:**
1. В корне лежат внутренние файлы роя PR #10 (`SUMMARY.md`, `TEAMWORK_BRIEF.md`) со ссылками на `.tmp/visual-audit/...`, устаревшими SHA и ошибочными цифрами (заявлен вес ассетов `2 246,8 KB` при реальных `4 625,7 KB`).
2. `README.md`, `README.ru.md`, `README.zh-CN.md`, `docs/ARCHITECTURE.md`, `docs/LOCALIZATION.md`, `CHANGELOG.md`, `CONTRIBUTING.md` и `AGENTS.md` устарели (412 вместо 431+ тестов, 106/113 вместо актуальных ассетов, отсутствуют модули PR #10 и последующего рефакторинга). `docs/agents/domain.md` содержит шаблонные примеры `event-sourced-orders`/`postgres`.
3. `public/play/main.js:12789` хардкодит `BUILD_ID = '0.3.0-rc.20261216.2'` (при `package.json` `1.0.0`), а `test/release.e2e.mjs:241–255` проверяет старый префикс. `package.json` указывает `engines.node >=22.0.0`, хотя 10 пакетов lockfile (включая `eslint`) требуют `>=22.13.0`.
4. `eslint.config.mjs:38–41` разрешает `globals.node` во всех `public/**/*.js`, пропускает `.mjs`, не ограничивает 37 предупреждений (`--max-warnings=0`) и не защищает zero-DOM ядро от браузерных глобалов.
5. `SECURITY.md` не содержит разделов Supported Versions, In/Out-of-Scope и запасного приватного контакта; `CODE_OF_CONDUCT.md:27` направляет этические жалобы в Security Advisories.
6. `docs/media/` весит `5,87 MB` (3,53 MB `gameplay.gif` + дубль обложки 635 KB `docs/media/cover.png` = `public/social-preview.png`) и не показывает Run/Daily; `scripts/capture-roguelite-screenshots.mjs` не возвращает ненулевой код при ошибках/overflow.

**Ожидаемая польза:** Чистый, достоверный и быстрый при клонировании OSS-репозиторий без внутренних артефактов, с честной версией, строгим линтером и актуальной витриной всех 3 режимов.

**Область изменений:**
- В скоупе: удаление `SUMMARY.md` и `TEAMWORK_BRIEF.md`; актуализация всей документации, `CHANGELOG.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `docs/agents/domain.md` и шаблонов Issues/PR; единый источник версии (`BUILD_ID` ↔ `package.json`) и `engines.node >=22.13.0`; ужесточение `eslint.config.mjs` (разделение zero-DOM ядра, браузера и Node-скриптов, точечные `Buffer`/`process` только там, где нужны, `--max-warnings=0`); оптимизация `public/social-preview.png` и `docs/media/*` (без поломки OG-пути) + пересъёмка витрины с Run/Daily; флаг `--check` для `scripts/capture-roguelite-screenshots.mjs`.
- Вне скоупа: функциональные правки геймплея (`0006`–`0008`).

**Зависимости:**
- Блокируется: финальный проход по документации, скриншотам и `--max-warnings=0` должен идти в финальной волне после `0001`–`0014`, чтобы цифры, дерево модулей и медиа отражали итоговое состояние. Удаление `SUMMARY.md`/`TEAMWORK_BRIEF.md` и первичное ужесточение `eslint.config.mjs` можно выполнить уже в Волне 1.

**Критерии приёмки:**
1. В корне репозитория отсутствуют `SUMMARY.md` и `TEAMWORK_BRIEF.md`; в отслеживаемых файлах нет ссылок на `.tmp/` или `design/*.json`.
2. `npm run lint` проходит с `--max-warnings=0` (0 errors, 0 warnings); пробное использование `process`/`require`/`document` в zero-DOM модулях ядра падает на линте.
3. Все три README, `docs/ARCHITECTURE.md`, `docs/LOCALIZATION.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `AGENTS.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md` и `docs/agents/domain.md` соответствуют фактическому дереву файлов, командам, версиям (`Node >=22.13.0`) и текущим метрикам.
4. Скопированная диагностика (`#copy-diagnostics`) содержит актуальную версию проекта, синхронизированную с `package.json`, что закреплено тестом.
5. `public/social-preview.png` сжат до `<= 300 KB` (OG-ссылки рабочие), `docs/media/gameplay.gif` и скриншоты витрины обновлены с показом Run/Daily и оптимизированы по весу; `node scripts/capture-roguelite-screenshots.mjs --check` завершается с кодом 0 при нуле ошибок/overflow и ненулевым при дефектах.
