---
title: "Связать деплой GitHub Pages с CI и починить проверку SHA-256 в preflight"
summary: "deploy.yml публикует GitHub Pages параллельно с CI без unit/E2E-тестов и выдаёт права pages/id-token джобу с npm ci, а scripts/preflight.mjs пропускает все 122 проверки SHA-256 из-за чтения entry.sha256 вместо entry.source.sha256."
category: bug
priority: P1
created: 2026-12-26
files:
  - .github/workflows/ci.yml
  - .github/workflows/deploy.yml
  - scripts/preflight.mjs
  - public/play/assets/manifest.json
---

**Связь с аудитом:** [docs/audits/2026-12-26-project-audit.md](../audits/2026-12-26-project-audit.md) — `SG-AUD-01`, `SG-AUD-02`, часть `SG-AUD-23` (приоритет аудита **P0**, направление D6/D4: блокер доверия к релизному конвейеру до любых последующих изменений и публичного распространения).

**Проблема и доказательства:**
1. `.github/workflows/deploy.yml:3–12, 35–53` стартует на `push` в `main` параллельно с `.github/workflows/ci.yml` и перед публикацией `public/` запускает только `npm run lint && node scripts/preflight.mjs --no-browser` (без 431 unit-теста и E2E). Ручной `workflow_dispatch` также позволяет выкатить непроверенный коммит.
2. Права `pages: write` и `id-token: write` заданы на уровне всего `deploy.yml` и достаются джобу `preflight`, выполняющему `npm ci`; в `ci.yml` блок `permissions:` отсутствует полностью. Все 8 вызовов `actions/*` в обоих workflow ссылаются на мутабельные major-теги (`@v7`/`@v5`) вместо commit SHA.
3. `scripts/preflight.mjs:476` проверяет `if (entry.sha256)`, хотя все 122 записи в `public/play/assets/manifest.json` хранят хеш в `entry.source.sha256`. В итоге `crypto.createHash` вызывается **0 раз**, но preflight печатает `asset manifest verified (122/122 files, SHA-256 OK)`.
4. `scripts/preflight.mjs` не проверяет обратное соответствие «диск → манифест» (лишние неучтённые файлы в `public/play/assets/`), локальные относительные ссылки в `public/index.html`, `public/play/index.html` и `*.css`, а также не покрыт unit-тестами.

**Ожидаемая польза:** Сломанный код, повреждённый ассет, битая ссылка или неучтённый файл гарантированно блокируют публикацию на GitHub Pages; минимизируется риск supply-chain в GitHub Actions.

**Область изменений:**
- В скоупе: оркестрация `ci.yml` / `deploy.yml` (единый пайплайн или строгий `workflow_run` с привязкой к проверенному SHA), `permissions`, SHA-пиннинг Actions (совместимый с `.github/dependabot.yml`), ремонт и расширение `scripts/preflight.mjs` + негативные unit-тесты на `runPreflight()`.
- Вне скоупа: рефакторинг E2E-сьютов (`0002`), проверка белого списка тегов `data-i18n-html` (`0004`, может быть добавлена сюда или в `0004`).

**Зависимости:**
- Блокируется: нет (Волна 1).
- Разблокирует: `0002`, `0003`, `0004`, `0010`, `0011` (служит надёжным релизным и статическим гейтом для всех волн).

**Критерии приёмки:**
1. Намеренно сломанный unit-тест или обязательный E2E останавливает публикацию Pages и не загружает новый Pages-артефакт; отдельный путь публикации в обход тестов отсутствует.
2. В `ci.yml` и на джобе сборки/проверки `deploy` заданы права только `contents: read`; `pages: write` и `id-token: write` выданы исключительно джобу публикации; все `uses: actions/*` закреплены на 40-символьных commit SHA.
3. `runPreflight({ skipBrowser: true })` реально вычисляет SHA-256 для всех записей манифеста (`source.sha256` обязателен, 64 hex), падает при несовпадении хеша, отсутствии хеша, дубликате пути, лишнем неучтённом файле в `public/play/assets/` и битой локальной ссылке в HTML/CSS.
4. Добавлены автоматические негативные тесты `runPreflight`, проходящие в `npm test`.
