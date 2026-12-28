// =========================================================
// MOTION & ON-DEMAND 2D CANVAS VFX ENGINE (Ticket 08)
// - Sleeps at rest (rafId === null, 0 FPS, 0% CPU)
// - DPR capped at 1.5 for mobile WebView performance
// - Cached offscreen particle sprites (0 runtime canvas blur)
// - Particle caps: <= 36 desktop / <= 24 mobile
// - Flash rate limit: <= 3 flashes/s (WCAG 2.3.1)
// - Clean immediate interruption on next click (never blocks input)
// - Honest prefers-reduced-motion: reduce & ?fast=1 degradation
// - Quiet idle-prefetch strictly gated on !navigator.connection?.saveData
// =========================================================

export const IDLE_PREFETCH_NIGHT_BOUNDARIES = [
  'assets/boundaries/clear-night.webp',
  'assets/boundaries/handoff-night.webp',
  'assets/boundaries/subagent-night.webp',
  'assets/boundaries/compact-night.webp',
];

export const IDLE_PREFETCH_NEAR_CARDS = [
  'assets/cards/to-spec.webp',
  'assets/cards/to-tickets.webp',
  'assets/cards/implement.webp',
  'assets/cards/implement-spec.webp',
  'assets/cards/retro.webp',
  'assets/cards/denis-hack.webp',
];

export function getModeIdlePrefetchUrls(mode = 'campaign') {
  if (mode === 'boss') return [];
  if (mode === 'run' || mode === 'daily') {
    return [...IDLE_PREFETCH_NIGHT_BOUNDARIES, ...IDLE_PREFETCH_NEAR_CARDS];
  }
  // Ship Week campaign never uses Denis's Shortcut (denis-hack.webp).
  return [
    ...IDLE_PREFETCH_NIGHT_BOUNDARIES,
    ...IDLE_PREFETCH_NEAR_CARDS.filter((u) => !u.endsWith('/denis-hack.webp')),
  ];
}

import { FALLBACK_CJK_STACK, readCssFontVar } from './ui-shared.js';

export { FALLBACK_CJK_STACK };

const MAX_PARTICLES_DESKTOP = 36;
const MAX_PARTICLES_MOBILE = 24;
const MAX_FLASHES_PER_SEC = 3;
const FLASH_WINDOW_MS = 1000;

