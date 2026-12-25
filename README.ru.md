<div align="center">

[English](README.md) | [简体中文](README.zh-CN.md) | **Русский**

# Скилл-Гриль (Skill Grill)

**Практика [`mattpocock/skills`](https://github.com/mattpocock/skills). До релиза пять дней.**

Независимая неофициальная браузерная карточная стратегия для практики инженерного процесса Мэтта Покока. До пятницы нужно запустить оплату в два клика и не дать вашему ИИ-агенту провалиться в **Зону тупняка**.

[![Играть](https://img.shields.io/badge/%D0%98%D0%B3%D1%80%D0%B0%D1%82%D1%8C-GitHub_Pages-842950?style=for-the-badge)](https://legard.github.io/skill-grill/?lang=ru)
[![Skills](https://img.shields.io/badge/Practice-mattpocock%2Fskills-2b1c3d?style=for-the-badge)](https://github.com/mattpocock/skills)

[![CI](https://github.com/legard/skill-grill/actions/workflows/ci.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/legard/skill-grill/actions/workflows/deploy.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ffe174.svg)](LICENSE)

<img src="docs/media/cover.png" alt="Обложка Скилл-Гриля" width="820">

</div>

---

Игра запускается прямо в браузере без установки, регистрации и бэкенда. Прогресс сохраняется локально, язык определяется автоматически по браузеру, а в шапке работает живой переключатель **`EN / 中文 / RU`** без сброса партии.

**[Открыть Скилл-Гриль →](https://legard.github.io/skill-grill/?lang=ru)**

<p align="center">
  <img src="docs/media/gameplay.gif" alt="Геймплей Скилл-Гриля" width="820">
</p>

## Как это устроено

Вы — техлид, который должен к пятнице выкатить оплату подписки в два клика вместе с **Ботом** (вашим ИИ-агентом).

Покупатель вводит второй купон: он заменяет первый или складывается с ним? Если **Стек** Бота переполнится выше **145k токенов** (**Зона тупняка**), агент забудет принятые решения и запустит **Тактический торнадо** — хаотичный рефакторинг, который ломает сборку перед релизом.

Каждый ход тратит рабочие часы и нагружает контекст. Фиксируйте принятые решения в **Файлах репо**, режьте реализацию на **сквозные тикеты**, очищайте или сжимайте контекст между **Дневной** (планирование) и **Ночной сменами** (сборка) и вовремя выбирайте между быстрым прототипом и прямой реализацией.

## Какие скиллы вы тренируете (`mattpocock/skills`)

**Кодекс скиллов (25 карт)** включает **20 инженерных скиллов** из [`mattpocock/skills`](https://github.com/mattpocock/skills) и **5 приёмов управления границами контекста**:

| Группа | Карты в игре |
|---|---|
| **Планирование и проработка (8)** | `/setup-matt-pocock-skills`, `/grill-with-docs`, `/grill-me`, `/prototype`, `/to-spec`, `/to-tickets`, `/wayfinder`, `/to-questionnaire` |
| **Сборка и релиз (6)** | `/implement`, `/implement-spec`, `/tdd`, `/code-review`, `/pr`, `/retro` |
| **Диагностика и техдолг (6)** | `/triage`, `/diagnosing-bugs`, `/improve-codebase-architecture`, `/research`, `/wizard`, `/wait-what` |
| **Границы контекста (5)** | `Continue`, `/clear`, `/handoff`, `Subagent`, `/compact` |

> Хотите использовать эти скиллы в своём репозитории? Установите их из [`mattpocock/skills`](https://github.com/mattpocock/skills):
>
> ```bash
> npx skills@latest add mattpocock/skills
> ```

## Режимы игры

| Режим | Что внутри | Прямая ссылка |
|---|---|---|
| **Неделя до прода** | Сюжетная кампания из 3 актов и 10 этапов с досье недели, офисными сценами и интерактивными практикумами. | [Начать кампанию →](https://legard.github.io/skill-grill/play/?mode=campaign&lang=ru) |
| **Свободный забег + Овертайм** | 5-дневный ветвящийся рогалик со случайными инцидентами, постоянными правилами-страховками (включая рискованные компромиссы), допзадачами от продакта, обходными путями коллег и бесконечным Овертаймом. | [Начать забег →](https://legard.github.io/skill-grill/play/?mode=run&lang=ru) |
| **Гриль дня** | Детерминированный вызов из 2 этапов по дате `YYYY-MM-DD` со сменными модификаторами, серией побед и карточкой результата без спойлеров. | [Открыть Гриль дня →](https://legard.github.io/skill-grill/play/?mode=daily&lang=ru) |
| **Кодекс скиллов** | Интерактивный справочник по всем 20 скиллам и 5 границам контекста. | [Открыть Кодекс →](https://legard.github.io/skill-grill/play/?codex=1&lang=ru) |
| **Тёмный Мэтт · Автор Правил** | Открываемая 2-фазная босс-арена, где атаки контрятся чистыми границами фаз. | Открывается в игре |

## Скриншоты

<table>
  <tr>
    <td><img src="docs/media/05-table-ru.png" alt="Основной стол Скилл-Гриля на русском"><br><sub>Неделя до прода: Стек, Файлы репо и рука карт</sub></td>
    <td><img src="docs/media/02-dossier-en.png" alt="Досье этапа"><br><sub>Досье этапа: команда, блокеры и чек-лист готовности</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/03-codex-en.png" alt="Кодекс скиллов"><br><sub>Кодекс скиллов: все 20 скиллов и 5 границ контекста</sub></td>
    <td><img src="docs/media/04-table-zh.png" alt="Китайская локализация Скилл-Гриля"><br><sub>Живое переключение между EN, 简体中文 и RU</sub></td>
  </tr>
</table>

## Локальный запуск и разработка

Требуется **Node.js 22.x** (`>=22.0.0 <23.0.0`).

```bash
git clone https://github.com/legard/skill-grill.git
cd skill-grill
npm ci
npm run dev
```

Откройте `http://127.0.0.1:4173/`. Игра работает на чистых ES-модулях без сборщика (`public/`), поэтому правки видны сразу после обновления страницы.

### Проверки

```bash
# Установите Playwright Chromium один раз перед браузерными тестами
npx playwright install chromium

npm run check          # Запускает lint, preflight, unit-тесты и E2E smoke
```

Либо запускайте проверки по отдельности:

```bash
npm run lint           # Проверка ESLint
npm run preflight      # Node 22, синтаксис, SHA-256 ассетов и паритет EN/ZH/RU
npm test               # 412 детерминированных unit-тестов правил, баланса, аудио, VFX и i18n
npm run test:smoke     # Playwright smoke для EN, ZH и RU (десктоп + мобильный CJK)
npm run test:e2e       # Полный набор браузерных E2E-тестов
```

## Документация

- [Архитектура и детерминированное ядро (EN)](docs/ARCHITECTURE.md)
- [Гайд по локализации EN / ZH / RU (EN)](docs/LOCALIZATION.md)
- [Как контрибьютить (EN)](CONTRIBUTING.md)
- [История изменений (EN)](CHANGELOG.md)
- [Политика безопасности (EN)](SECURITY.md)

## Атрибуция и дисклеймер

- **Вдохновение:** Скилл-Гриль — независимая неофициальная open-source игра по мотивам инженерного процесса Мэтта Покока и репозитория [mattpocock/skills](https://github.com/mattpocock/skills). Проект не связан с Мэттом Пококом и не является его официальным продуктом. Часы, стоимость в токенах и пороги риска — игровые механики, а не бенчмарк реальных моделей.
- **Шрифты:** встроенные `Oswald`, `Onest` и `JetBrains Mono` распространяются по лицензии **SIL OFL-1.1** (`public/play/assets/style-bold-comic/OFL.txt`).
- **Аудио:** адаптивная музыка и звуковые эффекты синтезируются в браузере через Web Audio API.

## Лицензия

Проект распространяется под лицензией [MIT](LICENSE).
