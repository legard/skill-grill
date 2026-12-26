// Multilingual (EN + ZH + RU) pluralization, numeric, and date formatters for Skill Grill.
// Pure ES module, zero DOM dependencies — works identically in browser and Node.

import { DEFAULT_LOCALE } from './index.js';

export const NBSP = '\u00A0';
export const MINUS = '\u2212';

const UNIT_FORMS = {
  hour: { en: ['hour', 'hours'], zh: '小时', ru: ['час', 'часа', 'часов'] },
  ticket: { en: ['ticket', 'tickets'], zh: '张工单', ru: ['тикет', 'тикета', 'тикетов'] },
  mistake: { en: ['mistake', 'mistakes'], zh: '次失误', ru: ['ошибка', 'ошибки', 'ошибок'] },
  block: { en: ['block', 'blocks'], zh: '个上下文块', ru: ['блок', 'блока', 'блоков'] },
  chip: { en: ['guardrail', 'guardrails'], zh: '道护栏', ru: ['защита', 'защиты', 'защит'] },
  stage: { en: ['stage', 'stages'], zh: '关', ru: ['этап', 'этапа', 'этапов'] },
  branch: { en: ['branch', 'branches'], zh: '条分支', ru: ['развилка', 'развилки', 'развилок'] },
  day: { en: ['day', 'days'], zh: '天', ru: ['день', 'дня', 'дней'] },
  move: { en: ['move', 'moves'], zh: '步', ru: ['ход', 'хода', 'ходов'] },
  session: { en: ['session', 'sessions'], zh: '次会话', ru: ['сессия', 'сессии', 'сессий'] },
  win: { en: ['win', 'wins'], zh: '场胜利', ru: ['победа', 'победы', 'побед'] },
};

function isRuLocale(locale) {
  return typeof locale === 'string' && locale.toLowerCase().startsWith('ru');
}

function isZhLocale(locale) {
  return typeof locale === 'string' && locale.toLowerCase().startsWith('zh');
}

function intlLocaleTag(locale) {
  if (isRuLocale(locale)) return 'ru-RU';
  if (isZhLocale(locale)) return 'zh-CN';
  return 'en-US';
}

/**
 * Standard Russian plural selector (one / few / many).
 */
