// Unified End Modal (#end) renderer across Ship Week, Run Mode, Daily Grill, and Dark Matt Boss,
// plus Release Pass 760x440 PNG Canvas export helpers.
// Narrow { elements, data, commands } contract — zero global ui bag, zero raw kernel.S, zero localStorage access.

import {
  CAMPAIGN_RETRO_FILE_BY_ID,
  buildReleasePassData,
  getActiveSynergies,
} from './rules.js';
import { getCodexCardArtPath } from './codex.js';
import { formatDate, formatUnit } from './i18n/plural.js';
import {
  FALLBACK_CJK_STACK,
  PORTRAIT_FALLBACK_EMOTIONS,
  escapeHtml,
  illustratedNotes,
  readCssFontVar,
  toSafeNonNegInt,
} from './ui-shared.js';

const HAN_CHAR_RE = /\p{Script=Han}/u;
const NON_LINE_START_PUNCT_RE = /^[,.;:!?%)\]}，。、；：！？）》」』】％…·—–”’»]+$/u;
const NON_LINE_END_PUNCT_RE = /^[([{（《「『【«“‘/#]+$/u;
const LATIN_CYRILLIC_WORD_RE = /^[\p{Script=Latin}\p{Script=Cyrillic}\d_]+$/u;
const LATIN_CYRILLIC_END_RE = /[\p{Script=Latin}\p{Script=Cyrillic}\d_]$/u;
const INTRA_WORD_JOINER_RE = /^[-./:#]$/;

function resolveSegmenterLocale(str, locale) {
  const norm = String(locale || '').toLowerCase();
  if (norm === 'zh' || norm.startsWith('zh-')) return 'zh-CN';
  if (HAN_CHAR_RE.test(str)) return 'zh-CN';
  if (norm === 'ru' || norm.startsWith('ru-')) return 'ru';
  return 'en';
}

function splitGraphemes(str, locale = 'en') {
  const input = String(str || '');
  if (!input) return [];
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    try {
      const seg = new Intl.Segmenter(locale || 'en', { granularity: 'grapheme' });
      return Array.from(seg.segment(input), (s) => s.segment);
    } catch {
      // Fall through to code-point split
    }
  }
  return Array.from(input);
}

function truncateWithEllipsis(ctx, text, maxWidth, locale = 'en') {
  const ellipsis = '…';
  const graphemes = splitGraphemes(String(text || '').trimEnd(), locale);
  while (graphemes.length > 1 && ctx.measureText(`${graphemes.join('').trimEnd()}${ellipsis}`).width > maxWidth) {
    graphemes.pop();
  }
  return `${graphemes.join('').trimEnd()}${ellipsis}`;
}

function tokenizeCanvasText(str, segLocale) {
  let raw;
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    try {
      const segmenter = new Intl.Segmenter(segLocale, { granularity: 'word' });
      raw = Array.from(segmenter.segment(str), (s) => s.segment);
    } catch {
      raw = null;
    }
  }
  if (!raw) {
    raw = str.match(/\s+|[A-Za-z0-9\u0400-\u04FF]+|[\u3400-\u9FFF\uF900-\uFAFF]|./gu) || [str];
  }

  const tokens = [];
  for (let i = 0; i < raw.length; i += 1) {
    const seg = raw[i];
    if (!seg) continue;
    if (/^\s+$/.test(seg)) {
      if (tokens.length > 0 && tokens[tokens.length - 1] !== ' ') {
        tokens.push(' ');
      }
      continue;
    }

    const prevIdx = tokens.length - 1;
    const prev = prevIdx >= 0 ? tokens[prevIdx] : '';

    if (prev && prev !== ' ') {
      // Attach to preceding opener (e.g. '(', '“', '/', '#') or hyphenated slash prefix ('Auto-/')
      if (NON_LINE_END_PUNCT_RE.test(prev.slice(-1))) {
        tokens[prevIdx] += seg;
        continue;
      }
      // Attach closing punctuation / separators to preceding token (kinsoku-safe)
      if (NON_LINE_START_PUNCT_RE.test(seg)) {
        tokens[prevIdx] += seg;
        continue;
      }
      // Keep compound Latin/Cyrillic tokens intact (e.g. /implement-spec, CLAUDE.md, 10/10, Auto-/wizard)
      if (INTRA_WORD_JOINER_RE.test(seg) && LATIN_CYRILLIC_END_RE.test(prev)) {
        const next = raw[i + 1] || '';
        if (next && (LATIN_CYRILLIC_WORD_RE.test(next) || next === '/')) {
          tokens[prevIdx] += seg + next;
          i += 1;
          continue;
        }
      }
    }

    tokens.push(seg);
  }
  return tokens;
}

async function ensureCanvasFontsReady(fontSpecs = [], sampleText = '') {
  const fonts = typeof document !== 'undefined' ? document.fonts : null;
  if (!fonts) return;
  try {
    if (typeof fonts.load === 'function' && fontSpecs.length > 0) {
      await Promise.allSettled(fontSpecs.map((spec) => (
        sampleText ? fonts.load(spec, sampleText) : fonts.load(spec)
      )));
    }
    if (fonts.ready && typeof fonts.ready.then === 'function') {
      await fonts.ready;
    }
  } catch {
    // Ignore FontFaceSet failures in restricted or synthetic DOM environments
  }
}

function resolveReleasePassSynergies(pass, view) {
  if (pass?.mode !== 'run' && pass?.mode !== 'campaign') return [];
  const fromPass = Array.isArray(pass?.synergyLabels)
    ? pass.synergyLabels
    : (Array.isArray(pass?.synergies) ? pass.synergies : null);
  if (fromPass && fromPass.length > 0) {
    return fromPass
      .map((item) => (typeof item === 'string'
        ? item
        : (item?.name || item?.label || item?.envFile || CAMPAIGN_RETRO_FILE_BY_ID[item?.id] || '')))
      .map((s) => String(s).trim())
      .filter(Boolean);
  }

  const sourceList = Array.isArray(view?.synergies) && (!view.locale || view.locale === pass.locale)
    ? view.synergies
    : (view && Array.isArray(view.shelf?.retroChips)
      ? getActiveSynergies(view, pass.locale)
      : (Array.isArray(view?.synergies) ? view.synergies : []));

  return sourceList
    .map((item) => {
      if (!item) return '';
      if (typeof item === 'string') return item;
      if (pass.mode === 'campaign') {
        return item.envFile || CAMPAIGN_RETRO_FILE_BY_ID[item.id] || item.name || '';
      }
      return item.name || '';
    })
    .map((s) => String(s).trim())
    .filter(Boolean);
}

function extractSynergySectionHeader(detailsLine1) {
  const raw = String(detailsLine1 || '').trim();
  if (!raw) return '';
  const colonIdx = raw.search(/[:：]/);
  const prefix = colonIdx > 0 ? raw.slice(0, colonIdx).trim() : '';
  const parenMatch = raw.match(/(?:\([^()]*\d[^()]*\)|（[^（）]*\d[^（）]*）)\s*$/u);
  const suffix = parenMatch ? parenMatch[0].trim() : '';
  if (prefix && suffix) {
    return suffix.startsWith('（') ? `${prefix}${suffix}` : `${prefix} ${suffix}`;
  }
  return prefix || suffix;
}

function packSynergyPillsPass(ctx, labels, {
  maxWidth,
  maxRows,
  fontSize,
  fontFamily,
  padX,
  gapX,
  pillHeight,
  maxPillWidth,
  locale,
}) {
  ctx.font = `700 ${fontSize}px ${fontFamily}`;
  const placed = [];
  let row = 0;
  let cursorX = 0;
  const effectiveCap = Math.min(maxWidth, maxPillWidth);

  for (let i = 0; i < labels.length; i += 1) {
    const rawLabel = String(labels[i] || '').trim();
    if (!rawLabel) continue;
    const maxTextW = Math.max(24, effectiveCap - padX * 2);
    const text = ctx.measureText(rawLabel).width <= maxTextW
      ? rawLabel
      : truncateWithEllipsis(ctx, rawLabel, maxTextW, resolveSegmenterLocale(rawLabel, locale));
    const width = Math.min(effectiveCap, Math.ceil(ctx.measureText(text).width) + padX * 2);

    if (cursorX > 0 && cursorX + gapX + width > maxWidth) {
      row += 1;
      cursorX = 0;
    }
    if (row >= maxRows) break;
    const x = cursorX > 0 ? cursorX + gapX : 0;
    placed.push({ text, x, row, width, isOverflow: false });
    cursorX = x + width;
  }

  let overflowCount = labels.length - placed.length;
  let overflowPill = null;

  if (overflowCount > 0) {
    while (overflowCount <= labels.length) {
      const badgeText = `+${overflowCount}`;
      const badgeWidth = Math.ceil(ctx.measureText(badgeText).width) + padX * 2;
      const lastPill = placed[placed.length - 1] || null;
      const lastRow = lastPill ? lastPill.row : 0;
      const lastEnd = lastPill ? (lastPill.x + lastPill.width) : 0;

      if (lastEnd === 0) {
        overflowPill = { text: badgeText, x: 0, row: lastRow, width: badgeWidth, isOverflow: true };
        break;
      }
      if (lastEnd + gapX + badgeWidth <= maxWidth) {
        overflowPill = { text: badgeText, x: lastEnd + gapX, row: lastRow, width: badgeWidth, isOverflow: true };
        break;
      }
      if (lastRow + 1 < maxRows) {
        overflowPill = { text: badgeText, x: 0, row: lastRow + 1, width: badgeWidth, isOverflow: true };
        break;
      }
      if (placed.length === 0) {
        overflowPill = { text: badgeText, x: 0, row: 0, width: Math.min(maxWidth, badgeWidth), isOverflow: true };
        break;
      }
      placed.pop();
      overflowCount = labels.length - placed.length;
    }
  }

  const allPills = overflowPill ? [...placed, overflowPill] : placed;
  const rowCount = allPills.reduce((acc, pill) => Math.max(acc, pill.row + 1), 0);

  return {
    pills: allPills,
    visibleSynergyCount: placed.length,
    overflowCount,
    rowCount,
    fontSize,
    padX,
    gapX,
    pillHeight,
  };
}

export function layoutSynergyPills(ctx, labels, {
  maxWidth = 484,
  maxRows = 2,
  fontFamily = 'system-ui, sans-serif',
  locale = 'en',
} = {}) {
  const cleanLabels = (Array.isArray(labels) ? labels : [])
    .map((s) => String(s || '').trim())
    .filter(Boolean);
  if (cleanLabels.length === 0) {
    return {
      pills: [],
      visibleSynergyCount: 0,
      overflowCount: 0,
      rowCount: 0,
      fontSize: 12,
      padX: 8,
      gapX: 6,
      pillHeight: 24,
    };
  }

  const normal = packSynergyPillsPass(ctx, cleanLabels, {
    maxWidth,
    maxRows,
    fontSize: 12,
    fontFamily,
    padX: 8,
    gapX: 6,
    pillHeight: 24,
    maxPillWidth: cleanLabels.length >= 4 ? 280 : maxWidth,
    locale,
  });

  if (normal.overflowCount === 0) return normal;

  const compact = packSynergyPillsPass(ctx, cleanLabels, {
    maxWidth,
    maxRows,
    fontSize: 11,
    fontFamily,
    padX: 6,
    gapX: 5,
    pillHeight: 22,
    maxPillWidth: cleanLabels.length >= 4 ? 264 : maxWidth,
    locale,
  });

  if (compact.visibleSynergyCount > normal.visibleSynergyCount || compact.overflowCount < normal.overflowCount) {
    return compact;
  }
  return normal;
}

export function fitCanvasText(ctx, text, maxWidth, {
  weight = 700,
  maxSize = 24,
  minSize = 12,
  family = 'system-ui, sans-serif',
  locale = 'en',
} = {}) {
  const str = String(text || '');
  let size = maxSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(str).width <= maxWidth) break;
    size -= 1;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  if (ctx.measureText(str).width <= maxWidth) return str;
  return truncateWithEllipsis(ctx, str, maxWidth, resolveSegmenterLocale(str, locale));
}

function balanceTwoLineWrap(ctx, lines, maxWidth) {
  if (lines.length !== 2) return lines;
  const line1 = lines[0];
  const line2 = lines[1];
  const words1 = line1.split(' ').filter(Boolean);
  const words2 = line2.split(' ').filter(Boolean);
  // Avoid orphan/widow single short word on line 2 (e.g. closing parenthetical "(по зонам / контекста)")
  if (words1.length >= 3 && words2.length === 1 && !line2.endsWith('…')) {
    const moved = words1[words1.length - 1];
    const nextL1 = words1.slice(0, -1).join(' ');
    const nextL2 = `${moved} ${line2}`;
    if (nextL1 && ctx.measureText(nextL2).width <= maxWidth) {
      // If moved word still leaves an opening '(' dangling on line 1, pull one more word if it fits
      const nextWords1 = words1.slice(0, -1);
      if (nextWords1.length >= 2 && nextWords1[nextWords1.length - 1].startsWith('(')) {
        const movedParen = nextWords1[nextWords1.length - 1];
        const pullL1 = nextWords1.slice(0, -1).join(' ');
        const pullL2 = `${movedParen} ${nextL2}`;
        if (pullL1 && ctx.measureText(pullL2).width <= maxWidth) {
          return [pullL1, pullL2];
        }
      }
      return [nextL1, nextL2];
    }
  }
  return lines;
}

function wrapSingleParagraph(ctx, rawPara, maxWidth, maxLines, locale) {
  const str = String(rawPara || '').replace(/\s+/g, ' ').trim();
  if (!str) return [''];
  if (ctx.measureText(str).width <= maxWidth) return [str];

  const segLocale = resolveSegmenterLocale(str, locale);
  const tokens = tokenizeCanvasText(str, segLocale);
  const lines = [];
  let current = '';
  let pendingSpace = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === ' ') {
      if (current) pendingSpace = true;
      continue;
    }

    const sep = current && pendingSpace ? ' ' : '';
    const candidate = current ? `${current}${sep}${token}` : token;

    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      pendingSpace = false;
      continue;
    }

    if (current) {
      if (lines.length === maxLines - 1) {
        const rest = tokens.slice(i).join('').trim();
        lines.push(truncateWithEllipsis(ctx, `${current}${sep}${rest}`, maxWidth, segLocale));
        return lines;
      }
      lines.push(current.trimEnd());
      current = '';
      pendingSpace = false;
      i -= 1;
      continue;
    }

    if (lines.length === maxLines - 1) {
      const rest = tokens.slice(i).join('').trim();
      lines.push(truncateWithEllipsis(ctx, rest, maxWidth, segLocale));
      return lines;
    }

    const graphemes = splitGraphemes(token, segLocale);
    let chunk = '';
    let consumed = 0;
    for (let g = 0; g < graphemes.length; g += 1) {
      const nextChunk = chunk + graphemes[g];
      if (ctx.measureText(nextChunk).width <= maxWidth) {
        chunk = nextChunk;
        consumed = g + 1;
      } else {
        break;
      }
    }
    if (consumed === 0) {
      chunk = graphemes[0] || '';
      consumed = 1;
    }
    lines.push(chunk);
    const remainder = graphemes.slice(consumed).join('');
    if (remainder) {
      tokens[i] = remainder;
      i -= 1;
    }
  }

  if (current) {
    lines.push(current.trimEnd());
  }
  const out = lines.length ? lines.slice(0, maxLines) : [''];
  return balanceTwoLineWrap(ctx, out, maxWidth);
}

