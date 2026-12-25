// Trilingual (EN / ZH / RU) title page controller for Skill Grill.
// Shares skill-grill-lang-v1 in localStorage with ./play/ and propagates ?lang=.

import {
  DEFAULT_LOCALE,
  LANG_STORAGE_KEY,
  normalizeLocale,
  resolveLocale,
  saveLocalePreference,
} from './play/i18n/index.js';

const COPY = {
  en: {
    pageTitle: 'Skill Grill — Practice mattpocock/skills. Five days to ship.',
    brand: 'Skill Grill',
    switchAria: 'Language switcher',
    genre: 'Practice mattpocock/skills · Card strategy',
    titleLead: 'Skill ',
    titleAccent: 'Grill',
    sub: 'Build with AI. Five days to ship.',
    desc: 'Ship two-click checkout by Friday. Bot forgets details, the team is rushing you, and every move costs time. Can you get it live?',
    campaign: 'Ship Week',
    run: 'Free Run',
    daily: 'Daily Grill',
    codex: 'Skill Codex',
    about: [
      '10 stages · Progress saved in this browser. No AI experience needed.',
      'Learn to clarify requirements, save decisions to Repo Files, and clear Bot’s memory.',
      'Choose a five-day route in Free Run. Daily Grill gives everyone the same challenge with a twist.',
    ],
    sourcePrefix: 'Inspired by: ',
    footerPrefix: 'Source code: ',
  },
  zh: {
    pageTitle: 'Skill Grill — 实战演练 mattpocock/skills，五天冲上线。',
    brand: 'Skill Grill',
    switchAria: '语言切换',
    genre: '实战演练 mattpocock/skills · 卡牌策略',
    titleLead: 'Skill ',
    titleAccent: 'Grill',
    sub: '用 AI 做开发，五天冲上线。',
    desc: '周五前必须上线两步结账。Bot 总忘细节，同事在催进度，每一步都在消耗工时。你能稳住并顺利发布吗？',
    campaign: '上线周',
    run: '自由局',
    daily: '每日拷问',
    codex: '技能图鉴',
    about: [
      '10 关战役 · 进度自动保存在本地浏览器，无需 AI 开发经验。',
      '学会厘清需求、把关键决策写入仓库文件，并及时为 Bot 清空上下文。',
      '在自由局选择五天分支路线；每日拷问让所有人在同一词条下挑战同一局。',
    ],
    sourcePrefix: '规则灵感：',
    footerPrefix: '开源仓库：',
  },
  ru: {
    pageTitle: 'Скилл-Гриль — Практика mattpocock/skills. До релиза пять дней.',
    brand: 'Скилл-Гриль',
    switchAria: 'Выбор языка',
    genre: 'Практика mattpocock/skills · Карточная стратегия',
    titleLead: 'Скилл-',
    titleAccent: 'Гриль',
    sub: 'Разработка с ИИ. До релиза пять дней.',
    desc: 'До пятницы нужно запустить оплату в два клика. Бот забывает детали, коллеги торопят, а каждый ход стоит времени. Сможешь довести проект до релиза?',
    campaign: 'Неделя до прода',
    run: 'Свободный забег',
    daily: 'Гриль дня',
    codex: 'Кодекс скиллов',
    about: [
      '10 этапов · Прогресс сохраняется в браузере. Опыт работы с ИИ не нужен.',
      'Учись уточнять требования, сохранять решения в файлах и освобождать память Бота.',
      'В Свободном забеге выбирай свой путь на пять дней. В Гриле дня у всех одна задача с особым условием.',
    ],
    sourcePrefix: 'По мотивам: ',
    footerPrefix: 'Исходный код: ',
  },
};

function render(locale) {
  const loc = normalizeLocale(locale) || DEFAULT_LOCALE;
  const c = COPY[loc] || COPY[DEFAULT_LOCALE];

  document.documentElement.lang = loc;
  document.title = c.pageTitle;

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setText('brand-name', c.brand);
  setText('hero-genre', c.genre);
  setText('hero-sub', c.sub);
  setText('hero-desc', c.desc);
  setText('label-campaign', c.campaign);
  setText('label-run', c.run);
  setText('label-daily', c.daily);
  setText('label-codex', c.codex);
  setText('source-prefix', c.sourcePrefix);
  setText('footer-prefix', c.footerPrefix);

  const titleEl = document.getElementById('hero-title');
  if (titleEl) {
    titleEl.replaceChildren(
      document.createTextNode(c.titleLead),
      Object.assign(document.createElement('span'), { textContent: c.titleAccent }),
    );
  }

  const aboutEl = document.getElementById('hero-about');
  if (aboutEl) {
    aboutEl.replaceChildren(...c.about.map((line) => Object.assign(document.createElement('p'), { textContent: line })));
  }

  const routes = [
    ['link-campaign', `./play/?mode=campaign&lang=${loc}`],
    ['link-run', `./play/?mode=run&lang=${loc}`],
    ['link-daily', `./play/?mode=daily&lang=${loc}`],
    ['link-codex', `./play/?codex=1&lang=${loc}`],
  ];
  for (const [id, href] of routes) {
    const a = document.getElementById(id);
    if (a) a.setAttribute('href', href);
  }

  const switchEl = document.getElementById('lang-switch');
  if (switchEl) {
    switchEl.setAttribute('aria-label', c.switchAria);
    for (const btn of switchEl.querySelectorAll('button[data-lang]')) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-lang') === loc ? 'true' : 'false');
    }
  }
}

let activeLocale = resolveLocale();
render(activeLocale);

function setLocale(nextLocale, { persist = true } = {}) {
  const norm = normalizeLocale(nextLocale);
  if (!norm) return;
  activeLocale = norm;
  if (persist) {
    saveLocalePreference(norm);
    try {
      const params = new URLSearchParams(location.search);
      if (params.has('lang')) {
        params.set('lang', norm);
        const qs = params.toString();
        history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash || ''}`);
      }
    } catch { /* ignore history errors */ }
  }
  render(activeLocale);
}

const switchEl = document.getElementById('lang-switch');
if (switchEl) {
  switchEl.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('button[data-lang]') : null;
    const lang = btn ? btn.getAttribute('data-lang') : null;
    if (lang) setLocale(lang, { persist: true });
  });
}

window.addEventListener('storage', (ev) => {
  if (ev.key === LANG_STORAGE_KEY && ev.newValue) {
    setLocale(ev.newValue, { persist: false });
  }
});

window.__LANDING_I18N__ = {
  getLocale: () => activeLocale,
  setLocale,
};