export function pluralRu(n, one, few, many) {
  const num = Number(n);
  if (!Number.isFinite(num)) return many;
  const abs = Math.abs(num);
  if (!Number.isInteger(abs)) return few;
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/**
 * Standard English plural selector (one / many).
 */
export function pluralEn(n, one, many) {
  const num = Number(n);
  if (!Number.isFinite(num)) return many;
  return Math.abs(num) === 1 ? one : many;
}

/**
 * Format signed integer with typographic minus (−) when negative.
 */
export function formatSigned(n, { showPlus = true, unit = '' } = {}) {
  const num = Number(n) || 0;
  if (num < 0) return `${MINUS}${Math.abs(num)}${unit}`;
  if (num > 0 && showPlus) return `+${num}${unit}`;
  return `${num}${unit}`;
}

/**
 * Format a number with its Russian pluralized noun separated by a non-breaking space.
 */
export function formatCount(n, one, few, many, { nbsp = true } = {}) {
  const num = Number(n) || 0;
  const sep = nbsp ? NBSP : ' ';
  const str = num < 0 ? `${MINUS}${Math.abs(num)}` : String(num);
  return `${str}${sep}${pluralRu(num, one, few, many)}`;
}

/**
 * Format a number with its English pluralized noun separated by a non-breaking space.
 */
export function formatCountEn(n, one, many, { nbsp = true } = {}) {
  const num = Number(n) || 0;
  const sep = nbsp ? NBSP : ' ';
  const str = num < 0 ? `${MINUS}${Math.abs(num)}` : String(num);
  return `${str}${sep}${pluralEn(num, one, many)}`;
}

/**
 * Format a number with its Chinese measure-word unit.
 */
export function formatCountZh(n, unit, { nbsp = true } = {}) {
  const num = Number(n) || 0;
  const sep = nbsp ? NBSP : ' ';
  const str = num < 0 ? `${MINUS}${Math.abs(num)}` : String(num);
  return `${str}${sep}${unit}`;
}

/**
 * Format a canonical game unit in the requested locale ('en' | 'zh' | 'ru').
 */
export function formatUnit(locale, unit, n, opts = {}) {
  const entry = UNIT_FORMS[unit];
  if (!entry) {
    const num = Number(n) || 0;
    const sep = opts.nbsp === false ? ' ' : NBSP;
    const str = num < 0 ? `${MINUS}${Math.abs(num)}` : String(num);
    return `${str}${sep}${unit}`;
  }
  if (isRuLocale(locale)) {
    return formatCount(n, entry.ru[0], entry.ru[1], entry.ru[2], opts);
  }
  if (isZhLocale(locale)) {
    return formatCountZh(n, entry.zh, opts);
  }
  return formatCountEn(n, entry.en[0], entry.en[1], opts);
}

/**
 * Format a number for the target locale with typographic minus (−) on negatives.
 */
export function formatNumber(locale, n, options = {}) {
  const num = Number(n);
  if (!Number.isFinite(num)) return String(n ?? '');
  const formatted = new Intl.NumberFormat(intlLocaleTag(locale), options).format(Math.abs(num));
  return num < 0 ? `${MINUS}${formatted}` : formatted;
}

/**
 * Format a ruble currency amount according to the active locale:
 * RU -> "1 000 ₽" (trailing symbol with NBSP), EN/ZH -> "₽1,000" (leading symbol).
 */
export function formatRub(locale, amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return String(amount ?? '');
  const absFormatted = formatNumber(locale, Math.abs(num));
  const sign = num < 0 ? MINUS : '';
  if (isRuLocale(locale)) {
    return `${sign}${absFormatted}${NBSP}₽`;
  }
  return `${sign}₽${absFormatted}`;
}

/**
 * Format a Date or YYYY-MM-DD ISO date string for the target locale.
 */
export function formatDate(locale, value, options) {
  let date;
  let useUtc = false;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const [y, m, d] = value.trim().split('-').map(Number);
    date = new Date(Date.UTC(y, m - 1, d));
    useUtc = true;
  } else {
    date = new Date(value);
  }
  if (Number.isNaN(date.getTime())) return String(value ?? '');
  const fmtOpts = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(useUtc ? { timeZone: 'UTC' } : {}),
    ...(options || {}),
  };
  return new Intl.DateTimeFormat(intlLocaleTag(locale), fmtOpts).format(date);
}

export const formatHours = (n, opts = {}) => formatUnit(opts.locale || DEFAULT_LOCALE, 'hour', n, opts);
export const formatTickets = (n, opts = {}) => formatUnit(opts.locale || DEFAULT_LOCALE, 'ticket', n, opts);
export const formatMistakes = (n, opts = {}) => formatUnit(opts.locale || DEFAULT_LOCALE, 'mistake', n, opts);
export const formatBlocks = (n, opts = {}) => formatUnit(opts.locale || DEFAULT_LOCALE, 'block', n, opts);
export const formatChips = (n, opts = {}) => formatUnit(opts.locale || DEFAULT_LOCALE, 'chip', n, opts);
export const formatStages = (n, opts = {}) => formatUnit(opts.locale || DEFAULT_LOCALE, 'stage', n, opts);
export const formatBranches = (n, opts = {}) => formatUnit(opts.locale || DEFAULT_LOCALE, 'branch', n, opts);
export const formatDays = (n, opts = {}) => formatUnit(opts.locale || DEFAULT_LOCALE, 'day', n, opts);
export const formatMoves = (n, opts = {}) => formatUnit(opts.locale || DEFAULT_LOCALE, 'move', n, opts);
export const formatSessions = (n, opts = {}) => formatUnit(opts.locale || DEFAULT_LOCALE, 'session', n, opts);

export function formatTokens(k, { signed = false } = {}) {
  const num = Math.round(Number(k) || 0);
  if (signed) return formatSigned(num, { showPlus: true, unit: 'k' });
  return num < 0 ? `${MINUS}${Math.abs(num)}k` : `${num}k`;
}

export default {
  NBSP,
  MINUS,
  pluralRu,
  pluralEn,
  formatSigned,
  formatCount,
  formatCountEn,
  formatCountZh,
  formatUnit,
  formatNumber,
  formatRub,
  formatDate,
  formatHours,
  formatTickets,
  formatMistakes,
  formatBlocks,
  formatChips,
  formatStages,
  formatBranches,
  formatDays,
  formatMoves,
  formatSessions,
  formatTokens,
};