export function wrapCanvasText(ctx, text, maxWidth, maxLines = 2, locale = 'en') {
  const raw = String(text || '');
  if (!raw.trim()) return [''];
  const paragraphs = raw.split(/\r?\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length <= 1) {
    return wrapSingleParagraph(ctx, paragraphs[0] || raw, maxWidth, maxLines, locale);
  }
  const collected = [];
  for (let i = 0; i < paragraphs.length && collected.length < maxLines; i += 1) {
    const remaining = maxLines - collected.length;
    const isLastSlot = remaining === 1 && i < paragraphs.length - 1;
    const paraText = isLastSlot ? paragraphs.slice(i).join(' · ') : paragraphs[i];
    const wrapped = wrapSingleParagraph(ctx, paraText, maxWidth, remaining, locale);
    for (const ln of wrapped) {
      if (collected.length < maxLines) collected.push(ln);
    }
  }
  return collected.length ? collected : [''];
}

function loadCanvasImage(src, timeoutMs = 1500) {
  if (!src || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      clearTimeout(timer);
      done(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      clearTimeout(timer);
      done(null);
    };
    img.src = src;
  });
}

function drawReleasePassShowcase(ctx, showcase, img, { uiFont, displayFont, locale }) {
  if (!showcase) return;
  const boxX = 574;
  const boxY = 244;
  const boxW = 152;
  const boxH = 110;
  const isAccent = Boolean(showcase.isGolden || showcase.kind === 'sticker' || showcase.kind === 'trophy');

  ctx.save();
  // Hard comic shadow
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(boxX + 4, boxY + 4, boxW, boxH);
  // Card body
  ctx.fillStyle = showcase.isGolden ? '#ffe98c' : (isAccent ? '#fff4c8' : '#fffdf4');
  ctx.strokeStyle = '#241f3a';
  ctx.lineWidth = 3;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  // Subtle gold inner border for Golden Bot or equipped badge
  if (isAccent) {
    ctx.strokeStyle = showcase.isGolden ? '#b57400' : '#842950';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(boxX + 4, boxY + 4, boxW - 8, boxH - 8);
  }

  // Framed artwork medallion centered in upper half
  const artSize = 58;
  const artX = boxX + Math.round((boxW - artSize) / 2);
  const artY = boxY + 9;
  ctx.fillStyle = showcase.isGolden ? '#fff8d4' : '#241f3a';
  ctx.fillRect(artX - 2, artY - 2, artSize + 4, artSize + 4);

  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(artX, artY, artSize, artSize);
    ctx.clip();
    // Cover-fit crop
    const scale = Math.max(artSize / img.naturalWidth, artSize / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const dx = artX + (artSize - drawW) / 2;
    const dy = artY + (artSize - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.restore();
  } else {
    ctx.fillStyle = isAccent ? '#ffe174' : '#dff4ec';
    ctx.fillRect(artX, artY, artSize, artSize);
    ctx.fillStyle = '#241f3a';
    ctx.textAlign = 'center';
    ctx.font = `700 24px ${displayFont}`;
    ctx.fillText(isAccent ? '★' : '🤖', artX + artSize / 2, artY + 38);
  }

  ctx.strokeStyle = showcase.isGolden ? '#b57400' : '#241f3a';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(artX, artY, artSize, artSize);

  // Caption & subtle tag below art
  ctx.textAlign = 'center';
  ctx.fillStyle = '#241f3a';
  const labelText = fitCanvasText(ctx, showcase.label || '', boxW - 14, {
    weight: 700,
    maxSize: 12,
    minSize: 9.5,
    family: uiFont,
    locale,
  });
  ctx.fillText(labelText, boxX + boxW / 2, boxY + 84);

  if (showcase.tag) {
    ctx.fillStyle = showcase.isGolden ? '#7a4b00' : '#842950';
    const tagText = fitCanvasText(ctx, showcase.tag, boxW - 14, {
      weight: 700,
      maxSize: 10,
      minSize: 8.5,
      family: uiFont,
      locale,
    });
    ctx.fillText(tagText, boxX + boxW / 2, boxY + 100);
  }
  ctx.restore();
}

export async function generateAndShareResultPng(view, locale, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 440;
  const pass = await renderReleasePassCanvas(canvas, view, locale, opts);
  if (!pass) return 'failed';

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return 'failed';
  if (opts && opts.returnBlobOnly) return blob;
  const file = new File([blob], pass.filename, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
    try {
      await navigator.share({ title: pass.shareTitle, text: pass.shareText, files: [file] });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
      // Technical share error -> fall back to download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = pass.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}

export async function renderReleasePassCanvas(canvas, view, locale, opts = {}) {
  canvas.width = 760;
  canvas.height = 440;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rawPass = buildReleasePassData(view, locale, opts);
  const passLocale = rawPass.locale || locale || 'en';
  const rawDailyDate = rawPass.mode === 'daily' && view?.daily?.dateStr ? String(view.daily.dateStr) : '';
  const formattedDailyDate = rawDailyDate ? formatDate(passLocale, rawDailyDate) : '';
  const localizePassDate = (value) => (
    rawDailyDate && formattedDailyDate && typeof value === 'string' && value.includes(rawDailyDate)
      ? value.replaceAll(rawDailyDate, formattedDailyDate)
      : value
  );
  const pass = rawDailyDate
    ? {
      ...rawPass,
      header: localizePassDate(rawPass.header),
      title: localizePassDate(rawPass.title),
      subtitle: localizePassDate(rawPass.subtitle),
      detailsLine1: localizePassDate(rawPass.detailsLine1),
      detailsLine2: localizePassDate(rawPass.detailsLine2),
      footer: localizePassDate(rawPass.footer),
    }
    : rawPass;
  const synergyLabels = resolveReleasePassSynergies(pass, view);
  const rootStyles = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
    ? window.getComputedStyle(document.documentElement)
    : null;
  const cjkFallback = readCssFontVar(rootStyles, '--ga-cjk-fallback', FALLBACK_CJK_STACK, FALLBACK_CJK_STACK);
  const displayFont = readCssFontVar(rootStyles, '--ga-font', `"Oswald", ${cjkFallback}, system-ui, sans-serif`, cjkFallback);
  const uiFont = readCssFontVar(rootStyles, '--ga-ui-font', `"Onest", ${cjkFallback}, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`, cjkFallback);
  const monoFont = readCssFontVar(rootStyles, '--ga-mono-font', `"JetBrains Mono", ${cjkFallback}, ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace`, cjkFallback);

  const fontSampleText = [
    pass.header,
    pass.stampValue,
    pass.stampLabel,
    pass.title,
    pass.subtitle,
    pass.detailsLine1,
    pass.detailsLine2,
    pass.footer,
    pass.showcase?.label,
    pass.showcase?.tag,
    ...synergyLabels,
  ].filter(Boolean).join(' ');

  const [, showcaseImg] = await Promise.all([
    ensureCanvasFontsReady([
      `700 30px ${displayFont}`,
      `600 16px ${uiFont}`,
      `700 14px ${uiFont}`,
      `700 14px ${monoFont}`,
    ], fontSampleText),
    pass.showcase && pass.showcase.artPath ? loadCanvasImage(pass.showcase.artPath) : Promise.resolve(null),
  ]);

  // Hybrid F flat Bold Comic Release Pass card (strict 760x440)
  ctx.fillStyle = '#fffdf4';
  ctx.fillRect(0, 0, 760, 440);

  // Subtle flat comic halftone dot pattern
  ctx.fillStyle = 'rgba(36, 31, 58, 0.055)';
  for (let y = 104; y < 422; y += 16) {
    for (let x = 24; x < 738; x += 16) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Crisp outer ink frame
  ctx.strokeStyle = '#241f3a';
  ctx.lineWidth = 6;
  ctx.strokeRect(11, 11, 738, 418);

  // Flat header banner
  ctx.fillStyle = pass.headerColor || '#241f3a';
  ctx.fillRect(14, 14, 732, 70);
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(14, 84, 732, 4);

  ctx.fillStyle = '#ffe174';
  ctx.textAlign = 'left';
  const headerText = fitCanvasText(ctx, pass.header, 688, {
    weight: 700,
    maxSize: 30,
    minSize: 18,
    family: displayFont,
    locale: passLocale,
  });
  ctx.fillText(headerText, 36, 61);

  // Rank / KO flat stamp (right side, rank-aware Hybrid F palette)
  const rankKey = String(pass.stampValue || '').toUpperCase();
  const stampBg = pass.stampHighlight || rankKey === 'S' || rankKey === 'KO' || rankKey === 'K.O.'
    ? '#ffe174'
    : (rankKey === 'A' ? '#dff4ec' : (rankKey === 'B' ? '#fff5cc' : '#ffe5e7'));
  const stampAccent = (rankKey === 'C') ? '#a7353a' : (rankKey === 'A' ? '#20584d' : '#842950');

  ctx.save();
  ctx.translate(646, 170);
  ctx.rotate(-0.08);
  // Flat hard ink shadow
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(-58, -46, 124, 100);
  // Stamp body
  ctx.fillStyle = stampBg;
  ctx.strokeStyle = '#241f3a';
  ctx.lineWidth = 4;
  ctx.fillRect(-64, -52, 124, 100);
  ctx.strokeRect(-64, -52, 124, 100);
  ctx.strokeStyle = stampAccent;
  ctx.lineWidth = 2;
  ctx.strokeRect(-58, -46, 112, 88);
  ctx.fillStyle = stampAccent;
  ctx.textAlign = 'center';
  const stampMainText = fitCanvasText(ctx, pass.stampValue, 106, {
    weight: 700,
    maxSize: 46,
    minSize: 26,
    family: displayFont,
    locale: passLocale,
  });
  ctx.fillText(stampMainText, -2, 10);
  ctx.fillStyle = '#241f3a';
  const stampSub = fitCanvasText(ctx, pass.stampLabel, 106, {
    weight: 700,
    maxSize: 12,
    minSize: 9,
    family: uiFont,
    locale: passLocale,
  });
  ctx.fillText(stampSub, -2, 33);
  ctx.restore();

  // Showcase panel (Persona / Golden Bot / Equipped Badge) in open space below stamp
  drawReleasePassShowcase(ctx, pass.showcase, showcaseImg, {
    uiFont,
    displayFont,
    locale: passLocale,
  });

  // Headline & subtitle (clear of tilted stamp at x≈576)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#241f3a';
  const titleText = fitCanvasText(ctx, pass.title, 520, {
    weight: 700,
    maxSize: 28,
    minSize: 18,
    family: displayFont,
    locale: passLocale,
  });
  ctx.fillText(titleText, 36, 136);

  ctx.fillStyle = '#4b3d63';
  const subText = fitCanvasText(ctx, pass.subtitle, 520, {
    weight: 600,
    maxSize: 16,
    minSize: 12,
    family: uiFont,
    locale: passLocale,
  });
  ctx.fillText(subText, 36, 172);

  // Framed flat details card with hard comic shadow
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(41, 207, 516, 147);
  ctx.fillStyle = '#fff5cc';
  ctx.strokeStyle = '#241f3a';
  ctx.lineWidth = 3;
  ctx.fillRect(36, 202, 516, 147);
  ctx.strokeRect(36, 202, 516, 147);

  if (synergyLabels.length > 0) {
    const sectionHeader = extractSynergySectionHeader(pass.detailsLine1);
    if (sectionHeader) {
      ctx.fillStyle = '#4b3d63';
      const headerLabel = fitCanvasText(ctx, sectionHeader, 484, {
        weight: 700,
        maxSize: 11.5,
        minSize: 10,
        family: uiFont,
        locale: passLocale,
      });
      ctx.fillText(headerLabel, 52, 222);
    }

    const layout = layoutSynergyPills(ctx, synergyLabels, {
      maxWidth: 484,
      maxRows: 2,
      fontFamily: uiFont,
      locale: passLocale,
    });
    const rowGap = 6;
    const pillsTopY = sectionHeader ? (layout.rowCount <= 1 ? 236 : 231) : 220;
    const rowStep = layout.pillHeight + rowGap;

    ctx.save();
    ctx.font = `700 ${layout.fontSize}px ${uiFont}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const pill of layout.pills) {
      const px = 52 + pill.x;
      const py = pillsTopY + pill.row * rowStep;
      // Flat comic pill shadow
      ctx.fillStyle = '#241f3a';
      ctx.fillRect(px + 2, py + 2, pill.width, layout.pillHeight);
      // Pill body
      ctx.fillStyle = pill.isOverflow ? '#842950' : '#fffdf4';
      ctx.strokeStyle = '#241f3a';
      ctx.lineWidth = 2;
      ctx.fillRect(px, py, pill.width, layout.pillHeight);
      ctx.strokeRect(px, py, pill.width, layout.pillHeight);
      // Pill label
      ctx.fillStyle = pill.isOverflow ? '#ffe174' : '#241f3a';
      ctx.fillText(pill.text, px + layout.padX, py + layout.pillHeight / 2 + 0.5);
    }
    ctx.restore();

    const pillsBottomY = pillsTopY + layout.rowCount * layout.pillHeight + Math.max(0, layout.rowCount - 1) * rowGap;
    ctx.fillStyle = '#20584d';
    ctx.font = `700 13.5px ${monoFont}`;
    const lines2 = wrapCanvasText(ctx, pass.detailsLine2, 484, 2, passLocale);
    const lineH = 18;
    let cursorY = lines2.length <= 1
      ? Math.min(328, Math.max(pillsBottomY + 24, 316))
      : Math.min(314, pillsBottomY + 20);
    for (const ln of lines2) {
      ctx.fillText(ln, 52, cursorY);
      cursorY += lineH;
    }
  } else {
    ctx.font = `600 14.5px ${uiFont}`;
    const lines1 = wrapCanvasText(ctx, pass.detailsLine1, 484, 2, passLocale);
    ctx.font = `700 14px ${monoFont}`;
    const lines2 = wrapCanvasText(ctx, pass.detailsLine2, 484, 2, passLocale);
    const lineH = 22;
    let cursorY = lines1.length + lines2.length <= 2 ? 252 : 236;

    ctx.fillStyle = '#241f3a';
    ctx.font = `600 14.5px ${uiFont}`;
    for (const ln of lines1) {
      ctx.fillText(ln, 52, cursorY);
      cursorY += lineH;
    }
    cursorY += lines1.length + lines2.length <= 2 ? 18 : 14;
    ctx.fillStyle = '#20584d';
    ctx.font = `700 14px ${monoFont}`;
    for (const ln of lines2) {
      ctx.fillText(ln, 52, cursorY);
      cursorY += lineH;
    }
  }

  // Clean bottom footer strip
  ctx.fillStyle = '#fff5cc';
  ctx.fillRect(14, 372, 732, 54);
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(14, 372, 732, 3);
  ctx.fillStyle = '#4b3d63';
  const footerText = fitCanvasText(ctx, pass.footer, 688, {
    weight: 600,
    maxSize: 13.5,
    minSize: 11,
    family: uiFont,
    locale: passLocale,
  });
  ctx.fillText(footerText, 36, 405);
  return pass;
}

export function updateEndScrollHint(elements) {
  const endEl = elements && (elements.end || null);
  const bodyScroll = elements && (elements.bodyScroll || elements.endBodyScroll || null);
  const scrollHint = elements && (elements.scrollHint || elements.endScrollHint || null);
  if (!scrollHint || !bodyScroll || !endEl || endEl.hidden) return;
  const hasMore = bodyScroll.scrollHeight - bodyScroll.clientHeight - bodyScroll.scrollTop > 18;
  scrollHint.hidden = !hasMore;
}

function renderTallyItems(tallyEl, items) {
  tallyEl.innerHTML = (items || [])
    .map((item) => `<div class="tally-item">${escapeHtml(item.label)}<strong>${escapeHtml(String(item.value))}</strong></div>`)
    .join('');
}

function setEndHeadSummary(elements, rankGlyph, metrics, { factual = false, stampSub = '', stampCode = '' } = {}) {
  if (elements.rankStamp) {
    elements.rankStamp.classList.toggle('is-factual', Boolean(factual));
    if (factual) {
      elements.rankStamp.dataset.rank = String(stampCode || 'SHIPPED').toUpperCase();
      elements.rankStamp.innerHTML =
        `<span class="end-stamp-main">${escapeHtml(String(rankGlyph || ''))}</span>`
        + (stampSub ? `<span class="end-stamp-sub">${escapeHtml(String(stampSub))}</span>` : '');
    } else {
      const normalized = String(rankGlyph || 'C').toUpperCase();
      elements.rankStamp.textContent = normalized;
      elements.rankStamp.dataset.rank = normalized;
    }
  }
  if (elements.headMetrics) {
    elements.headMetrics.innerHTML = (metrics || [])
      .map((m) => `<span class="end-head-metric"><span>${escapeHtml(m.label)}</span><strong>${escapeHtml(m.value)}</strong></span>`)
      .join('');
  }
}

function applyEndFooterButtons(elements, cfg) {
  const buttons = [
    elements.bossBtn,
    elements.bossHardcoreBtn,
    elements.dailyBtn,
    elements.archiveBtn,
    elements.freeRunBtn,
    elements.codexBtn,
    elements.sameSeedBtn,
    elements.watchEpilogueBtn,
    elements.retryLevelBtn,
    elements.resumeCampaignBtn,
    elements.restartBtn,
  ];
  for (const btn of buttons) {
    if (btn) btn.removeAttribute('data-primary');
  }

  elements.bossBtn.hidden = !cfg.showBossBtn;
  if (cfg.bossBtnText !== undefined) elements.bossBtn.textContent = cfg.bossBtnText;

  if (elements.bossHardcoreBtn) {
    elements.bossHardcoreBtn.hidden = !cfg.showBossHardcoreBtn;
    if (cfg.bossHardcoreBtnText !== undefined) elements.bossHardcoreBtn.textContent = cfg.bossHardcoreBtnText;
  }

  elements.dailyBtn.hidden = !cfg.showDailyBtn;

  elements.archiveBtn.hidden = !cfg.showArchiveBtn;
  if (cfg.archiveBtnText !== undefined) elements.archiveBtn.textContent = cfg.archiveBtnText;

  elements.freeRunBtn.hidden = !cfg.showFreeRunBtn;
  if (cfg.freeRunBtnText !== undefined) elements.freeRunBtn.textContent = cfg.freeRunBtnText;

  elements.codexBtn.hidden = !cfg.showCodexBtn;

  elements.sameSeedBtn.hidden = !cfg.showSameSeedBtn;
  if (cfg.sameSeedBtnText !== undefined) elements.sameSeedBtn.textContent = cfg.sameSeedBtnText;

  elements.watchEpilogueBtn.hidden = !cfg.showWatchEpilogueBtn;
  if (cfg.watchEpilogueText !== undefined) elements.watchEpilogueBtn.textContent = cfg.watchEpilogueText;

  elements.retryLevelBtn.hidden = !cfg.showRetryLevelBtn;
  if (cfg.retryLevelText !== undefined) elements.retryLevelBtn.textContent = cfg.retryLevelText;

  elements.resumeCampaignBtn.hidden = !cfg.showResumeCampaignBtn;
  if (cfg.resumeCampaignText !== undefined) elements.resumeCampaignBtn.textContent = cfg.resumeCampaignText;

  elements.restartBtn.hidden = cfg.showRestartBtn === false;
  if (cfg.restartBtnText !== undefined) elements.restartBtn.textContent = cfg.restartBtnText;

  const primaryMap = {
    endDailyBtn: elements.dailyBtn,
    restartBtn: elements.restartBtn,
    retryLevelBtn: elements.retryLevelBtn,
  };
  const primaryEl = cfg.primaryBtn ? (primaryMap[cfg.primaryBtn] || elements[cfg.primaryBtn]) : null;
  if (primaryEl) primaryEl.setAttribute('data-primary', '');
}

function buildBossEndSpec(view, { elements, data, commands }, { won }) {
  const { t } = data;
  const { playClick, copyToClipboard } = commands;
  const { boss, campaign } = view;
  const bossRank = (view.rank && view.rank.rank) || (won ? 'S' : 'C');
  const bossScore = Math.round((view.rank && view.rank.score) ?? campaign.score ?? 0);

  return {
    showTomorrowPlan: false,
    portrait: { speaker: 'matt', emotion: won ? 'approve' : 'boss' },
    seal: t(won ? 'boss_end_seal_win' : 'boss_end_seal_lose'),
    title: won ? t('bossEndWinTitle') : t('bossEndLoseTitle'),
    archetype: won
      ? t('boss_end_sub_win')
      : t('boss_end_sub_lose', { round: boss.round, hp: boss.bossHp }),
    cause: won ? t('bossEndWinCause') : t('bossEndLoseCause'),
    factsList: [
      t('boss_end_fact_rounds', { rounds: boss.round, maxCombo: boss.maxCombo }),
      ...(boss.mastery ? [t('boss_end_fact_mastery', { done: boss.mastery.completed, total: boss.mastery.total })] : []),
      t(won ? 'boss_end_fact_win' : 'boss_end_fact_lose'),
    ],
    headSummary: {
      rankGlyph: bossRank,
      metrics: [
        { label: t('boss_tally_score'), value: String(bossScore) },
        { label: t('boss_tally_max_combo'), value: `×${boss.maxCombo}` },
      ],
    },
    tallyItems: [
      { label: t('boss_tally_score'), value: String(bossScore) },
      { label: t('boss_tally_bot_hp'), value: `${boss.playerHp}/${boss.playerMaxHp}` },
      { label: t('boss_tally_matt_hp'), value: `${boss.bossHp}/${boss.bossMaxHp}` },
      { label: t('boss_tally_max_combo'), value: `×${boss.maxCombo}` },
    ],
    debriefMode: 'none',
    afterRender: () => {
      if (won && boss.certificateJson && elements.bossCertBox) {
        elements.bossCertBox.hidden = false;
        elements.bossCertBox.innerHTML =
          `<div class="boss-cert-head"><span>${escapeHtml(t('boss_cert_box_head'))}</span></div>`
          + `<pre class="boss-cert-pre">${escapeHtml(boss.certificateJson)}</pre>`
          + `<button type="button" class="ga-button codex-copy-btn" id="boss-cert-copy-btn">${escapeHtml(t('bossCertCopyBtn'))}</button>`;
        const cb = elements.bossCertBox.querySelector('#boss-cert-copy-btn');
        if (cb) {
          cb.addEventListener('click', async () => {
            playClick();
            const ok = await copyToClipboard(boss.certificateJson);
            cb.textContent = ok ? t('bossCertCopied') : t('copyFailedBtn');
            setTimeout(() => { cb.textContent = t('bossCertCopyBtn'); }, 2200);
          });
        }
      }
    },
    footer: {
      showBossBtn: false,
      showBossHardcoreBtn: Boolean(won && !boss.hideSpoilerBadges),
      bossHardcoreBtnText: t('bossEndHardcoreRematchBtn'),
      showDailyBtn: true,
      showArchiveBtn: false,
      showFreeRunBtn: true,
      freeRunBtnText: t('toFreeRunCta'),
      showCodexBtn: true,
      showSameSeedBtn: false,
      showWatchEpilogueBtn: won,
      watchEpilogueText: t('bossWatchTwistBtn'),
      showRetryLevelBtn: false,
      showResumeCampaignBtn: true,
      resumeCampaignText: t('runToCampaignBtn'),
      showRestartBtn: true,
      restartBtnText: t('bossEndReplayBtn'),
      primaryBtn: 'restartBtn',
    },
  };
}

function buildRankBreakdownSpec(view, { t, isDaily, effectiveWin, closedSnap = null }) {
  const rankObj = view && view.rank ? view.rank : {};
  const breakdown = (closedSnap && closedSnap.breakdown) || rankObj.breakdown || {};
  const sChecks = (closedSnap && closedSnap.sChecks) || rankObj.sChecks || {};
  const score = Math.round(Number((closedSnap && closedSnap.score) ?? rankObj.score ?? 0));
  const rank = (closedSnap && closedSnap.rank) || rankObj.rank || 'C';
  const sThreshold = Math.round(Number(breakdown.sThreshold) || (isDaily ? 520 : 1060));
  const hp = Math.round(Number(
    (closedSnap && closedSnap.repoHealth)
    ?? breakdown.repoHealth
    ?? (view && view.resources && view.resources.repoHealth)
    ?? 0,
  ));
  const tornadoes = Math.max(0, Math.round(Number(breakdown.tornadoes) || 0));
  const badMoves = Math.max(0, Math.round(Number(breakdown.badMoves) || 0));
  const badLimit = Math.max(0, Math.round(Number(breakdown.badLimit ?? (isDaily ? 0 : 1))));
  const directHints = Math.max(0, Math.round(Number(breakdown.stageDirectHints) || 0));
  const denisHacks = Math.max(0, Math.round(Number(breakdown.denisHacks) || 0));

  const failedKeys = [];
  const failedLabels = [];
  if (sChecks.scoreOk === false) {
    failedKeys.push('scoreOk');
    failedLabels.push(t('endSCheckScore', { score, threshold: sThreshold }));
  }
  if (sChecks.healthOk === false) {
    failedKeys.push('healthOk');
    failedLabels.push(t('endSCheckHealth', { hp }));
  }
  if (sChecks.noTornado === false) {
    failedKeys.push('noTornado');
    failedLabels.push(t('endSCheckTornado', { n: tornadoes }));
  }
  if (sChecks.badMovesOk === false) {
    failedKeys.push('badMovesOk');
    failedLabels.push(t('endSCheckBadMoves', { bad: badMoves, limit: badLimit }));
  }
  if (sChecks.noStageDirectHint === false) {
    failedKeys.push('noStageDirectHint');
    failedLabels.push(t('endSCheckDirectHint', { n: directHints }));
  }
  if (sChecks.noDenisHacks === false) {
    failedKeys.push('noDenisHacks');
    failedLabels.push(t('endSCheckDenisHacks', { n: denisHacks }));
  }

  const scoreLine = t('endRankScoreLine', {
    score,
    threshold: sThreshold,
    base: Math.round(Number(breakdown.baseScore) || 0),
    hpBonus: Math.round(Number(breakdown.healthBonus) || 0),
  });
  let statusLine;
  let tone = 'miss';
  if (!effectiveWin) {
    statusLine = failedLabels.length > 0
      ? t('endRankDefeatChecks', { list: failedLabels.join(' · ') })
      : t('endRankDefeatIncomplete');
    tone = 'defeat';
  } else if (rank === 'S') {
    statusLine = t('endRankSAchieved', { score, threshold: sThreshold });
    tone = 's-rank';
  } else if (failedLabels.length > 0) {
    statusLine = t('endRankSMissedList', { list: failedLabels.join(' · ') });
  } else {
    statusLine = t('endRankSAchieved', { score, threshold: sThreshold });
    tone = 's-rank';
  }

  return {
    score,
    sThreshold,
    rank,
    failedKeys,
    scoreLine,
    statusLine,
    tone,
  };
}

function buildDailyEndSpec(view, { elements, data }, { won }) {
  const {
    t,
    locale,
    dailyStreak,
    dailyWins,
    dailyShareText,
  } = data;
  const { daily, resources, feedback, rank } = view;
  const dailyRank = (rank && rank.rank) || (won ? 'A' : 'C');
  const rankBreakdown = buildRankBreakdownSpec(view, { t, isDaily: true, effectiveWin: won });
  const safeDailyStages = toSafeNonNegInt(daily.stagesCleared);
  const safeDailyTotal = toSafeNonNegInt(daily.totalStages);
  const safeDailyPeak = toSafeNonNegInt(daily.peakContextK);
  const safeDailyTornado = toSafeNonNegInt(daily.tornadoCount);
  const safeDailyHealth = toSafeNonNegInt(resources.repoHealth);

  return {
    showTomorrowPlan: true,
    rankBreakdown,
    portrait: {
      speaker: won ? 'matt' : (feedback.cause === 'tornado' ? 'bot' : 'matt'),
      emotion: won ? 'approve' : (feedback.cause === 'tornado' ? 'tornado' : 'skeptic'),
    },
    seal: won ? t('dailyEndSealWon', { n: daily.dayNumber }) : t('dailyEndSealLost', { n: daily.dayNumber }),
    title: won ? t('dailyWonTitle', { n: daily.dayNumber }) : t('dailyLostTitle', { n: daily.dayNumber }),
    archetype: t('dailyEndArchetype', { date: formatDate(locale, daily.dateStr), mod: daily.modifier.title }),
    cause: won
      ? t('dailyEndCauseWon')
      : (feedback.cause === 'tornado'
        ? t('causeTornado')
        : (feedback.cause === 'deadline'
          ? t('dailyEndCauseDeadline', { cur: daily.stagesCleared + 1, total: daily.totalStages })
          : t('causeRepoHealth'))),
    factsList: null,
    headSummary: won
      ? {
          rankGlyph: dailyRank,
          metrics: [
            { label: t('tallyScore'), value: `${rankBreakdown.score}/${rankBreakdown.sThreshold}` },
            { label: t('meterRepoHealth'), value: `${resources.repoHealth}%` },
          ],
        }
      : {
          rankGlyph: `${safeDailyStages}/${safeDailyTotal}`,
          metrics: [
            { label: t('tallyScore'), value: `${rankBreakdown.score}/${rankBreakdown.sThreshold}` },
            { label: t('meterRepoHealth'), value: `${resources.repoHealth}%` },
          ],
          opts: {
            factual: true,
            stampSub: t('endStampDefeatSub'),
            stampCode: 'DEFEAT',
          },
        },
    tallyItems: [
      { label: t('tallyScore'), value: `${rankBreakdown.score} / ${rankBreakdown.sThreshold}` },
      { label: t('tallyPeakContext'), value: `${safeDailyPeak}k` },
      { label: t('tallyTornado'), value: String(safeDailyTornado) },
      { label: t('meterRepoHealth'), value: `${safeDailyHealth}%` },
    ],
    debriefMode: 'full-run',
    afterRender: () => {
      elements.dailyShareBox.hidden = false;
      elements.dailyEndStreak.textContent = t('dailyEndStreak', {
        days: formatUnit(locale, 'day', dailyStreak),
        wins: dailyWins,
      });
      elements.dailySharePreview.textContent = dailyShareText || '';
      elements.dailyShareCopyBtn.dataset.shareText = dailyShareText || '';
      elements.dailyShareCopyBtn.textContent = t('dailyShareCopyBtn');
      const viralBtns = elements.viralBar && elements.viralBar.querySelector('.end-viral-btns');
      if (viralBtns && elements.dailyShareCopyBtn) {
        elements.viralBar.hidden = false;
        elements.dailyShareCopyBtn.hidden = false;
        if (elements.dailyShareCopyBtn.parentElement !== viralBtns) {
          viralBtns.prepend(elements.dailyShareCopyBtn);
        }
      }
    },
    footer: {
      showBossBtn: false,
      showDailyBtn: false,
      showArchiveBtn: true,
      archiveBtnText: t('openDailyArchiveBtn'),
      showFreeRunBtn: true,
      freeRunBtnText: t('toFreeRunCta'),
      showCodexBtn: true,
      showSameSeedBtn: false,
      showWatchEpilogueBtn: false,
      watchEpilogueText: t('watchEpilogueBtn'),
      showRetryLevelBtn: false,
      showResumeCampaignBtn: true,
      resumeCampaignText: t('runToCampaignBtn'),
      showRestartBtn: true,
      restartBtnText: t('dailyReplayBtn'),
      primaryBtn: 'restartBtn',
    },
  };
}

function buildRunEndSpec(view, { data }, { won, effectiveWin, overtimeStopped }) {
  const { t, locale, runRecord } = data;
  const { run, resources, synergies, feedback, rank } = view;
  const daysDone = (run.completedNodes || []).length;
  const otCleared = typeof run.overtimeCleared === 'number'
    ? run.overtimeCleared
    : ((run.mapDays || []).some((d) => d && (d.overtimeDay || 0) > 0)
      ? (run.mapDays || []).filter((d) => d && d.completed && (d.overtimeDay || 0) > 0).length
      : Math.max(0, daysDone - 5));
  const daysDoneFmt = formatUnit(locale, 'day', daysDone);
  const bestDaysFmt = formatUnit(locale, 'day', Math.max(daysDone, runRecord.bestDays));
  const synNames = (synergies || []).map((s) => s.name);
  const runRank = (rank && rank.rank) || (effectiveWin ? 'A' : 'C');
  const closedSnap = (overtimeStopped && run.lastClosedSnapshot && run.lastClosedSnapshot.days === daysDone)
    ? run.lastClosedSnapshot
    : null;
  const rankBreakdown = buildRankBreakdownSpec(view, { t, isDaily: false, effectiveWin, closedSnap });
  const displayHp = closedSnap ? closedSnap.repoHealth : resources.repoHealth;
  const displayScore = closedSnap ? closedSnap.score : ((rank && rank.score) || 0);
  const lockedFiveDayRank = run.fiveDayRank && run.fiveDayRank.rank ? run.fiveDayRank.rank : null;

  let causeText;
  if (won) {
    causeText = otCleared > 0
      ? t('runEndCauseOvertime', { days: formatUnit(locale, 'day', otCleared) })
      : t('runEndCauseWon');
  } else {
    const causeMap = {
      tornado: t('causeTornado'),
      misalignment: t('causeMisalignment'),
      deadline: t('runEndCauseDeadline', { n: run.day }),
      repoHealth: t('causeRepoHealth'),
    };
    const rawCause = causeMap[feedback.cause] || t('causeRepoHealth');
    causeText = overtimeStopped
      ? t('runEndCauseOvertimeStop', { reason: rawCause })
      : rawCause;
  }

  const factsList = [
    otCleared > 0
      ? t('runEndFactNodesOt', { days: daysDoneFmt, ot: formatUnit(locale, 'day', otCleared) })
      : t('runEndFactNodes', { days: daysDoneFmt }),
    synNames.length ? t('runEndFactSynergies', { list: synNames.join(', ') }) : t('runEndFactNoSynergies'),
    t('runEndFactRecord', { days: bestDaysFmt, seed: runRecord.bestSeed || run.seed }),
  ];
  if (lockedFiveDayRank && (overtimeStopped || otCleared > 0)) {
    factsList.unshift(t('runEndFactRankLocked', { rank: lockedFiveDayRank, score: displayScore }));
  }

  return {
    showTomorrowPlan: true,
    rankBreakdown,
    portrait: {
      speaker: effectiveWin ? 'matt' : (feedback.cause === 'tornado' ? 'bot' : 'matt'),
      emotion: effectiveWin ? 'approve' : (feedback.cause === 'tornado' ? 'tornado' : 'skeptic'),
    },
    seal: won
      ? (otCleared > 0 ? t('runEndSealOvertime', { days: daysDoneFmt.toUpperCase() }) : t('runEndSealWon'))
      : (overtimeStopped ? t('runEndSealOvertimeStop', { n: run.day }) : t('runEndSealLost', { n: run.day })),
    title: won
      ? t('runWonTitle')
      : (overtimeStopped ? t('runOvertimeStopTitle', { n: run.day }) : t('runLostTitle')),
    archetype: t('runEndArchetype', { seed: run.seed, days: bestDaysFmt }),
    cause: causeText,
    factsList,
    headSummary: effectiveWin
      ? {
          rankGlyph: runRank,
          metrics: [
            { label: t('tallyScore'), value: `${rankBreakdown.score}/${rankBreakdown.sThreshold}` },
            { label: t('meterRepoHealth'), value: `${displayHp}%` },
          ],
        }
      : {
          rankGlyph: `${daysDone}/5`,
          metrics: [
            { label: t('tallyScore'), value: `${rankBreakdown.score}/${rankBreakdown.sThreshold}` },
            { label: t('meterRepoHealth'), value: `${displayHp}%` },
          ],
          opts: {
            factual: true,
            stampSub: t('endStampDefeatSub'),
            stampCode: 'DEFEAT',
          },
        },
    tallyItems: [
      { label: t('tallyScore'), value: `${rankBreakdown.score} / ${rankBreakdown.sThreshold}` },
      { label: t('tallyDaysCleared'), value: daysDoneFmt },
      { label: t('meterRepoHealth'), value: `${toSafeNonNegInt(displayHp)}%` },
      { label: t('tallyRetroSynergies'), value: String((synergies || []).length) },
    ],
    debriefMode: 'full-run',
    footer: {
      showBossBtn: false,
      showDailyBtn: true,
      showArchiveBtn: false,
      showFreeRunBtn: false,
      showCodexBtn: true,
      showSameSeedBtn: true,
      sameSeedBtnText: t('runSameSeedBtn', { seed: run.seed }),
      showWatchEpilogueBtn: false,
      watchEpilogueText: t('watchEpilogueBtn'),
      showRetryLevelBtn: false,
      showResumeCampaignBtn: true,
      resumeCampaignText: t('runToCampaignBtn'),
      showRestartBtn: true,
      restartBtnText: t('runNewSeedBtn'),
      primaryBtn: 'restartBtn',
    },
  };
}

function buildCampaignEndSpec(view, { elements, data, commands }, { won }) {
  const {
    t,
    locale,
    peakContextK,
    hygieneFactKey,
    hasPreciseGlossaryWin,
    todayModifier,
  } = data;
  const { playClick, openEpilogueComic } = commands;
  const { campaign, resources, synergies, feedback, trail, epilogueTeamFates } = view;
  const partialWeek = campaign.startStage > 1;
  const stageRetries = toSafeNonNegInt(campaign.stageRetries);
  const weekL1 = toSafeNonNegInt(campaign.symptomHintsUsed);
  const weekL2 = toSafeNonNegInt(campaign.directHintsUsed);
  const autonomyFor = (l1, l2) => (l2 > 0
    ? t('autonomy_l2_used', { n: l2 })
    : (l1 > 0 ? t('autonomy_l1_only', { k: l1 }) : t('autonomy_no_hints')));

  const peakK = toSafeNonNegInt(campaign.peakContextK ?? peakContextK ?? resources.contextK);
  const peakStage = campaign.peakContextStage;
  const stagePeakK = toSafeNonNegInt((view.mission && view.mission.stagePeakTokens) ?? resources.contextK);
  const stageHoursLost = toSafeNonNegInt(view.mission && view.mission.stageHoursLostOnMistakes);
  const stageBounces = toSafeNonNegInt(view.mission && view.mission.stageReviewBounces);
  const riskEntries = toSafeNonNegInt(trail && trail.riskZoneEntries);
  const riskBuilds = toSafeNonNegInt(trail && trail.riskBuilds);
  const tornadoHits = toSafeNonNegInt(trail && trail.tornadoHits);
  const reviewBounces = toSafeNonNegInt(trail && trail.reviewBounces);
  const intercepts = toSafeNonNegInt(trail && trail.guardrailIntercepts);
  const installedCount = (synergies || []).length;
  const ep = campaign.epilogue;

  let portrait;
  let seal;
  let title;
  let archetype = null;
  let cause;
  let factsList = null;
  let factsText = null;
  let headSummary;
  let tallyItems;
  let afterRender = null;

  if (won) {
    portrait = { speaker: ep ? ep.speaker : 'lena', emotion: ep ? ep.emotion : 'happy' };
    seal = t('endSealCampaignWon');
    title = t('wonTitle');

    if (ep && !partialWeek) {
      archetype = t('endArchetypeLine', { title: ep.title, badge: ep.badge });
      cause = ep.summary;
    } else {
      cause = partialWeek ? t('lateStartFinish', { n: campaign.startStage }) : t('causeWin');
    }

    if (!partialWeek) {
      const contextFact = riskEntries === 0
        ? t('endFactContextClean')
        : (riskBuilds === 0
          ? t('endFactContextClearedBeforeCode', { e: riskEntries })
          : t('endFactContextRiskBuilds', { b: riskBuilds, r: reviewBounces }));

      const interceptCounts = (trail && trail.guardrailInterceptCounts && typeof trail.guardrailInterceptCounts === 'object')
        ? trail.guardrailInterceptCounts
        : {};
      const interceptedFiles = Object.entries(interceptCounts)
        .filter(([, cnt]) => Number(cnt) > 0)
        .map(([id]) => CAMPAIGN_RETRO_FILE_BY_ID[id] || id);
      const installedFiles = (synergies || [])
        .map((s) => s.envFile || CAMPAIGN_RETRO_FILE_BY_ID[s.id] || s.name)
        .filter(Boolean);
      const guardrailFact = interceptedFiles.length > 0
        ? t('endFactGuardrailsIntercepted', { files: interceptedFiles.join(', ') })
        : (installedFiles.length > 0
          ? t('endFactGuardrailsInstalled', { files: installedFiles.join(', ') })
          : t('endFactGuardrailsNone'));

      const hygieneFact = t(hygieneFactKey);
      const saving = trail?.bestSaving;
      const highlight = saving?.origin
        ? t('bestSaving', { ...saving, file: CAMPAIGN_RETRO_FILE_BY_ID[saving.chipId] })
        : hasPreciseGlossaryWin
          ? t('bestGlossary') : guardrailFact;
      factsList = [highlight, contextFact, hygieneFact];

      afterRender = () => {
        const { title: modTitle, desc: modDesc } = todayModifier || { title: '', desc: '' };
        const nextModesEl = document.querySelector('#next-modes');
        if (nextModesEl) {
          nextModesEl.hidden = false;
          nextModesEl.innerHTML = illustratedNotes([
            { art: getCodexCardArtPath('grill'), title: t('nextDaily', { title: modTitle }), text: modDesc },
            { art: 'assets/run-map/wayfinder_epic.webp', title: t('nextFree'), text: t('nextFreeDesc') },
            { art: 'assets/run-map/product_feature.webp', title: t('nextReplay'), text: t('nextReplayDesc') },
          ]);
        }

        if (elements.teamFates && Array.isArray(epilogueTeamFates)) {
          elements.teamFates.hidden = false;
          elements.teamFates.innerHTML =
            `<div class="fates-title">${escapeHtml(t('epilogueTeamFatesTitle'))}</div>`
            + `<div class="fates-grid">`
            + epilogueTeamFates.map((f) => `<div class="fate-item">`
              + `<img src="assets/characters/${f.speaker}-${PORTRAIT_FALLBACK_EMOTIONS[f.speaker][0]}.webp" alt="">`
              + `<div><strong>${escapeHtml(t(`speaker_${f.speaker}`))}:</strong> ${escapeHtml(f.text)}</div></div>`).join('')
            + `</div>`
            + `<div class="eval-glitch-line">${escapeHtml(t('epilogueEvalGlitchLine'))}</div>`
            + `<button type="button" class="end-inline-link" id="end-epilogue-comic-btn">${escapeHtml(t('watchEpilogueBtn'))}</button>`;
          const comicLink = elements.teamFates.querySelector('#end-epilogue-comic-btn');
          if (comicLink) {
            comicLink.addEventListener('click', () => {
              playClick();
              openEpilogueComic(ep ? ep.id : 'architect');
            });
          }
        }
      };
    } else {
      factsText = t('fullWeekRewards');
    }

    headSummary = {
      rankGlyph: `${campaign.stagesCleared}/${campaign.totalStages}`,
      metrics: [
        {
          label: t('endHeadAttemptsLabel'),
          value: stageRetries === 0 ? t('endHeadFirstTry') : t('endHeadRetries', { n: stageRetries }),
        },
        { label: t('endHeadAutonomyLabel'), value: autonomyFor(weekL1, weekL2) },
      ],
      opts: {
        factual: true,
        stampSub: t(campaign.ending?.stampKey || 'endStampShippedSub'),
        stampCode: campaign.ending?.outcome === 'stopped' ? 'HOLD' : 'SHIPPED',
      },
    };
    const peakTileVal = peakStage ? t('tallyPeakStageVal', { peak: peakK, s: peakStage }) : `${peakK}k`;
    tallyItems = [
      { label: t('tallyPeakStack'), value: peakTileVal },
      { label: t('tallyRiskAndTornado'), value: `${riskBuilds} · ${tornadoHits}` },
      { label: t('tallyGuardrails'), value: t('tallyGuardrailsVal', { installed: installedCount, n: intercepts }) },
      { label: t('tallyMattHints'), value: t('tallyMattUsage', { hints: weekL1, direct: weekL2 }) },
    ];
  } else {
    portrait = {
      speaker: feedback.cause === 'tornado' ? 'bot' : 'matt',
      emotion: feedback.cause === 'tornado' ? 'tornado' : 'skeptic',
    };
    seal = t('endSealStageLost', { n: campaign.stageNum });
    title = t('lostTitle');
    const causeMap = {
      tornado: t('causeTornado'),
      misalignment: t('causeMisalignment'),
      deadline: t('causeDeadline', { n: campaign.stageNum }),
      repoHealth: t('causeRepoHealth'),
    };
    cause = causeMap[feedback.cause] || t('causeDeadline', { n: campaign.stageNum });
    const errors = (view.debrief?.entries || []).filter((e) => e.hoursLost && !e.rolledBack);
    const decision = errors.find((e) => ['specUnneeded', 'ticketsRepeated', 'needSpecFirst'].includes(e.notice)) || errors[0];
    if (decision) {
      const reason = decision.notice === 'needSpecFirst' ? t('earlySlices') : decision.consequence;
      cause += ` ${t('retryDecision', { cmd: decision.actionCmd, hours: decision.hoursLost, reason })}`;
    }

    headSummary = {
      rankGlyph: t('endStampStageMain', { n: campaign.stageNum }),
      metrics: [
        { label: t('endHeadDeadlineLabel'), value: t('endHeadDeadlineMissed') },
        { label: t('endHeadAutonomyLabel'), value: autonomyFor(weekL1, weekL2) },
      ],
      opts: {
        factual: true,
        stampSub: t('endStampDeadlineSub'),
        stampCode: 'DEADLINE',
      },
    };
    tallyItems = [
      { label: t('tallyPeakStackStage'), value: `${stagePeakK}k` },
      { label: t('tallyMistakeHours'), value: formatUnit(locale, 'hour', stageHoursLost) },
      { label: t('tallyReviewBounces'), value: String(stageBounces) },
      { label: t('tallyGuardrails'), value: `${installedCount}/5` },
    ];
  }

  if (campaign.ending) {
    const end = campaign.ending;
    title = end.title;
    seal = t(end.stampKey);
    cause = end.next + (won ? '' : ` ${cause}`);
    if (won) {
      if (end.outcome === 'stopped') {
        portrait = { speaker: 'matt', emotion: 'calm' };
        archetype = !partialWeek
          ? t('endArchetypeLine', { title: t('endOutcomeHoldTitle'), badge: t(end.stampKey) })
          : null;
      } else if (end.outcome === 'debt') {
        portrait = { speaker: 'denis', emotion: 'rush' };
        archetype = ep && !partialWeek
          ? t('endArchetypeLine', { title: ep.title, badge: t('endOutcomeDebtBadge') })
          : null;
      } else if (end.outcome === 'controlled') {
        portrait = { speaker: ep ? ep.speaker : 'lena', emotion: ep ? ep.emotion : 'happy' };
      }
    }
  }

  const showSecretBoss = won && !partialWeek;
  return {
    showTomorrowPlan: true,
    portrait,
    seal,
    title,
    archetype,
    cause,
    factsList,
    factsText,
    headSummary,
    tallyItems,
    debriefMode: won ? 'end-campaign-win' : 'end-stage-defeat',
    afterRender,
    footer: {
      showBossBtn: showSecretBoss,
      bossBtnText: t('bossModeBtn'),
      showDailyBtn: showSecretBoss,
      showArchiveBtn: false,
      showFreeRunBtn: showSecretBoss,
      freeRunBtnText: t('toFreeRunCta'),
      showCodexBtn: true,
      showSameSeedBtn: won && !partialWeek,
      sameSeedBtnText: t('endReplaySameProjectBtn'),
      showWatchEpilogueBtn: false,
      watchEpilogueText: t('watchEpilogueBtn'),
      showRetryLevelBtn: !won,
      retryLevelText: !won ? t('retryStageBtn', { n: campaign.stageNum }) : undefined,
      showResumeCampaignBtn: false,
      showRestartBtn: true,
      restartBtnText: won ? t('endNewWeekShortBtn') : t('endRestartStage1Btn'),
      primaryBtn: showSecretBoss ? 'endDailyBtn' : (won ? 'restartBtn' : 'retryLevelBtn'),
    },
  };
}

function renderWorkflowRetrospective(container, workflow, t) {
  if (!container) return;
  if (!Array.isArray(workflow) || workflow.length === 0) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }
  const wasOpen = Boolean(container.querySelector('#demo-workflow')?.open);
  const usedRows = workflow.filter((row) => row && row.used);
  const altRows = workflow.filter((row) => row && !row.used);

  const renderRow = (row) => {
    const stageTag = row.stage
      ? `<span class="wf-stage">${escapeHtml(t('debriefStageBadge', { n: row.stage }))}</span>`
      : '';
    const sourceTag = row.source
      ? `<span class="wf-source">${escapeHtml(row.source)}</span>`
      : '';
    const detail = row.used ? row.result : (row.situation || row.result);
    return `<li class="wf-item${row.used ? ' is-used' : ' is-alt'}">`
      + `<div class="wf-item-head">${stageTag}<code class="wf-cmd">${escapeHtml(row.cmd)}</code>${sourceTag}</div>`
      + (detail ? `<p class="wf-item-body">${escapeHtml(detail)}</p>` : '')
      + `</li>`;
  };

  container.hidden = false;
  container.innerHTML =
    `<details id="demo-workflow" class="workflow-retro"${wasOpen ? ' open' : ''}>`
    + `<summary class="workflow-retro-summary">`
    + `<span>${escapeHtml(t('demoWorkflow'))}</span>`
    + `<span class="wf-count-pill">${usedRows.length}/${workflow.length}</span>`
    + `</summary>`
    + `<div class="workflow-retro-body">`
    + (usedRows.length
      ? `<div class="workflow-section"><h4>${escapeHtml(t('demoWorkflowUsed'))} (${usedRows.length})</h4>`
        + `<ul class="workflow-list">${usedRows.map(renderRow).join('')}</ul></div>`
      : '')
    + (altRows.length
      ? `<div class="workflow-section"><h4>${escapeHtml(t('demoAlternatives'))} (${altRows.length})</h4>`
        + `<ul class="workflow-list is-alt">${altRows.map(renderRow).join('')}</ul></div>`
      : '')
    + `</div>`
    + `</details>`;
}

export function renderEndModal({ elements, data, commands }) {
  const {
    view,
    t,
    visible,
    wasVisible,
    duelVerdict,
    duelNickname = '',
    earnedTrophies,
    tomorrowPlan,
  } = data;
  const {
    setEndWasVisible,
    playClick,
    openTrophiesModal,
    playOwnDailyForStreak,
    renderPortraitInto,
    renderTomorrowPlanInto,
    renderDebrief,
  } = commands;

  const { status, campaign, run, daily, boss } = view;
  const shouldShow = Boolean(visible);
  elements.end.hidden = !shouldShow;

  if (!shouldShow) {
    setEndWasVisible(false);
    return;
  }

  const won = status === 'won';
  const isDaily = Boolean(daily && daily.active);
  const isBoss = Boolean(boss && boss.active);
  const isRun = Boolean(run && run.active);
  const overtimeStopped = Boolean(isRun && !won && (run.overtimeStopped || run.victoryLocked));
  const effectiveWin = won || overtimeStopped;
  const isShipWeekEnd = !isBoss && !isDaily && !isRun;
  const isSmallMobile = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(max-width: 780px)').matches
    : false;
  const shouldCollapsePlan = (isShipWeekEnd && !won) || isSmallMobile;

  const fold = document.querySelector('#plan-fold');
  if (fold) {
    fold.hidden = isBoss;
    fold.classList.toggle('can-fold', shouldCollapsePlan);
    if (!wasVisible) fold.open = !shouldCollapsePlan;
    else if (!shouldCollapsePlan && effectiveWin) fold.open = true;
  }
  const nextModes = document.querySelector('#next-modes');
  if (nextModes) nextModes.hidden = true;

  elements.end.classList.toggle('lost', !effectiveWin);
  elements.end.classList.toggle('is-boss-win', Boolean(isBoss && won));
  elements.end.classList.toggle('is-boss-defeat', Boolean(isBoss && !won));
  elements.end.classList.toggle('is-ship-week-v2', isShipWeekEnd);
  elements.end.classList.toggle('is-daily-end', isDaily);
  elements.end.classList.toggle('is-run-end', isRun);

  // Restore permanent structural sections (defense-in-depth after offline fallback)
  if (elements.rankStamp) elements.rankStamp.hidden = false;
  if (elements.headMetrics) elements.headMetrics.hidden = false;
  if (elements.tally) elements.tally.hidden = false;
  if (elements.debrief) elements.debrief.hidden = false;

  // Reset optional mode-specific blocks before filling
  if (elements.restartBtn) elements.restartBtn.hidden = false;
  if (elements.teamFates) { elements.teamFates.hidden = true; elements.teamFates.innerHTML = ''; }
  if (elements.bossCertBox) { elements.bossCertBox.hidden = true; elements.bossCertBox.innerHTML = ''; }
  if (elements.duelVerdict) { elements.duelVerdict.hidden = true; elements.duelVerdict.innerHTML = ''; }
  if (elements.rankBreakdown) { elements.rankBreakdown.hidden = true; elements.rankBreakdown.innerHTML = ''; }
  if (elements.workflowBox) { elements.workflowBox.hidden = true; elements.workflowBox.innerHTML = ''; }
  elements.dailyShareBox.hidden = true;
  if (elements.dailyShareCopyBtn && elements.dailyShareBox) {
    const shareBtnsWrap = elements.dailyShareBox.querySelector('.daily-share-btns');
    if (shareBtnsWrap && elements.dailyShareCopyBtn.parentElement !== shareBtnsWrap) {
      shareBtnsWrap.appendChild(elements.dailyShareCopyBtn);
    }
  }

  if (elements.viralBar) {
    const showViral = effectiveWin && !(isShipWeekEnd && campaign && campaign.startStage > 1);
    const showDuel = Boolean(effectiveWin && (isDaily || isRun));
    elements.viralBar.hidden = !showViral;
    if (elements.sharePngBtn) elements.sharePngBtn.hidden = !showViral;
    if (elements.duelBtn) elements.duelBtn.hidden = !showDuel;
    if (elements.duelNickRow) elements.duelNickRow.hidden = !showDuel;
    if (elements.duelNickInput) {
      elements.duelNickInput.placeholder = t('duelNickPlaceholder');
      if (document.activeElement !== elements.duelNickInput) {
        elements.duelNickInput.value = duelNickname || '';
      }
    }
  }

  // Duel verdict comparison when playing a colleague's ?challenge=<base64>
  if (elements.duelVerdict && duelVerdict && duelVerdict.visible) {
    elements.duelVerdict.hidden = false;
    const verdictClass = duelVerdict.outcome === 'beat'
      ? 'is-beat'
      : duelVerdict.outcome === 'draw'
        ? 'is-draw'
        : 'is-behind';
    elements.duelVerdict.className = `end-duel-verdict ${verdictClass}`;
    elements.duelVerdict.dataset.outcome = duelVerdict.outcome || 'behind';
    const sGoalSummary = t('duelVerdictGoalsPair', {
      myRank: duelVerdict.validFinish ? duelVerdict.myRank : '—',
      myScore: duelVerdict.myScore,
      sThreshold: duelVerdict.sThreshold,
      targetScore: duelVerdict.targetScore,
      targetRank: duelVerdict.targetRank,
    });
    const guestDailyCtaHtml = isDaily
      ? `<div class="end-duel-guest-row">`
        + `<span class="end-duel-guest-note">${escapeHtml(t('duelGuestDailyEndNote'))}</span>`
        + `<button type="button" class="ga-button tab-btn end-duel-own-daily-btn" id="end-guest-own-daily-btn">${escapeHtml(t('duelGuestPlayOwnDailyBtn'))}</button>`
        + `</div>`
      : '';
    elements.duelVerdict.innerHTML =
      `<div class="end-duel-verdict-main">${escapeHtml(duelVerdict.text)}</div>`
      + `<div class="end-duel-verdict-goals">${escapeHtml(sGoalSummary)}</div>`
      + guestDailyCtaHtml;
    const ownBtn = elements.duelVerdict.querySelector('#end-guest-own-daily-btn');
    if (ownBtn && typeof playOwnDailyForStreak === 'function') {
      ownBtn.addEventListener('click', () => {
        playClick();
        playOwnDailyForStreak();
      });
    }
  }

  // Newly unlocked trophies banner on end screen (visible across all modes)
  if (elements.trophiesBox) {
    if (Array.isArray(earnedTrophies) && earnedTrophies.length > 0) {
      elements.trophiesBox.hidden = false;
      const itemsHtml = earnedTrophies.map((id) => (
        `<li class="end-trophy-item"><span class="end-trophy-lead"><img class="end-trophy-art" src="assets/trophies/${escapeHtml(id)}.webp" alt="" decoding="async" width="24" height="24"><strong>${escapeHtml(t(`trophy_${id}_title`))}</strong></span><span class="end-trophy-reward">— ${escapeHtml(t(`trophy_${id}_reward`))}</span></li>`
      )).join('');
      elements.trophiesBox.innerHTML =
        `<div class="end-trophies-head">`
        + `<span class="end-trophies-title">🏆 ${escapeHtml(t('endTrophiesTitle'))}</span>`
        + `</div>`
        + `<ul class="end-trophies-list">${itemsHtml}</ul>`
        + `<button type="button" class="ga-button tab-btn" id="end-trophies-btn">${escapeHtml(t('endTrophiesBtn'))}</button>`;
      const openBtn = elements.trophiesBox.querySelector('#end-trophies-btn');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          playClick();
          openTrophiesModal();
        });
      }
    } else {
      elements.trophiesBox.hidden = true;
      elements.trophiesBox.innerHTML = '';
    }
  }

  const flags = { won, effectiveWin, overtimeStopped };
  const bag = { elements, data, commands };
  const spec = isBoss
    ? buildBossEndSpec(view, bag, flags)
    : isDaily
      ? buildDailyEndSpec(view, bag, flags)
      : isRun
        ? buildRunEndSpec(view, bag, flags)
        : buildCampaignEndSpec(view, bag, flags);

  // Tomorrow's Plan on both victory (incl. locked Overtime stop) and defeat across Ship Week / Run / Daily
  if (spec.showTomorrowPlan) {
    renderTomorrowPlanInto(elements.tomorrowPlanBox, tomorrowPlan || null);
  } else {
    renderTomorrowPlanInto(elements.tomorrowPlanBox, null);
  }

  // Fictional Ship Week retrospective belongs cleanly in the results column, separate from Tomorrow's Plan.
  renderWorkflowRetrospective(
    elements.workflowBox,
    (isShipWeekEnd && won && tomorrowPlan && Array.isArray(tomorrowPlan.workflow)) ? tomorrowPlan.workflow : null,
    t,
  );

  // Shared header, portrait, cause, facts, tally & debrief rendering
  renderPortraitInto(elements.portrait, spec.portrait.speaker, spec.portrait.emotion);
  elements.seal.textContent = spec.seal;
  elements.title.textContent = spec.title;
  if (spec.archetype) {
    elements.archetype.hidden = false;
    elements.archetype.textContent = spec.archetype;
  } else {
    elements.archetype.hidden = true;
  }
  elements.cause.textContent = spec.cause;

  if (elements.rankBreakdown) {
    if (spec.rankBreakdown) {
      const rb = spec.rankBreakdown;
      elements.rankBreakdown.hidden = false;
      elements.rankBreakdown.className = `end-rank-breakdown is-${rb.tone}`;
      elements.rankBreakdown.dataset.score = String(rb.score);
      elements.rankBreakdown.dataset.sThreshold = String(rb.sThreshold);
      elements.rankBreakdown.dataset.failedChecks = rb.failedKeys.join(',');
      elements.rankBreakdown.innerHTML =
        `<div class="end-rank-breakdown-score">${escapeHtml(rb.scoreLine)}</div>`
        + `<div class="end-rank-breakdown-checks">${escapeHtml(rb.statusLine)}</div>`;
    } else {
      elements.rankBreakdown.hidden = true;
      elements.rankBreakdown.innerHTML = '';
    }
  }

  if (Array.isArray(spec.factsList) && spec.factsList.length > 0) {
    elements.facts.hidden = false;
    elements.facts.innerHTML = spec.factsList.map((f) => `<li>${escapeHtml(f)}</li>`).join('');
  } else if (spec.factsText) {
    elements.facts.hidden = false;
    elements.facts.textContent = spec.factsText;
  } else {
    elements.facts.hidden = true;
    elements.facts.innerHTML = '';
  }

  setEndHeadSummary(elements, spec.headSummary.rankGlyph, spec.headSummary.metrics, spec.headSummary.opts);
  renderTallyItems(elements.tally, spec.tallyItems);

  if (spec.debriefMode === 'none') {
    elements.debrief.innerHTML = '';
  } else {
    renderDebrief(elements.debrief, spec.debriefMode);
  }

  if (typeof spec.afterRender === 'function') {
    spec.afterRender();
  }

  applyEndFooterButtons(elements, spec.footer);

  if (elements.scrollHint) {
    elements.scrollHint.textContent = (isShipWeekEnd && !won)
      ? t('end_scroll_hint_defeat')
      : t('plan_scroll_hint');
  }

  if (!wasVisible) {
    setEndWasVisible(true);
    if (elements.bodyScroll) elements.bodyScroll.scrollTop = 0;
    elements.end.scrollTop = 0;
    const primary = elements.end.querySelector('button[data-primary]:not([hidden])') || elements.end.querySelector('button:not([hidden])');
    if (primary) primary.focus({ preventScroll: true });
  }
  requestAnimationFrame(() => updateEndScrollHint(elements));
}