const FALLBACK_DISPLAY_FONT = `"Oswald", ${FALLBACK_CJK_STACK}, system-ui, sans-serif`;
const FALLBACK_UI_FONT = `"Onest", ${FALLBACK_CJK_STACK}, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
const FALLBACK_MONO_FONT = `"JetBrains Mono", ${FALLBACK_CJK_STACK}, ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace`;

export function resolveStampFontStack(win = null, doc = null) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  const d = doc || (typeof document !== 'undefined' ? document : null);
  const rootEl = d && d.documentElement ? d.documentElement : null;
  let rootStyles = null;
  if (w && typeof w.getComputedStyle === 'function' && rootEl) {
    try {
      rootStyles = w.getComputedStyle(rootEl);
    } catch {
      rootStyles = null;
    }
  }
  const cjkFallback = readCssFontVar(rootStyles, '--ga-cjk-fallback', FALLBACK_CJK_STACK, FALLBACK_CJK_STACK);
  const rawDisplay = readCssFontVar(rootStyles, '--ga-font', `"Oswald", ${cjkFallback}, system-ui, sans-serif`, cjkFallback);
  const rawUi = readCssFontVar(rootStyles, '--ga-ui-font', `"Onest", ${cjkFallback}, system-ui, sans-serif`, cjkFallback);
  const rawMono = readCssFontVar(rootStyles, '--ga-mono-font', `"JetBrains Mono", ${cjkFallback}, ui-monospace, Menlo, monospace`, cjkFallback);
  const ensureCjk = (stack) => (stack.includes('PingFang') || stack.includes('Noto Sans') || stack.includes(cjkFallback)
    ? stack
    : `${stack}, ${cjkFallback}`);
  return {
    cjkFallback,
    display: ensureCjk(rawDisplay || FALLBACK_DISPLAY_FONT),
    ui: ensureCjk(rawUi || FALLBACK_UI_FONT),
    mono: ensureCjk(rawMono || FALLBACK_MONO_FONT),
  };
}

export const MID_STAGE_EVENT_VFX_PROFILES = {
  oauth_wall: {
    id: 'oauth_wall',
    ring: '#56c2d6',
    ringR: 72,
    primarySprite: 'teal',
    secondarySprite: 'dotGold',
    gravity: 130,
    stampBg: '#1c4b59',
    stampFg: '#ffe174',
    shakeAmp: 5,
    shakeDir: -1,
  },
  jargon_burst: {
    id: 'jargon_burst',
    ring: '#c084fc',
    ringR: 76,
    primarySprite: 'purple',
    secondarySprite: 'dotSmoke',
    gravity: 95,
    stampBg: '#553061',
    stampFg: '#fff5cc',
    shakeAmp: 6,
    shakeDir: 1,
  },
  debt_spike: {
    id: 'debt_spike',
    ring: '#f59e0b',
    ringR: 78,
    primarySprite: 'amber',
    secondarySprite: 'dotRed',
    gravity: 215,
    stampBg: '#842950',
    stampFg: '#ffe174',
    shakeAmp: 7,
    shakeDir: -1,
  },
};

const MID_STAGE_EVENT_FALLBACK_PROFILES = [
  {
    id: 'incident_coral',
    ring: '#ff7a6b',
    ringR: 74,
    primarySprite: 'coral',
    secondarySprite: 'dotGold',
    gravity: 175,
    stampBg: '#a7353a',
    stampFg: '#fff5cc',
    shakeAmp: 6,
    shakeDir: -1,
  },
  {
    id: 'incident_teal',
    ring: '#3be0b2',
    ringR: 72,
    primarySprite: 'emerald',
    secondarySprite: 'dotMint',
    gravity: 140,
    stampBg: '#20584d',
    stampFg: '#ffe174',
    shakeAmp: 5,
    shakeDir: 1,
  },
  {
    id: 'incident_amber',
    ring: '#ffe174',
    ringR: 74,
    primarySprite: 'amber',
    secondarySprite: 'dotSmoke',
    gravity: 165,
    stampBg: '#241f3a',
    stampFg: '#ffe174',
    shakeAmp: 6,
    shakeDir: -1,
  },
];

export function getMidStageEventVfxProfile(eventId = '') {
  const key = String(eventId || '').trim().toLowerCase();
  if (key && MID_STAGE_EVENT_VFX_PROFILES[key]) {
    return MID_STAGE_EVENT_VFX_PROFILES[key];
  }
  if (!key) return MID_STAGE_EVENT_FALLBACK_PROFILES[0];
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = ((hash * 31) + key.charCodeAt(i)) >>> 0;
  }
  const base = MID_STAGE_EVENT_FALLBACK_PROFILES[hash % MID_STAGE_EVENT_FALLBACK_PROFILES.length];
  return { ...base, id: key };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const rad = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export class MotionVfxEngine {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.win = opts.win || (typeof window !== 'undefined' ? window : null);
    this.doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    this.ctx = canvas && typeof canvas.getContext === 'function'
      ? canvas.getContext('2d', { alpha: true })
      : null;
    this.onTelemetry = typeof opts.onTelemetry === 'function' ? opts.onTelemetry : (() => {});
    this.onReduced = typeof opts.onReduced === 'function' ? opts.onReduced : null;
    this._isReducedFn = typeof opts.isReduced === 'function' ? opts.isReduced : (() => false);
    this._isMobileFn = typeof opts.isMobile === 'function'
      ? opts.isMobile
      : (() => Boolean(this.win && this.win.innerWidth <= 780));
    this._nowFn = typeof opts.now === 'function'
      ? opts.now
      : (() => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now()));

    this.particles = [];
    this.arcs = [];
    this.stamps = [];
    this.drones = [];
    this.rings = [];
    this.shakes = [];
    this._flashTimestamps = [];

    this.rafId = null;
    this.lastTs = 0;
    this.hitStopUntil = 0;
    this.speed = 1;
    this.width = 1;
    this.height = 1;
    this.dpr = Math.min((this.win && this.win.devicePixelRatio) || 1, 1.5);
    this.sprites = this._buildOffscreenSprites();
    this._fontStacks = resolveStampFontStack(this.win, this.doc);

    if (this.canvas) {
      this.canvas.hidden = true;
    }
    this.resize();
  }

  getStampFontStack(variant = 'display') {
    if (!this._fontStacks) {
      this._fontStacks = resolveStampFontStack(this.win, this.doc);
    }
    if (variant === 'ui') return this._fontStacks.ui;
    if (variant === 'mono') return this._fontStacks.mono;
    return this._fontStacks.display;
  }

  isReduced() {
    return Boolean(this._isReducedFn());
  }

  maxParticles() {
    return this._isMobileFn() ? MAX_PARTICLES_MOBILE : MAX_PARTICLES_DESKTOP;
  }

  activeEffectCount() {
    return this.particles.length
      + this.arcs.length
      + this.stamps.length
      + this.drones.length
      + this.rings.length
      + this.shakes.length;
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const rect = (!this.canvas.hidden && typeof this.canvas.getBoundingClientRect === 'function')
      ? this.canvas.getBoundingClientRect()
      : null;
    const hasDisplayedRect = Boolean(rect && rect.width > 0 && rect.height > 0);
    const rawW = hasDisplayedRect ? rect.width : ((this.win && this.win.innerWidth) || 1);
    const rawH = hasDisplayedRect ? rect.height : ((this.win && this.win.innerHeight) || 1);
    this.width = Math.max(1, Math.round(rawW));
    this.height = Math.max(1, Math.round(rawH));
    this.dpr = Math.min((this.win && this.win.devicePixelRatio) || 1, 1.5);
    const tw = Math.round(this.width * this.dpr);
    const th = Math.round(this.height * this.dpr);
    if (this.canvas.width !== tw || this.canvas.height !== th) {
      this.canvas.width = tw;
      this.canvas.height = th;
    }
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._fontStacks = resolveStampFontStack(this.win, this.doc);
  }

  clearAll() {
    this.particles.length = 0;
    this.arcs.length = 0;
    this.stamps.length = 0;
    this.drones.length = 0;
    this.rings.length = 0;
    for (const s of this.shakes) {
      if (s.el && s.el.style) s.el.style.transform = '';
    }
    this.shakes.length = 0;
    this.hitStopUntil = 0;
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
    this._stopLoop();
  }

  _canRecordFlash(nowTs) {
    const cutoff = nowTs - FLASH_WINDOW_MS;
    while (this._flashTimestamps.length > 0 && this._flashTimestamps[0] < cutoff) {
      this._flashTimestamps.shift();
    }
    if (this._flashTimestamps.length >= MAX_FLASHES_PER_SEC) {
      return false;
    }
    this._flashTimestamps.push(nowTs);
    return true;
  }

  _buildOffscreenSprites() {
    if (!this.doc || typeof this.doc.createElement !== 'function') return {};
    const makeDot = (color, stroke) => {
      const c = this.doc.createElement('canvas');
      c.width = 24;
      c.height = 24;
      const x = c.getContext('2d');
      if (!x) return c;
      x.beginPath();
      x.arc(12, 12, 8, 0, Math.PI * 2);
      x.fillStyle = color;
      x.fill();
      if (stroke) {
        x.lineWidth = 2.5;
        x.strokeStyle = stroke;
        x.stroke();
      }
      return c;
    };
    const makeStar = (color) => {
      const c = this.doc.createElement('canvas');
      c.width = 28;
      c.height = 28;
      const x = c.getContext('2d');
      if (!x) return c;
      x.translate(14, 14);
      x.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? 11 : 4.5;
        const a = (i * Math.PI) / 4;
        if (i === 0) x.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      x.closePath();
      x.fillStyle = color;
      x.fill();
      x.lineWidth = 2;
      x.strokeStyle = '#241f3a';
      x.stroke();
      return c;
    };
    return {
      gold: makeStar('#ffe174'),
      emerald: makeStar('#3be0b2'),
      crimson: makeStar('#ff5c62'),
      coral: makeStar('#ff7a6b'),
      teal: makeStar('#56c2d6'),
      amber: makeStar('#f59e0b'),
      purple: makeStar('#c084fc'),
      dotGold: makeDot('#ffe174', '#241f3a'),
      dotMint: makeDot('#3be0b2', '#151126'),
      dotRed: makeDot('#ff5c62', '#241f3a'),
      dotCoral: makeDot('#ff7a6b', '#241f3a'),
      dotSmoke: makeDot('rgba(195,190,210,0.85)', null),
    };
  }

  _ensureLoop() {
    if (this.isReduced() || this.rafId !== null || !this.win) return;
    if (this.canvas && this.canvas.hidden) {
      this.canvas.hidden = false;
      this.resize();
    }
    this.lastTs = this._nowFn();
    this.rafId = this.win.requestAnimationFrame((ts) => this._tick(ts));
  }

  _stopLoop() {
    if (this.rafId !== null && this.win && typeof this.win.cancelAnimationFrame === 'function') {
      this.win.cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    if (this.canvas) {
      this.canvas.hidden = true;
    }
    this.onTelemetry({ active: false, count: 0, frameMs: 0, dpr: this.dpr });
  }

  triggerHitStop(ms = 45) {
    if (this.isReduced()) return;
    const scaled = ms / this.speed;
    const deadline = this._nowFn() + scaled;
    if (deadline > this.hitStopUntil) {
      this.hitStopUntil = deadline;
    }
  }

  shakeElement(el, ampPx = 8, durationMs = 280, dirX = -1, maxDeg = 1) {
    if (!el || this.isReduced()) return;
    const capAmp = Math.min(Math.max(0, ampPx), 8);
    const capDeg = Math.min(Math.max(0, maxDeg), 1);
    const existing = this.shakes.find((s) => s.el === el);
    if (existing) {
      existing.amp = Math.max(existing.amp, capAmp);
      existing.maxDeg = Math.max(existing.maxDeg, capDeg);
      existing.elapsed = 0;
      existing.dur = durationMs / this.speed;
      existing.dirX = dirX;
    } else {
      this.shakes.push({
        el,
        amp: capAmp,
        maxDeg: capDeg,
        elapsed: 0,
        dur: durationMs / this.speed,
        dirX,
      });
    }
    this._ensureLoop();
  }

  spawnBurst(x, y, {
    count = 12,
    kind = 'gold',
    speedMin = 65,
    speedMax = 210,
    gravity = 240,
    spread = Math.PI * 2,
    baseAngle = 0,
  } = {}) {
    if (this.isReduced() || !this.ctx) return;
    const budget = this.maxParticles();
    const sprite = this.sprites[kind] || this.sprites.gold;
    const desired = Math.min(Math.max(0, count), budget);
    const available = Math.max(0, budget - this.particles.length);
    const toSpawn = Math.min(desired, available);
    if (toSpawn <= 0) return;

    for (let i = 0; i < toSpawn; i++) {
      const ang = baseAngle + (Math.random() - 0.5) * spread;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 36,
        gravity,
        size: 10 + Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        life: 0,
        maxLife: (260 + Math.random() * 220) / this.speed,
        sprite,
      });
    }
    this._ensureLoop();
  }

  spawnRing(x, y, color = '#ffe174', maxR = 60, durationMs = 280) {
    if (this.isReduced() || !this.ctx) return;
    if (!this._canRecordFlash(this._nowFn())) return;
    this.rings.push({ x, y, color, maxR, life: 0, dur: durationMs / this.speed });
    this._ensureLoop();
  }

  spawnComicStamp(x, y, text, bg = '#ffe174', fg = '#241f3a', durationMs = 640) {
    if (this.isReduced() || !this.ctx || !text) return;
    // Short seals can stay in the narrow phone flask without covering the feedback strip.
    const margin = String(text).length <= 2 ? 32 : 88;
    const cx = Math.max(margin, Math.min(Math.max(margin, this.width - margin), x));
    const cy = Math.max(42, Math.min(Math.max(42, this.height - 42), y));
    this.stamps.push({
      x: cx,
      y: cy,
      text: String(text),
      bg,
      fg,
      rot: (Math.random() - 0.5) * 0.14,
      life: 0,
      dur: durationMs / this.speed,
    });
    this._ensureLoop();
  }

  _resolveImpactPoint(opts = {}, defaultYRatio = 0.34) {
    const x = Number.isFinite(opts.x) ? opts.x : Math.round(this.width * 0.5);
    const y = Number.isFinite(opts.y) ? opts.y : Math.round(Math.max(84, this.height * defaultYRatio));
    return { x, y };
  }

  triggerCapriceComplete(label = '', opts = {}) {
    const { x, y } = this._resolveImpactPoint(opts, 0.32);
    const text = label ? String(label) : '';
    if (this.isReduced() || !this.ctx) {
      return { type: 'caprice_complete', x, y, label: text, reduced: true };
    }
    this.triggerHitStop(35);
    this.spawnRing(x, y, '#ff7a6b', 64, 300);
    this.spawnBurst(x, y, { count: 10, kind: 'coral', speedMin: 70, speedMax: 195, gravity: 170 });
    this.spawnBurst(x, y, { count: 10, kind: 'gold', speedMin: 85, speedMax: 225, gravity: 150 });
    if (opts.shakeEl) {
      this.shakeElement(opts.shakeEl, 4, 200, 1, 0.5);
    }
    if (text) {
      this.spawnComicStamp(x, y - 24, text, '#ffe174', '#241f3a', opts.durationMs ?? 760);
    }
    return { type: 'caprice_complete', x, y, label: text, reduced: false };
  }

  triggerMidStageEvent(eventId = '', label = '', opts = {}) {
    const profile = getMidStageEventVfxProfile(eventId);
    const { x, y } = this._resolveImpactPoint(opts, 0.34);
    const text = label ? String(label) : '';
    if (this.isReduced() || !this.ctx) {
      return { type: 'mid_stage_event', eventId: profile.id, x, y, label: text, reduced: true };
    }
    this.triggerHitStop(45);
    this.spawnRing(x, y, profile.ring, profile.ringR, 300);
    this.spawnBurst(x, y, { count: 10, kind: profile.primarySprite, speedMin: 70, speedMax: 210, gravity: profile.gravity });
    this.spawnBurst(x, y, { count: 6, kind: profile.secondarySprite, speedMin: 50, speedMax: 160, gravity: Math.round(profile.gravity * 0.7) });
    if (opts.shakeEl) {
      this.shakeElement(opts.shakeEl, profile.shakeAmp, 240, profile.shakeDir, 0.8);
    }
    if (text) {
      this.spawnComicStamp(x, y - 22, text, profile.stampBg, profile.stampFg, opts.durationMs ?? 780);
    }
    return { type: 'mid_stage_event', eventId: profile.id, x, y, label: text, reduced: false };
  }

  triggerDenisBomb(label = '', opts = {}) {
    const { x, y } = this._resolveImpactPoint(opts, 0.42);
    const text = label ? String(label) : '';
    if (this.isReduced() || !this.ctx) {
      return { type: 'denis_bomb', x, y, label: text, reduced: true };
    }
    this.triggerHitStop(55);
    this.spawnRing(x, y, '#ff5c62', 86, 340);
    this.spawnBurst(x, y, { count: 10, kind: 'crimson', speedMin: 100, speedMax: 255, gravity: 210 });
    this.spawnBurst(x, y, { count: 8, kind: 'gold', speedMin: 90, speedMax: 230, gravity: 180 });
    this.spawnBurst(x, y, { count: 6, kind: 'dotSmoke', speedMin: 35, speedMax: 120, gravity: -55 });
    const shakeTarget = opts.shakeEl !== undefined
      ? opts.shakeEl
      : (this.doc && typeof this.doc.getElementById === 'function'
        ? (this.doc.getElementById('bot-world') || this.doc.getElementById('stage') || null)
        : null);
    if (shakeTarget) {
      this.shakeElement(shakeTarget, 7, 280, -1, 0.9);
    }
    if (text) {
      this.spawnComicStamp(x, y - 26, text, '#b81d26', '#ffffff', opts.durationMs ?? 820);
    }
    return { type: 'denis_bomb', x, y, label: text, reduced: false };
  }

  spawnArcProjectile(from, to, {
    color = '#ffe174',
    stroke = '#241f3a',
    label = '',
    durationMs = 260,
    lift = 70,
    style = 'card',
    onArrive = null,
  } = {}) {
    if (this.isReduced() || !this.ctx) {
      if (typeof onArrive === 'function') onArrive();
      return;
    }
    const dur = durationMs / this.speed;
    const mx = (from.x + to.x) * 0.5;
    const my = Math.min(from.y, to.y) - lift;
    this.arcs.push({
      from,
      to,
      mx,
      my,
      color,
      stroke,
      label,
      style,
      life: 0,
      dur,
      onArrive,
      arrived: false,
      trail: [],
    });
    this._ensureLoop();
  }

  spawnDroneMission(from, target, outPoint, { onGrab = null, onReturn = null } = {}) {
    if (this.isReduced() || !this.ctx) {
      if (typeof onGrab === 'function') onGrab();
      if (typeof onReturn === 'function') onReturn();
      return;
    }
    this.drones.push({
      from,
      target,
      outPoint,
      life: 0,
      dur: 840 / this.speed,
      grabbed: false,
      returned: false,
      onGrab,
      onReturn,
    });
    this._ensureLoop();
  }

  _tick(ts) {
    if (this.isReduced()) {
      this.clearAll();
      if (this.onReduced) this.onReduced();
      return;
    }
    const frameStart = this._nowFn();
    const rawDt = Math.min(48, Math.max(1, ts - this.lastTs));
    this.lastTs = ts;

    // 1. Damped chassis shake runs even during hit-stop
    for (let i = this.shakes.length - 1; i >= 0; i--) {
      const s = this.shakes[i];
      s.elapsed += rawDt;
      const t = Math.min(1, s.elapsed / s.dur);
      if (t >= 1) {
        if (s.el && s.el.style) s.el.style.transform = '';
        this.shakes.splice(i, 1);
      } else {
        const decay = (1 - t) * (1 - t);
        const wave = Math.sin(t * Math.PI * 6.5);
        const dx = wave * s.amp * decay * s.dirX;
        const dy = Math.cos(t * Math.PI * 5.2) * (s.amp * 0.42) * decay;
        const rot = wave * Math.min(1, s.maxDeg) * 0.85 * decay * s.dirX;
        if (s.el && s.el.style) {
          s.el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
        }
      }
    }

    const inHitStop = ts < this.hitStopUntil;
    const dt = inHitStop ? 0 : rawDt;
    const dtSec = (dt / 1000) * this.speed;

    const ctx = this.ctx;
    if (ctx) {
      ctx.clearRect(0, 0, this.width, this.height);

      // 2. Expanding rings
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life += dt;
        const p = Math.min(1, r.life / r.dur);
        const ease = 1 - Math.pow(1 - p, 3);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.beginPath();
        ctx.arc(r.x, r.y, 10 + ease * r.maxR, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(1.5, 4.5 * (1 - p));
        ctx.strokeStyle = r.color;
        ctx.stroke();
        ctx.restore();
        if (p >= 1) this.rings.splice(i, 1);
      }

      // 3. Quadratic arc projectiles (card, envelope, lightning, minibot)
      for (let i = this.arcs.length - 1; i >= 0; i--) {
        const a = this.arcs[i];
        a.life += dt;
        const p = Math.min(1, a.life / a.dur);
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const inv = 1 - e;
        const x = inv * inv * a.from.x + 2 * inv * e * a.mx + e * e * a.to.x;
        const y = inv * inv * a.from.y + 2 * inv * e * a.my + e * e * a.to.y;
        a.trail.push({ x, y });
        if (a.trail.length > 8) a.trail.shift();

        ctx.save();
        if (a.style === 'lightning') {
          ctx.beginPath();
          ctx.moveTo(a.from.x, a.from.y);
          const steps = 6;
          for (let k = 1; k <= steps; k++) {
            const tp = (k / steps) * e;
            const ti = 1 - tp;
            const jitterX = k < steps ? (Math.random() - 0.5) * 16 : 0;
            const jitterY = k < steps ? (Math.random() - 0.5) * 16 : 0;
            const jx = ti * ti * a.from.x + 2 * ti * tp * a.mx + tp * tp * a.to.x + jitterX;
            const jy = ti * ti * a.from.y + 2 * ti * tp * a.my + tp * tp * a.to.y + jitterY;
            ctx.lineTo(jx, jy);
          }
          ctx.lineWidth = 4.5;
          ctx.strokeStyle = '#ff5c62';
          ctx.stroke();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#ffe174';
          ctx.stroke();
        } else {
          for (let idx = 0; idx < a.trail.length; idx++) {
            const pt = a.trail[idx];
            ctx.globalAlpha = ((idx + 1) / (a.trail.length + 2)) * 0.68;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 2.2 + idx * 0.5, 0, Math.PI * 2);
            ctx.fillStyle = a.color;
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.translate(x, y);
          const dx = a.to.x - a.from.x;
          const dy = a.to.y - a.from.y;
          ctx.rotate(Math.atan2(dy, dx) * 0.12 + (1 - e) * -0.16);

          if (a.style === 'envelope') {
            ctx.fillStyle = '#fffdf4';
            ctx.strokeStyle = '#241f3a';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            drawRoundedRect(ctx, -22, -14, 44, 28, 5);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-21, -12);
            ctx.lineTo(0, 3);
            ctx.lineTo(21, -12);
            ctx.stroke();
          } else if (a.style === 'minibot') {
            ctx.fillStyle = a.color || '#3be0b2';
            ctx.strokeStyle = '#241f3a';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            drawRoundedRect(ctx, -14, -12, 28, 24, 7);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#241f3a';
            ctx.fillRect(-7, -4, 4, 5);
            ctx.fillRect(3, -4, 4, 5);
          } else {
            ctx.fillStyle = a.color;
            ctx.strokeStyle = a.stroke;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            drawRoundedRect(ctx, -24, -16, 48, 32, 6);
            ctx.fill();
            ctx.stroke();
            if (a.label) {
              const rawLabel = String(a.label).trim();
              const safeLabel = /^choose_node_\d+$/.test(rawLabel) ? '' : rawLabel.slice(0, 10);
              if (safeLabel) {
                ctx.fillStyle = '#241f3a';
                ctx.font = `700 10px ${this.getStampFontStack('mono')}`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(safeLabel, 0, 1);
              }
            }
          }
        }
        ctx.restore();

        if (p >= 1) {
          if (!a.arrived) {
            a.arrived = true;
            if (typeof a.onArrive === 'function') a.onArrive();
          }
          this.arcs.splice(i, 1);
        }
      }

      // 4. Subagent Mini-Drone Mission
      for (let i = this.drones.length - 1; i >= 0; i--) {
        const d = this.drones[i];
        d.life += dt;
        const p = Math.min(1, d.life / d.dur);
        let x;
        let y;
        let carrying = false;
        if (p < 0.38) {
          const t = p / 0.38;
          x = d.from.x + (d.target.x - d.from.x) * t;
          y = d.from.y + (d.target.y - d.from.y) * t - Math.sin(t * Math.PI) * 30;
        } else if (p < 0.72) {
          if (!d.grabbed) {
            d.grabbed = true;
            if (typeof d.onGrab === 'function') d.onGrab();
          }
          const t = (p - 0.38) / 0.34;
          x = d.target.x + (d.outPoint.x - d.target.x) * t;
          y = d.target.y + (d.outPoint.y - d.target.y) * t - Math.sin(t * Math.PI) * 24;
          carrying = true;
        } else {
          const t = (p - 0.72) / 0.28;
          x = d.outPoint.x + (d.target.x - d.outPoint.x) * t;
          y = d.outPoint.y + (d.target.y - d.outPoint.y) * t;
        }

        ctx.save();
        ctx.translate(x, y);
        if (carrying) {
          ctx.fillStyle = 'rgba(255, 184, 77, 0.92)';
          ctx.strokeStyle = '#241f3a';
          ctx.lineWidth = 2;
          ctx.fillRect(-16, 12, 32, 14);
          ctx.strokeRect(-16, 12, 32, 14);
          ctx.beginPath();
          ctx.moveTo(-6, 8);
          ctx.lineTo(-14, 12);
          ctx.moveTo(6, 8);
          ctx.lineTo(14, 12);
          ctx.strokeStyle = '#56c2d6';
          ctx.stroke();
        }
        ctx.fillStyle = '#56c2d6';
        ctx.strokeStyle = '#241f3a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        drawRoundedRect(ctx, -15, -11, 30, 22, 7);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-20, -15);
        ctx.lineTo(20, -15);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffe174';
        ctx.stroke();
        ctx.fillStyle = '#151126';
        ctx.fillRect(-8, -3, 5, 5);
        ctx.fillRect(3, -3, 5, 5);
        ctx.restore();

        if (p >= 1) {
          if (!d.returned) {
            d.returned = true;
            if (typeof d.onReturn === 'function') d.onReturn();
          }
          this.drones.splice(i, 1);
        }
      }

      // 5. Cached offscreen particle sprites
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        pt.vy += pt.gravity * dtSec;
        pt.x += pt.vx * dtSec;
        pt.y += pt.vy * dtSec;
        pt.rot += pt.vrot * dtSec;
        const alpha = Math.max(0, 1 - Math.pow(pt.life / pt.maxLife, 1.8));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        if (pt.sprite) {
          ctx.drawImage(pt.sprite, -pt.size / 2, -pt.size / 2, pt.size, pt.size);
        }
        ctx.restore();
      }

      // 6. Local Contact Comic Stamps (anchored at impact point — never top toast)
      for (let i = this.stamps.length - 1; i >= 0; i--) {
        const st = this.stamps[i];
        st.life += dt;
        const p = Math.min(1, st.life / st.dur);
        const popScale = p < 0.18
          ? 0.55 + (p / 0.18) * 0.62
          : p < 0.34
            ? 1.17 - ((p - 0.18) / 0.16) * 0.17
            : 1;
        const alpha = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1;
        const floatY = -p * 18;

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(st.x, st.y + floatY);
        ctx.rotate(st.rot);
        ctx.scale(popScale, popScale);
        ctx.font = `700 17px ${this.getStampFontStack('display')}`;
        const tw = ctx.measureText(st.text).width;
        const bw = tw + 22;
        const bh = 30;
        ctx.fillStyle = '#151126';
        ctx.beginPath();
        drawRoundedRect(ctx, -bw / 2 + 3, -bh / 2 + 3, bw, bh, 6);
        ctx.fill();
        ctx.fillStyle = st.bg;
        ctx.strokeStyle = '#241f3a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = st.fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(st.text, 0, 1);
        ctx.restore();

        if (p >= 1) this.stamps.splice(i, 1);
      }
    }

    const totalActive = this.activeEffectCount();
    const frameMs = this._nowFn() - frameStart;
    if (totalActive > 0 && this.win) {
      this.onTelemetry({ active: true, count: totalActive, frameMs, dpr: this.dpr });
      this.rafId = this.win.requestAnimationFrame((nextTs) => this._tick(nextTs));
    } else {
      if (this.ctx) this.ctx.clearRect(0, 0, this.width, this.height);
      this._stopLoop();
    }
  }
}

export function idlePrefetchAssets(urls = [], opts = {}) {
  const nav = opts.navigatorObj !== undefined
    ? opts.navigatorObj
    : (typeof navigator !== 'undefined' ? navigator : null);
  const saveData = Boolean(nav && nav.connection && nav.connection.saveData);
  const prefetched = Array.isArray(opts.prefetchedStore) ? opts.prefetchedStore : [];
  if (saveData) {
    return { scheduled: false, skippedReason: 'saveData', urls: [], prefetched };
  }

  const uniqueUrls = [...new Set((urls || []).filter((u) => typeof u === 'string' && u.trim().length > 0))];
  if (!uniqueUrls.length) {
    return { scheduled: false, skippedReason: 'empty', urls: [], prefetched };
  }

  const ImageCtor = opts.ImageCtor !== undefined
    ? opts.ImageCtor
    : (typeof Image !== 'undefined' ? Image : null);
  const ric = opts.requestIdleCallbackFn !== undefined
    ? opts.requestIdleCallbackFn
    : (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function'
      ? (cb, options) => window.requestIdleCallback(cb, options)
      : null);
  const setTimer = opts.setTimeoutFn !== undefined
    ? opts.setTimeoutFn
    : (typeof setTimeout === 'function' ? setTimeout : null);
  const win = opts.windowObj !== undefined
    ? opts.windowObj
    : (typeof window !== 'undefined' ? window : null);
  const doc = opts.documentObj !== undefined
    ? opts.documentObj
    : (typeof document !== 'undefined' ? document : null);
  const waitForLoad = opts.waitForLoad !== false;

  const run = () => {
    if (nav && nav.connection && nav.connection.saveData) return;
    for (const url of uniqueUrls) {
      if (prefetched.includes(url)) continue;
      if (ImageCtor) {
        try {
          const img = new ImageCtor();
          img.decoding = 'async';
          img.src = url;
        } catch {
          // Ignore prefetch errors in restricted environments
        }
      }
      prefetched.push(url);
    }
    if (typeof opts.onComplete === 'function') {
      opts.onComplete([...prefetched]);
    }
  };

  const scheduleNow = () => {
    if (nav && nav.connection && nav.connection.saveData) return false;
    if (typeof ric === 'function') {
      ric(run, { timeout: 2500 });
      return true;
    }
    if (typeof setTimer === 'function') {
      setTimer(run, 1200);
      return true;
    }
    return false;
  };

  if (waitForLoad && doc && doc.readyState !== 'complete' && win && typeof win.addEventListener === 'function') {
    win.addEventListener('load', () => { scheduleNow(); }, { once: true });
    return { scheduled: true, skippedReason: null, deferredUntilLoad: true, urls: uniqueUrls, prefetched };
  }
  if (scheduleNow()) {
    return { scheduled: true, skippedReason: null, deferredUntilLoad: false, urls: uniqueUrls, prefetched };
  }
  return { scheduled: false, skippedReason: 'noScheduler', urls: [], prefetched };
}
