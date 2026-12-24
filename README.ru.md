<div align="center">

[English](README.md) | [简体中文](README.zh-CN.md) | **Русский**

# Skill Grill (Скилл-Гриль)

**Практика [`mattpocock/skills`](https://github.com/mattpocock/skills). До релиза пять дней.**

Независимая неофициальная браузерная карточная стратегия для практики инженерного пайплайна Мэтта Покока ([`mattpocock/skills`](https://github.com/mattpocock/skills)). До пятницы нужно запустить оплату в два клика и не дать **Стеку** Бота провалиться в **Зону тупняка**.

[![Играть](https://img.shields.io/badge/%D0%98%D0%B3%D1%80%D0%B0%D1%82%D1%8C-GitHub_Pages-842950?style=for-the-badge)](https://legard.github.io/skill-grill/?lang=ru)
[![CI](https://github.com/legard/skill-grill/actions/workflows/ci.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/legard/skill-grill/actions/workflows/deploy.yml/badge.svg)](https://github.com/legard/skill-grill/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ffe174.svg)](LICENSE)

<img src="docs/media/cover.png" alt="Обложка Скилл-Гриля" width="820">

</div>

---

## Играть в браузере

Без установки, регистрации и бэкенда — игра работает локально в браузере, сохраняет прогресс в `localStorage` и поддерживает живое переключение **`EN / 中文 / RU`** прямо посреди партии.

- **Титульная страница:** https://legard.github.io/skill-grill/?lang=ru
- **Неделя до прода (кампания из 10 этапов):** https://legard.github.io/skill-grill/play/?mode=campaign&lang=ru
- **Свободный забег (5-дневный рогалик + Овертайм):** https://legard.github.io/skill-grill/play/?mode=run&lang=ru
- **Гриль дня (общий сид дня):** https://legard.github.io/skill-grill/play/?mode=daily&lang=ru
- **Кодекс скиллов (25 карточек):** https://legard.github.io/skill-grill/play/?codex=1&lang=ru

Параметр `?lang=ru`, `?lang=en` или `?lang=zh` в URL открывает игру сразу на нужном языке.

<p align="center">
  <img src="docs/media/gameplay.gif" alt="Геймплей Скилл-Гриля" width="820">
</p>

## Как это устроено

Покупатель вводит второй купон: он заменяет первый или складывается с ним? Если Бот забудет ваше решение из-за переполнения **Стека** выше **145k токенов**, **Тактический торнадо** разнесёт сборку прямо перед пятничным релизом.

Каждый ход стоит **Часов до релиза** и нагружает контекст. Фиксируйте решения в **Файлах репо**, режьте задачу на **сквозные тикеты**, очищайте или сжимайте контекст на границе **Дневной** и **Ночной смен** и вовремя выбирайте между прототипом и прямой реализацией.

## Какие скиллы вы тренируете (`mattpocock/skills`)

Каждая карточка в **Кодексе скиллов (25 карт)** соответствует скиллу или приёму управления контекстом из [`mattpocock/skills`](https://github.com/mattpocock/skills):

| Группа | Карты в игре |
|---|---|
| **Планирование и форма (8)** | `/setup-matt-pocock-skills`, `/grill-with-docs`, `/grill-me`, `/prototype`, `/to-spec`, `/to-tickets`, `/wayfinder`, `/to-questionnaire` |
| **Сборка и релиз (6)** | `/implement`, `/implement-spec`, `/tdd`, `/code-review`, `/pr`, `/retro` |
| **Диагностика и глубина (6)** | `/triage`, `/diagnosing-bugs`, `/improve-codebase-architecture`, `/research`, `/wizard`, `/wait-what` |
| **Границы контекста (5)** | `Continue`, `/clear`, `/handoff`, `Subagent`, `/compact` |

### Режимы игры

| Режим | Что внутри |
|---|---|
| **Неделя до прода** | Сюжетная кампания из 3 актов и 10 этапов с досье недели, офисными сценами и интерактивными практикумами. |
| **Свободный забег + Овертайм** | 5-дневный ветвящийся рогалик с ЧП на этапе, защитами среды (включая рисковые), капризами Лены, костылями Дениса и бесконечным Овертаймом. |
| **Гриль дня** | Детерминированный забег по дате `YYYY-MM-DD` со сменными модификаторами, серией побед и карточкой результата без спойлеров. |
| **Тёмный Мэтт · Автор Правил** | Секретная 2-фазная босс-арена, где атаки контрятся чистыми границами фаз. |
| **Кодекс скиллов** | Интерактивный справочник по 20 инженерным скиллам и 5 границам фаз. |

## Скриншоты

<table>
  <tr>
    <td><img src="docs/media/01-table-en.png" alt="Основной стол Skill Grill"><br><sub>Основной стол кампании: Стек, Файлы репо и рука карт</sub></td>
    <td><img src="docs/media/02-dossier-en.png" alt="Досье проекта и карта недели"><br><sub>Двухвкладочное досье этапа и карта недели</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/03-codex-en.png" alt="Кодекс скиллов"><br><sub>Кодекс скиллов (20 скиллов + 5 границ фазы)</sub></td>
    <td><img src="docs/media/04-table-zh.png" alt="Китайская локализация Skill Grill"><br><sub>Живое переключение между EN, 简体中文 и RU</sub></td>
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

Откройте `http://127.0.0.1:4173/?lang=ru`. Игра собрана на чистых ES-модулях без сборщика (`public/`), правки видны сразу после обновления страницы.

```bash
npx playwright install chromium

npm run lint                # Проверка ESLint
npm run preflight           # Node 22, синтаксис, SHA-256 ассетов и паритет EN/ZH/RU
npm test                    # 400+ детерминированных unit-тестов правил, баланса, аудио, VFX и i18n
npm run test:smoke:desktop  # Быстрый Playwright smoke для EN, ZH и RU (десктоп + мобильный CJK)
npm run test:e2e            # Полный набор браузерных E2E-тестов
```

## Документация

- [Архитектура и детерминированное ядро (EN)](docs/ARCHITECTURE.md)
- [Гайд по локализации EN / ZH / RU (EN)](docs/LOCALIZATION.md)
- [Как контрибьютить (EN)](CONTRIBUTING.md)
- [История изменений (EN)](CHANGELOG.md)
- [Политика безопасности (EN)](SECURITY.md)

## Атрибуция и дисклеймер

- **Методология:** Skill Grill — независимая неофициальная open-source игра по мотивам инженерного процесса Мэтта Покока и репозитория [mattpocock/skills](https://github.com/mattpocock/skills). Проект не аффилирован с Matt Pocock и не одобрен им. Часы, стоимость в токенах и пороги риска — игровые механики, а не прогноз поведения реальных моделей.
- **Шрифты:** встроенные `Oswald`, `Onest` и `JetBrains Mono` распространяются по лицензии **SIL OFL-1.1** (`public/play/assets/style-bold-comic/OFL.txt`).
- **Аудио:** вся адаптивная музыка и звуковые эффекты синтезируются процедурно в браузере через Web Audio API.

## Лицензия

Проект распространяется под лицензией [MIT](LICENSE).
