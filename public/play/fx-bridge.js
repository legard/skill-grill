// Motion, Canvas VFX, portrait animation, audio mood/SFX bridge, and __GA_VFX__ / __GA_SOUND__ / __GA_PERF__.

import {
  MotionVfxEngine,
  getModeIdlePrefetchUrls,
  idlePrefetchAssets,
} from './motion-vfx.js';
import {
  createPortraitPainter,
} from './portrait-motion.js';
import {
  isRetroChipSelectionId,
  soundEngine,
} from './sound.js';
import {
  celebrate,
  connectCascade,
  stackEffect,
  stopEffects,
} from './game-feel.js';
import GAME_RULES, {
  getModePolicy,
} from './rules.js';
import {
  shelfStatusGlyph,
} from './ui-shared.js';

export const TEAM_POSES = {
  lena: ['pitch', 'skeptic', 'urgent', 'happy'],
  denis: ['cocky', 'rush', 'panic', 'respect'],
  matt: ['calm', 'explain', 'skeptic', 'approve', 'boss'],
};

export function createFxBridge({ ui, appState, kernel, G, t, coord }) {
  const $ = (sel) => document.querySelector(sel);

  function isMotionReduced() {
    return Boolean(appState.fastMode || appState.reducedMotion.matches);
  }

  const vfxEngine = new MotionVfxEngine(ui.canvas, {
    isReduced: () => isMotionReduced(),
    onReduced: () => syncReducedMotionAttr(),
  });

  const prefetchedAssets = [];

  const activePortraits = new Map();

  function playTeamPose(container) {
    const [actor, emotion] = (container.dataset.portraitKey || '').split(':');
    const pose = TEAM_POSES[actor]?.indexOf(emotion) ?? -1;
    if (pose >= 0) playPortrait(container, actor, pose);
  }

  function playPortrait(container, actor, pose, options = {}) {
    if (!container || isMotionReduced() || document.hidden) return;
    const img = container.querySelector('img');
    const key = container.dataset.portraitKey;
    if (!img || !key) return;
    const [speaker, emotion] = key.split(':');
    const url = `assets/characters/${speaker}-${emotion}.webp`;
    if (!key.endsWith(':' + url) || !img.src.split('?')[0].endsWith('/' + url)) return;

    activePortraits.get(container)?.();
    const layer = document.createElement('canvas');
    layer.setAttribute('aria-hidden', 'true');
    layer.className = 'portrait-motion';
    layer.dataset.beat = options.beat || emotion;
    const duration = options.duration || 1450;
    let frame, paint, start;
    function stop() {
      cancelAnimationFrame(frame);
      layer.remove();
      activePortraits.delete(container);
    }
    function tick(now) {
      if (container === ui.missionPortrait && (appState.activeComic || appState.activeModal)) return stop();
      if (!img.isConnected || container.dataset.portraitKey !== key || document.hidden || isMotionReduced()) {
        return stop();
      }
      start ??= now;
      const elapsed = now - start;
      if (elapsed >= duration || (options.idle && !boardAwake())) return stop();
      if (img.naturalWidth && !paint) {
        if (!isElementRendered(container) || elapsed > 400) return stop();
        const size = Math.ceil(Math.max(img.clientWidth, img.clientHeight) * Math.min(devicePixelRatio, 1.5));
        layer.width = layer.height = size;
        const ctx = layer.getContext('2d');
        if (!ctx) return stop();
        ctx.scale(size / 512, size / 512);
        paint = createPortraitPainter(ctx);
        container.appendChild(layer);
      }
      if (paint) {
        paint(actor, pose, elapsed, options);
        layer.style.opacity = String(Math.min(1, elapsed / 72, (duration - elapsed) / 180));
      }
      frame = requestAnimationFrame(tick);
    }
    stop.idle = options.idle;
    activePortraits.set(container, stop);
    frame = requestAnimationFrame(tick);
  }

  const gaze = { tracking: true, idle: true, focused: true, beat: 'look', duration: 880 };

  function boardAwake() {
    return kernel.S && !document.hidden && !appState.activeComic && !appState.activeModal && !appState.activeTour
      && !appState.activeMobileSheet && !ui.stage.classList.contains('in-run-map')
      && !kernel.S.boss?.active && G.status() === 'playing' && ui.modalBackdrop.hidden;
  }

  function idleBeat(index) {
    if (!boardAwake() || isMotionReduced()) return;
    const S = kernel.S;
    const tired = S.shift === 'night';
    if (index === 0) {
      if (!activePortraits.has(ui.botPortrait) && S.zone.id === 'smart') {
        playPortrait(ui.botPortrait, 'bot', S.botEmotion === 'strained' ? 2 : 0,
          { idle: true, focused: true, tracking: true, beat: 'blink', duration: 650, tired });
      }
      if (performance.now() - appState.lastAmbience > 30000 && !appState.fastMode) {
        appState.lastAmbience = performance.now();
        const cue = S.hoursLeft <= 2 ? 'desk_tick' : tired ? 'desk_night' : 'desk_cup';
        if (cue !== 'desk_cup' || ui.stage.dataset.friday !== '1') soundEngine.playCue(cue);
      }
      appState.idleTimer = setTimeout(() => idleBeat(1), 6500);
    } else if (index === 1) {
      if (ui.missionPortrait.dataset.speaker === 'lena') {
        triggerOverlayAnim(ui.missionPortrait, 'is-checking-time', 1800);
      }
      const denis = isElementRendered(ui.denisHackPocket) ? ui.denisHackPocket : null;
      if (denis) triggerOverlayAnim(denis, 'is-sneaking', 1200);
      appState.idleTimer = setTimeout(() => idleBeat(2), tired ? 3500 : 10500);
    } else if (S.zone.id === 'smart' && S.botEmotion !== 'strained') {
      playPortrait(ui.botPortrait, 'bot', 0, { beat: 'sleep', idle: true, focused: true, duration: 4100 });
    }
  }

  function resetIdle() {
    clearTimeout(appState.idleTimer);
    const stop = activePortraits.get(ui.botPortrait);
    if (stop?.idle) stop();
    if (!document.hidden && !isMotionReduced()) appState.idleTimer = setTimeout(() => idleBeat(0), 5500);
  }

  function glance(zone, event) {
    if (isMotionReduced() || !boardAwake() || kernel.S.zone.id === 'dumb') return;
    const current = activePortraits.get(ui.botPortrait);
    if (current && !current.idle) return;
    const danger = zone === 'dumb' || zone === 'risk' || kernel.S.botEmotion === 'strained';
    const beat = danger ? 'warning' : 'look';
    gaze.tired = kernel.S.shift === 'night';
    if (event) {
      let center = appState.cachedBotPortraitCenter;
      if (!center && ui.botPortrait) {
        center = getElCenter(ui.botPortrait);
        appState.cachedBotPortraitCenter = center;
      }
      if (center) {
        gaze.look = Math.tanh((event.clientX - center.x) / (innerWidth * .48));
        gaze.gazeY = Math.tanh((event.clientY - center.y) / (innerHeight * .48));
      }
    }
    if (current && gaze.beat === beat && ui.botPortrait.querySelector('[data-beat="' + beat + '"]')) return;
    gaze.beat = beat;
    playPortrait(ui.botPortrait, 'bot', danger ? 2 : 0, gaze);
  }

  const pendingOverlayRestarts = new Map();
  const overlayCleanupTimers = new Map();
  let overlayRestartRaf1 = null;
  let overlayRestartRaf2 = null;

  function cancelOverlayRestarts() {
    if (overlayRestartRaf1 !== null) {
      cancelAnimationFrame(overlayRestartRaf1);
      overlayRestartRaf1 = null;
    }
    if (overlayRestartRaf2 !== null) {
      cancelAnimationFrame(overlayRestartRaf2);
      overlayRestartRaf2 = null;
    }
    pendingOverlayRestarts.clear();
    overlayCleanupTimers.clear();
  }

  function clearVfxTimers() {
    stopEffects();
    cancelOverlayRestarts();
    clearTimeout(appState.idleTimer);
    for (const stop of activePortraits.values()) stop();
    const pending = appState.activeVfxTimers;
    appState.activeVfxTimers = [];
    for (const entry of pending) {
      clearTimeout(entry.id);
      if (typeof entry.cleanup === 'function') {
        try { entry.cleanup(); } catch {}
      }
    }
  }

  function scheduleVfxTimer(fn, ms, cleanup = fn) {
    const entry = { id: 0, cleanup };
    entry.id = setTimeout(() => {
      appState.activeVfxTimers = appState.activeVfxTimers.filter((item) => item !== entry);
      fn();
    }, ms);
    appState.activeVfxTimers.push(entry);
    return entry.id;
  }

  function syncReducedMotionAttr() {
    const red = isMotionReduced();
    document.documentElement.dataset.reduced = red ? '1' : '0';
    if (red) {
      clearVfxTimers();
      vfxEngine.clearAll();
    }
  }

  function isElementRendered(el) {
    if (!el || !el.isConnected || el.hidden || el.closest('[hidden]')) return false;
    if (typeof getComputedStyle === 'function') {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    }
    const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
    return Boolean(rect && rect.width > 0 && rect.height > 0);
  }

  function computeArtStageSnapshot() {
    const S = kernel.S;
    if (!S) return { version: 1, actors: [] };
    const isBoss = Boolean(S.boss && S.boss.active);
    const portraitEl = isBoss ? ui.bossPlayerPortrait : ui.botPortrait;
    if (!isElementRendered(portraitEl)) {
      return { version: 1, actors: [] };
    }
    const rect = portraitEl.getBoundingClientRect();
    return {
      version: 1,
      actors: [{
        id: 'agent-bot',
        x: Math.round(rect.left + rect.width / 2),
        y: Math.round(rect.top + rect.height / 2),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
        pose: S.botEmotion || (isBoss ? 'focus' : 'smart'),
        visible: true,
      }],
    };
  }

  function syncArtStageSnapshot() {
    const snapshot = computeArtStageSnapshot();
    appState.lastArtStageSnapshot = snapshot;
    const isBoss = Boolean(kernel.S && kernel.S.boss && kernel.S.boss.active);
    if (!isBoss && snapshot.actors.length > 0) {
      appState.cachedBotPortraitCenter = { x: snapshot.actors[0].x, y: snapshot.actors[0].y };
    } else if (isBoss) {
      appState.cachedBotPortraitCenter = null;
    }
    return snapshot;
  }

  function getElCenter(el, fallback = null) {
    if (el && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
      }
    }
    if (fallback) return fallback;
    return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 };
  }

  function flushOverlayRestarts() {
    overlayRestartRaf2 = null;
    if (isMotionReduced()) {
      pendingOverlayRestarts.clear();
      return;
    }
    const batches = [...pendingOverlayRestarts.entries()];
    pendingOverlayRestarts.clear();
    for (const [el, classMap] of batches) {
      if (!el || !el.isConnected) continue;
      for (const [cls, durationMs] of classMap.entries()) {
        el.classList.add(cls);
        if (Number.isFinite(durationMs) && durationMs > 0) {
          const timerMap = overlayCleanupTimers.get(el) || new Map();
          overlayCleanupTimers.set(el, timerMap);
          const timerId = scheduleVfxTimer(() => {
            el.classList.remove(cls);
            if (timerMap.get(cls) === timerId) timerMap.delete(cls);
          }, durationMs, () => {
            el.classList.remove(cls);
            if (timerMap.get(cls) === timerId) timerMap.delete(cls);
          });
          timerMap.set(cls, timerId);
        }
      }
    }
  }

  function scheduleOverlayRestartFlush() {
    if (overlayRestartRaf1 !== null || overlayRestartRaf2 !== null) return;
    overlayRestartRaf1 = requestAnimationFrame(() => {
      overlayRestartRaf1 = null;
      overlayRestartRaf2 = requestAnimationFrame(flushOverlayRestarts);
    });
  }

  function triggerOverlayAnim(el, cls, durationMs) {
    if (!el || isMotionReduced()) return;
    const prevTimers = overlayCleanupTimers.get(el);
    if (prevTimers && prevTimers.has(cls)) {
      const prevId = prevTimers.get(cls);
      clearTimeout(prevId);
      appState.activeVfxTimers = appState.activeVfxTimers.filter((item) => item.id !== prevId);
      prevTimers.delete(cls);
    }
    const wasActive = el.classList.contains(cls);
    const pendingForEl = pendingOverlayRestarts.get(el);
    if (!wasActive) {
      if (pendingForEl) {
        pendingForEl.delete(cls);
        if (pendingForEl.size === 0) pendingOverlayRestarts.delete(el);
      }
      el.classList.add(cls);
      if (Number.isFinite(durationMs) && durationMs > 0) {
        const timerMap = overlayCleanupTimers.get(el) || new Map();
        overlayCleanupTimers.set(el, timerMap);
        const timerId = scheduleVfxTimer(() => {
          el.classList.remove(cls);
          if (timerMap.get(cls) === timerId) timerMap.delete(cls);
        }, durationMs, () => {
          el.classList.remove(cls);
          if (timerMap.get(cls) === timerId) timerMap.delete(cls);
        });
        timerMap.set(cls, timerId);
      }
      return;
    }
    el.classList.remove(cls);
    const classMap = pendingForEl || new Map();
    classMap.set(cls, durationMs);
    pendingOverlayRestarts.set(el, classMap);
    scheduleOverlayRestartFlush();
  }

  function reactToMove(container, emotion, { clear, tornado, built, forgot, look = 0 }) {
    const beat = tornado || emotion === 'tornado' ? 'tornado'
      : clear ? 'clear' : emotion === 'strained' ? 'risk' : built ? 'built' : 'focus';
    const pose = { tornado: 3, risk: 2, clear: 1, built: 0, focus: 0 }[beat];
    playPortrait(container, 'bot', pose, { beat: forgot ? 'forgot' : beat, look, focused: beat === 'focus' });
  }

  function flashHealthDeltaBadge(deltaPct) {
    if (isMotionReduced() || !ui.stats || !deltaPct) return;
    const healthBtn = ui.stats.querySelector('.measure[data-stat-id="health"]');
    if (!healthBtn) return;
    healthBtn.querySelectorAll('.stat-delta-badge').forEach((el) => el.remove());
    const badge = document.createElement('span');
    badge.className = `stat-delta-badge ${deltaPct < 0 ? 'is-bad' : 'is-good'}`;
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = deltaPct < 0 ? `−${Math.abs(deltaPct)}%` : `+${deltaPct}%`;
    healthBtn.appendChild(badge);
    if (deltaPct < 0) triggerOverlayAnim(healthBtn, 'is-hit', 700);
    scheduleVfxTimer(() => badge.remove(), 1100);
  }

  function spreadHandNeighbors(hoverIdx) {
    if (!ui.handCards) return;
    const cards = ui.handCards.querySelectorAll('.playing-card');
    if (hoverIdx === null || isMotionReduced() || window.innerWidth <= 780) {
      cards.forEach((c) => c.removeAttribute('data-spread'));
      return;
    }
    cards.forEach((c) => {
      const idx = Number(c.dataset.cardIdx);
      if (idx === hoverIdx - 1) c.setAttribute('data-spread', '-1');
      else if (idx === hoverIdx + 1) c.setAttribute('data-spread', '1');
      else c.removeAttribute('data-spread');
    });
  }

  function animateCascadeStagger() {
    if (isMotionReduced() || !ui.newsCascade || ui.newsCascade.hidden) return;
    const pills = Array.from(ui.newsCascade.querySelectorAll('.cascade-chip-btn'));
    if (ui.newsCascade.querySelector('.chain-count')) connectCascade(ui.newsCascade);
    pills.forEach((pill, i) => {
      scheduleVfxTimer(() => {
        pill.classList.add('is-lit');
        scheduleVfxTimer(() => pill.classList.remove('is-lit'), 340);
      }, 50 + i * 105, () => pill.classList.remove('is-lit'));
    });
  }

  function setRiskThresholdStaticAccent(active) {
    for (const el of [ui.flaskLaserSmart, ui.flaskMarkSmart, ui.tickSmart, ui.stackSpace]) {
      if (el) el.classList.toggle('is-risk-threshold-static', Boolean(active));
    }
  }

  function orchestrateBossMoveVfx({
    actId,
    sourcePt,
    prevBossPhase = 0,
    view,
  }) {
    const b = view.boss;
    const ex = (b && b.lastExchange) || {};
    const kind = ex.kind || '';
    const curPhase = Number((b && b.phase) || 1);
    const enteredPhase2 = prevBossPhase === 1 && curPhase >= 2;
    const isEx = kind === 'ex' || kind === 'ex_break' || actId === 'boss_ex' || Boolean(ex.isEx);

    if (document.hidden || isMotionReduced()) {
      if (ui.bossArena) {
        const tone = enteredPhase2 ? 'phase2'
          : (kind === 'ko' || kind === 'super') ? 'super'
            : isEx ? 'ex'
              : kind === 'counter' ? 'counter'
                : kind === 'guard' ? 'guard'
                  : (kind === 'hit' || kind === 'trap') ? 'hit'
                    : '';
        if (tone) ui.bossArena.dataset.reducedAccent = tone;
        else delete ui.bossArena.dataset.reducedAccent;
      }
      appState.lastVfxEvent = { type: 'reduced', actId, boss: true, kind, enteredPhase2 };
      return;
    }

    if (ui.bossArena) delete ui.bossArena.dataset.reducedAccent;

    const playerPt = getElCenter(ui.bossPlayerPortrait, { x: window.innerWidth * 0.22, y: window.innerHeight * 0.42 });
    const bossPt = getElCenter(ui.bossEnemyPortrait, { x: window.innerWidth * 0.78, y: window.innerHeight * 0.42 });
    const arenaPt = getElCenter(ui.bossArena);
    const fromPt = sourcePt || playerPt;

    if (enteredPhase2) {
      vfxEngine.triggerHitStop(65);
      vfxEngine.shakeElement(ui.bossArena, 8, 300, 1, 0.9);
      vfxEngine.spawnRing(bossPt.x, bossPt.y, '#39f2a0', 110, 420);
      vfxEngine.spawnRing(arenaPt.x, arenaPt.y, '#ffe174', 140, 460);
      vfxEngine.spawnBurst(bossPt.x, bossPt.y, { count: 20, kind: 'emerald', speedMin: 95, speedMax: 270, gravity: 150 });
      vfxEngine.spawnBurst(arenaPt.x, arenaPt.y, { count: 12, kind: 'gold', speedMin: 70, speedMax: 210, gravity: 120 });
    }

    if (kind === 'ko' || kind === 'super') {
      vfxEngine.triggerHitStop(kind === 'ko' ? 75 : 65);
      vfxEngine.shakeElement(ui.bossArena, kind === 'ko' ? 9 : 7, 290, 1, 0.9);
      vfxEngine.spawnRing(fromPt.x, fromPt.y, '#ffe174', 52, 220);
      vfxEngine.spawnRing(bossPt.x, bossPt.y, '#39f2a0', 102, 360);
      vfxEngine.spawnBurst(bossPt.x, bossPt.y, { count: 16, kind: 'gold', speedMin: 95, speedMax: 275, gravity: 185 });
      vfxEngine.spawnArcProjectile(fromPt, bossPt, {
        color: '#ffe174',
        style: 'lightning',
        durationMs: 210,
        lift: 54,
        onArrive: () => {
          vfxEngine.spawnRing(bossPt.x, bossPt.y, '#ffe174', 86, 300);
          vfxEngine.spawnBurst(bossPt.x, bossPt.y, { count: 14, kind: 'emerald', speedMin: 80, speedMax: 230, gravity: 160 });
        },
      });
    } else if (kind === 'counter' || isEx) {
      vfxEngine.triggerHitStop(isEx ? 58 : 48);
      vfxEngine.shakeElement(ui.bossArena, isEx ? 6 : 4.5, 220, 1, 0.7);
      vfxEngine.spawnRing(fromPt.x, fromPt.y, isEx ? '#56c2d6' : '#ffe174', 44, 210);
      vfxEngine.spawnBurst(bossPt.x, bossPt.y, { count: isEx ? 12 : 8, kind: isEx ? 'dotMint' : 'gold', speedMin: 70, speedMax: 200, gravity: 170 });
      vfxEngine.spawnArcProjectile(fromPt, bossPt, {
        color: isEx ? '#56c2d6' : '#39f2a0',
        durationMs: 190,
        lift: 48,
        onArrive: () => {
          vfxEngine.spawnRing(bossPt.x, bossPt.y, isEx ? '#56c2d6' : '#ffe174', isEx ? 84 : 70, 290);
          vfxEngine.spawnBurst(bossPt.x, bossPt.y, { count: isEx ? 16 : 12, kind: isEx ? 'dotMint' : 'gold', speedMin: 75, speedMax: 225, gravity: 185 });
        },
      });
    } else if (kind === 'guard') {
      vfxEngine.triggerHitStop(32);
      vfxEngine.spawnRing(playerPt.x, playerPt.y, '#56c2d6', 64, 260);
      vfxEngine.spawnBurst(playerPt.x, playerPt.y, { count: 12, kind: 'dotMint', speedMin: 55, speedMax: 165, gravity: 130 });
    } else if (kind === 'hit' || kind === 'trap') {
      vfxEngine.triggerHitStop(55);
      vfxEngine.shakeElement(ui.bossArena, 7, 260, -1, 0.85);
      vfxEngine.spawnRing(playerPt.x, playerPt.y, '#ff5c62', 78, 300);
      vfxEngine.spawnBurst(playerPt.x, playerPt.y, { count: 16, kind: 'crimson', speedMin: 80, speedMax: 230, gravity: 210 });
    } else if (!enteredPhase2) {
      vfxEngine.spawnRing(fromPt.x, fromPt.y, '#ffe174', 44, 210);
      vfxEngine.spawnBurst(bossPt.x, bossPt.y, { count: 10, kind: 'gold', speedMin: 60, speedMax: 170, gravity: 160 });
    }

    appState.lastVfxEvent = {
      type: enteredPhase2 ? 'boss_phase2' : `boss_${isEx ? 'ex' : (kind || 'move')}`,
      actId,
      boss: true,
      kind,
      enteredPhase2,
    };
  }

  function orchestrateMoveVfx({
    actId,
    sourcePt,
    noisePt,
    removedNoiseK,
    subagentReviewApplied,
    jargonPt,
    prevShift,
    prevHealth,
    prevContextK,
    prevStackIds,
    stackLayers,
    prevShelfMap,
    prevTicketsDone,
    prevZone,
    prevRetroIds,
    prevBossPhase = 0,
    prevBossSuper = 0,
    enteredRiskZone = false,
    capriceCompletedNow = false,
    capriceTitleNow = '',
    midStageEventId = null,
    midStageEventLabel = '',
    denisBombDetonated = false,
    view,
    S,
  }) {
    if (view.boss && view.boss.active) {
      orchestrateBossMoveVfx({ actId, sourcePt, prevBossPhase, prevBossSuper, view, S });
      return;
    }

    if (!S.zone || S.zone.id !== 'risk') {
      setRiskThresholdStaticAccent(false);
    }

    const rolledBack = Boolean(view.feedback && view.feedback.rolledBack);
    const isTornado = Boolean(view.feedback && view.feedback.notice === 'tacticalTornado' && !rolledBack);
    if ((actId === 'implement' || actId === 'implement-spec') && view.feedback && view.feedback.ok && !isTornado && !rolledBack && ui.shelfItems) {
      const ticketsFocusEl = ui.shelfItems.querySelector('.shelf-card[data-shelf-id="tickets"]')
        || ui.shelfItems.querySelector('.shelf-card[data-shelf-id="wayfinder-map"]');
      if (ticketsFocusEl && ui.shelfItems.scrollHeight > ui.shelfItems.clientHeight + 1) {
        const sr = ui.shelfItems.getBoundingClientRect();
        const tr = ticketsFocusEl.getBoundingClientRect();
        if (tr.top < sr.top || tr.bottom > sr.bottom) {
          ui.shelfItems.scrollTop += (tr.top - sr.top) - 4;
        }
      }
    }
    if (document.hidden || isMotionReduced()) {
      if (enteredRiskZone) setRiskThresholdStaticAccent(true);
      appState.lastVfxEvent = { type: 'reduced', actId, enteredRiskZone };
      return;
    }

    const flaskEl = ui.flaskTube || ui.stackSpace;
    const flaskPt = getElCenter(flaskEl);
    const shelfPt = getElCenter(ui.shelfItems, getElCenter(ui.mobileShelfToggle, getElCenter(ui.shelfSpace)));
    const fromPt = sourcePt || getElCenter(ui.handCards || ui.objects);
    const nextHealth = (view.resources && typeof view.resources.repoHealth === 'number') ? view.resources.repoHealth : prevHealth;
    const hpDelta = nextHealth - prevHealth;
    const tokDelta = (view.resources ? view.resources.contextK : prevContextK) - prevContextK;

    const built = prevTicketsDone !== null && S.shelf.ticketsDoneCount > prevTicketsDone
      && view.feedback.ok && !rolledBack && !isTornado;
    const cleared = actId === 'clear' && !rolledBack && view.feedback.ok;
    if (isTornado) stackEffect(ui.flaskTube, 'vortex', stackLayers);
    else if (!rolledBack && view.feedback.ok && (actId === 'clear' || actId === 'compact')) {
      stackEffect(ui.flaskTube, actId, stackLayers);
    }
    if (sourcePt) vfxEngine.spawnRing(fromPt.x, fromPt.y, '#ffe174', 42, 185);
    reactToMove(ui.botPortrait, view.bot.emotion, {
      clear: cleared,
      // A ticket can be built between two clears. Only count this stage's successful clears.
      forgot: cleared && S.levelLog.slice(-3, -1).some(e => e.action === 'clear' && e.ok && !e.rolledBack),
      tornado: isTornado,
      built,
      look: Math.max(-1, Math.min(1, (fromPt.x - getElCenter(ui.botPortrait).x) / 240)),
    });
    if (prevZone !== S.zone.id) triggerOverlayAnim(ui.botZonePill, 'is-pop', 280);
    if (built) {
      const filled = ui.shelfItems.querySelectorAll('.shelf-progress i.is-filled');
      for (const [index, segment] of Array.from(filled).slice(prevTicketsDone).entries()) {
        segment.style.setProperty('--fill-delay', `${220 + 70 * index}ms`);
        triggerOverlayAnim(segment, 'is-new-ticket', 850);
      }
      if (!isElementRendered(ui.shelfItems)) triggerOverlayAnim(ui.mobileShelfToggle, 'is-received', 800);
    }

    // Pulse #news & pop Stage Moves counter on every non-reduced move
    if (ui.news) {
      triggerOverlayAnim(ui.news, 'is-move-pulse', 420);
      triggerOverlayAnim(ui.newsStamp, 'is-reviewed', 660);
    }
    if (ui.moveHistorySummary) {
      triggerOverlayAnim(ui.moveHistorySummary, 'is-bump', 280);
    }
    animateCascadeStagger();

    // Newly added stack blocks get 300ms squash-and-stretch landing
    const newStackEls = [];
    if (ui.stackBlocks) {
      for (const blkEl of ui.stackBlocks.querySelectorAll('.stack-block[data-block-id]')) {
        if (!prevStackIds.has(blkEl.dataset.blockId)) {
          newStackEls.push(blkEl);
          triggerOverlayAnim(blkEl, 'is-landing', 320);
        }
      }
    }
    if (newStackEls.length && !isTornado && actId !== 'compact') {
      triggerOverlayAnim(ui.flaskTube, 'is-settling', 420);
    }
    if (view.resources.zone.id === 'risk' && tokDelta > 0) triggerOverlayAnim(ui.flaskTube, 'is-rattling', 670);
    const landedStackPt = newStackEls.length
      ? getElCenter(newStackEls[newStackEls.length - 1], flaskPt)
      : flaskPt;

    // Detect newly committed or upgraded Repo Files (Manila folders) & Denis Bombs
    const changedFolders = [];
    let newBombEl = null;
    if (ui.shelfItems) {
      for (const item of (view.shelf || [])) {
        if (item.id.startsWith('chip-')) continue;
        const prevStatus = prevShelfMap.get(item.id);
        const isChanged = prevStatus === undefined || prevStatus !== item.status;
        if (!isChanged) continue;
        const folderEl = ui.shelfItems.querySelector(`.shelf-card[data-shelf-id="${CSS.escape(item.id)}"]`);
        if (!folderEl) continue;
        if (item.status === 'bomb') {
          newBombEl = folderEl;
        } else if (item.status === 'done' || (item.id === 'tickets' && prevStatus === undefined)) {
          changedFolders.push({ item, el: folderEl });
        }
      }
    }

    // Trigger isolated /retro slot sheen on newly installed or activated Env Guardrails
    const triggeredChipIds = new Set();
    for (const syn of (view.synergies || [])) {
      if (syn.triggeredThisStep || !prevRetroIds.has(syn.id)) {
        triggeredChipIds.add(syn.id);
      }
    }
    if (ui.shelfChips && triggeredChipIds.size > 0) {
      for (const chipId of triggeredChipIds) {
        const chipEl = ui.shelfChips.querySelector(`.retro-chip-pill[data-chip-id="${CSS.escape(chipId)}"]`);
        if (chipEl) {
          triggerOverlayAnim(chipEl, 'is-guardrail-triggered', 720);
          const cp = getElCenter(chipEl, shelfPt);
          vfxEngine.spawnBurst(cp.x, cp.y, { count: 12, kind: 'gold', speedMin: 40, speedMax: 130, gravity: 170 });
          if (isRetroChipSelectionId(actId)) {
            vfxEngine.spawnComicStamp(cp.x, cp.y - 22, t('vfxStampGuard'), '#ffe174', '#241f3a', 580);
          }
        }
      }
    }

    // Smart Zone -> Risk Zone (>100k) amber pulse/wave along the 100k threshold
    if (enteredRiskZone) {
      setRiskThresholdStaticAccent(false);
      for (const el of [ui.flaskLaserSmart, ui.flaskMarkSmart, ui.tickSmart, ui.stackSpace]) {
        if (el) triggerOverlayAnim(el, 'is-risk-pulse', 920);
      }
      const thresholdPt = getElCenter(ui.flaskLaserSmart, getElCenter(ui.tickSmart, flaskPt));
      vfxEngine.spawnRing(thresholdPt.x, thresholdPt.y, '#f59e0b', 68, 340);
      vfxEngine.spawnBurst(thresholdPt.x, thresholdPt.y, { count: 12, kind: 'amber', speedMin: 45, speedMax: 155, gravity: 75 });
    }

    // Day -> Night transition beat + desk lamp cone + review scanner
    if (prevShift === 'day' && S.shift === 'night') {
      const deskPt = getElCenter(ui.deskWorld || ui.stage);
      const mastBottom = (ui.mast && isElementRendered(ui.mast))
        ? ui.mast.getBoundingClientRect().bottom
        : 0;
      const stickyBottom = (ui.mobileStickyBar && isElementRendered(ui.mobileStickyBar))
        ? ui.mobileStickyBar.getBoundingClientRect().bottom
        : 0;
      const headerBottom = Math.max(mastBottom, stickyBottom);
      const stampY = Math.max(76, Math.round(headerBottom + 48));
      vfxEngine.spawnComicStamp(deskPt.x, stampY, t('vfxStampNight'), '#272044', '#ffe174', 640);
    }
    const hasCodeReviewCascade = Array.isArray(view.feedback && view.feedback.cascade)
      && view.feedback.cascade.includes('code-review');
    if ((actId === 'implement-spec' || actId === 'implement' || hasCodeReviewCascade) && view.feedback.ok && !isTornado) {
      triggerOverlayAnim(ui.reviewScanner, 'is-scanning', 640);
    }
    if ((actId === 'implement' || actId === 'implement-spec') && view.feedback.ok && !isTornado && !rolledBack && ui.shelfItems) {
      const ticketsFocusEl = ui.shelfItems.querySelector('.shelf-card[data-shelf-id="tickets"]')
        || ui.shelfItems.querySelector('.shelf-card[data-shelf-id="wayfinder-map"]');
      if (ticketsFocusEl) {
        if (ui.shelfItems.scrollHeight > ui.shelfItems.clientHeight + 1) {
          const sr = ui.shelfItems.getBoundingClientRect();
          const tr = ticketsFocusEl.getBoundingClientRect();
          if (tr.top < sr.top || tr.bottom > sr.bottom) {
            ui.shelfItems.scrollTop += (tr.top - sr.top) - 4;
          }
        }
        triggerOverlayAnim(ticketsFocusEl, 'is-tickets-focus', 900);
      }
    }

    // Dedicated M4 event VFX stamps (run before early returns so wins/commits never swallow them)
    if (capriceCompletedNow) {
      const capricePt = getElCenter(ui.missionCapricePill, getElCenter(ui.missionPortrait, flaskPt));
      const capriceStamp = capriceTitleNow ? `✓ ${capriceTitleNow}` : t('vfxStampGuard');
      vfxEngine.triggerCapriceComplete(capriceStamp, { x: capricePt.x, y: capricePt.y });
    }
    if (midStageEventId) {
      const midPt = getElCenter(ui.midEventBanner, flaskPt);
      vfxEngine.triggerMidStageEvent(midStageEventId, midStageEventLabel || '', {
        x: midPt.x,
        y: midPt.y,
        shakeEl: ui.botWorld,
      });
    }
    const fireDenisBombVfx = () => {
      const bombEl = newBombEl || (ui.shelfItems && ui.shelfItems.querySelector('.shelf-card.status-bomb'));
      if (bombEl) {
        triggerOverlayAnim(bombEl, 'is-bomb-slam', 380);
      }
      const bombPt = getElCenter(bombEl, shelfPt);
      vfxEngine.triggerDenisBomb(t('vfxStampBomb'), {
        x: bombPt.x,
        y: bombPt.y,
        shakeEl: ui.botWorld,
      });
    };

    // 1) TACTICAL TORNADO (> 145k): shake ONLY #bot-world (8px, <=1°, 280ms, hit-stop 60ms)
    const isOvertimeLockedWin = Boolean(
      view.run && view.run.active && view.status === 'lost'
      && (view.run.overtimeStopped || view.run.victoryLocked)
    );
    const isEffectiveWin = view.status === 'won' || isOvertimeLockedWin;

    if (isTornado) {
      appState.lastVfxEvent = { type: isOvertimeLockedWin ? 'overtime_stopped' : 'tornado', actId };
      vfxEngine.triggerHitStop(60);
      vfxEngine.shakeElement(ui.botWorld, 8, 280, -1, 1);
      const riskMax = (view.resources && view.resources.riskMax) || 145;
      vfxEngine.spawnRing(flaskPt.x, flaskPt.y - 26, '#ff5c62', 84, 340);
      vfxEngine.spawnBurst(flaskPt.x, flaskPt.y - 20, { count: 24, kind: 'crimson', speedMin: 90, speedMax: 260, gravity: 220 });
      vfxEngine.spawnBurst(flaskPt.x, flaskPt.y - 20, { count: 12, kind: 'gold', speedMin: 80, speedMax: 210, gravity: 190 });
      vfxEngine.spawnComicStamp(flaskPt.x + 18, flaskPt.y - 44, t('vfxStampTornado', { k: riskMax }), '#d93842', '#ffffff', 800);
      if (hpDelta < 0) flashHealthDeltaBadge(hpDelta);
      if (isOvertimeLockedWin) {
        const cx = window.innerWidth * 0.5;
        const cy = window.innerHeight * 0.36;
        vfxEngine.spawnBurst(cx, cy, { count: 24, kind: 'gold', speedMin: 90, speedMax: 250, gravity: 240 });
      }
      return;
    }

    // 1b) VICTORY CELEBRATION (campaign, 5-day run, daily, or locked Overtime stop):
    // Run before /implement-spec or repo-commit early returns so every winning move fires celebratory particles.
    if (isEffectiveWin) {
      if (denisBombDetonated && !rolledBack) {
        fireDenisBombVfx();
      }
      appState.lastVfxEvent = { type: isOvertimeLockedWin ? 'overtime_stopped' : 'won', actId };
      const cx = window.innerWidth * 0.5;
      const cy = window.innerHeight * 0.36;
      vfxEngine.spawnBurst(cx, cy, { count: 24, kind: 'gold', speedMin: 90, speedMax: 250, gravity: 240 });
      return;
    }
    if (denisBombDetonated && actId !== 'denis_hack' && !rolledBack) {
      fireDenisBombVfx();
    }

    // 2) PHASE BOUNDARY: /clear (emerald wave 420ms strictly in .bot-world + 1.4s Repo Files highlight)
    if (actId === 'clear' && !rolledBack) {
      appState.lastVfxEvent = { type: 'clear', actId };
      triggerOverlayAnim(ui.clearSweepOverlay, 'is-sweeping', 440);
      vfxEngine.triggerHitStop(45);
      vfxEngine.spawnBurst(flaskPt.x, flaskPt.y, { count: 20, kind: 'dotMint', speedMin: 60, speedMax: 210, gravity: -90 });
      const clearStamp = ui.flaskTube?.clientWidth < 100 && window.innerWidth <= 780 ? '0k' : t('vfxStampClear');
      vfxEngine.spawnComicStamp(flaskPt.x, flaskPt.y - 22, clearStamp, '#3be0b2', '#102923', 680);
      if (ui.shelfSpace) {
        triggerOverlayAnim(ui.shelfSpace, 'is-persisted-glow', 1400);
      }
      if (ui.shelfItems) {
        ui.shelfItems.querySelectorAll('.shelf-card:is(.status-done, .status-active)').forEach((folderEl, i) => {
          folderEl.style.setProperty('--safe-delay', `${160 + Math.min(i, 7) * 80}ms`);
          triggerOverlayAnim(folderEl, 'is-safe-pulse', 1400);
        });
      }
      return;
    }

    // 3) PHASE BOUNDARY: /compact (280ms press jaws + 5px .bot-world recoil + dust)
    if (actId === 'compact' && !rolledBack) {
      appState.lastVfxEvent = { type: 'compact', actId };
      triggerOverlayAnim(ui.compactJawTop, 'is-crushing', 320);
      triggerOverlayAnim(ui.compactJawBot, 'is-crushing', 320);
      vfxEngine.triggerHitStop(45);
      vfxEngine.shakeElement(ui.botWorld, 5, 220, 1, 0.6);
      vfxEngine.spawnBurst(flaskPt.x, flaskPt.y, { count: 16, kind: 'dotSmoke', speedMin: 45, speedMax: 155, gravity: 40 });
      vfxEngine.spawnComicStamp(flaskPt.x, flaskPt.y - 18, t('vfxStampCompact'), '#e89b2c', '#191224', 700);
      return;
    }

    // 4) PHASE BOUNDARY: Subagent (mini-drone carrying noise block — only on actual offload or review reduction)
    const subagentSucceeded = actId === 'subagent'
      && !rolledBack
      && S.lastNotice !== 'subagentUnneeded'
      && (!view.feedback || view.feedback.ok !== false)
      && (removedNoiseK > 0 || Boolean(subagentReviewApplied));
    if (subagentSucceeded) {
      const stampText = removedNoiseK > 0
        ? t('vfxStampSubagent', { k: removedNoiseK })
        : t('vfxStampSubagentReview');
      appState.lastVfxEvent = { type: 'subagent', actId, stamp: stampText };
      const targetPt = noisePt || flaskPt;
      const outPt = { x: targetPt.x + 140, y: Math.max(44, targetPt.y - 90) };
      vfxEngine.triggerHitStop(45);
      vfxEngine.spawnDroneMission(fromPt, targetPt, outPt, {
        onGrab: () => {
          vfxEngine.spawnBurst(targetPt.x, targetPt.y, { count: 12, kind: 'dotMint', speedMin: 50, speedMax: 150, gravity: 80 });
          vfxEngine.spawnComicStamp(targetPt.x + 26, targetPt.y - 16, stampText, '#56c2d6', '#10242c', 640);
        },
        onReturn: () => {
          vfxEngine.spawnRing(targetPt.x, targetPt.y, '#56c2d6', 44, 240);
        },
      });
      return;
    }

    // 5) PHASE BOUNDARY: /handoff (comic envelope + stamp)
    if (actId === 'handoff' && !rolledBack) {
      appState.lastVfxEvent = { type: 'handoff', actId };
      const targetK = (view.resources && view.resources.contextK) || 18;
      vfxEngine.triggerHitStop(45);
      vfxEngine.spawnArcProjectile(fromPt, flaskPt, {
        color: '#fffdf4',
        style: 'envelope',
        durationMs: 300,
        lift: 64,
        onArrive: () => {
          triggerOverlayAnim(ui.clearSweepOverlay, 'is-sweeping', 420);
          vfxEngine.spawnBurst(flaskPt.x, flaskPt.y, { count: 14, kind: 'purple', speedMin: 55, speedMax: 155, gravity: 110 });
          vfxEngine.spawnComicStamp(flaskPt.x + 16, flaskPt.y - 24, t('vfxStampHandoff', { k: targetK }), '#9b82f3', '#ffffff', 680);
        },
      });
      return;
    }

    // 6) MICRO-SCENE: Denis Hack -> Bomb (crimson-gold lightning + Bomb folder slams in)
    if (actId === 'denis_hack' && !rolledBack) {
      appState.lastVfxEvent = { type: 'denis_hack', actId };
      const targetPt = noisePt || flaskPt;
      vfxEngine.triggerHitStop(45);
      if (hpDelta < 0) flashHealthDeltaBadge(hpDelta);
      vfxEngine.spawnArcProjectile(fromPt, targetPt, {
        style: 'lightning',
        durationMs: 240,
        lift: 45,
        onArrive: () => {
          vfxEngine.spawnBurst(targetPt.x, targetPt.y, { count: 14, kind: 'purple', speedMin: 65, speedMax: 195, gravity: 140 });
        },
      });
      fireDenisBombVfx();
      return;
    }

    // 7) MICRO-SCENE: /wait-what (emerald arc + dissolve jargon + clarity stamp)
    if (actId === 'wait-what' && view.feedback.ok && !rolledBack) {
      appState.lastVfxEvent = { type: 'wait-what', actId };
      const targetPt = jargonPt || flaskPt;
      const stampTxt = tokDelta < 0
        ? t('vfxStampWaitWhatDelta', { k: Math.abs(tokDelta) })
        : t('vfxStampWaitWhat');
      vfxEngine.spawnArcProjectile(fromPt, targetPt, {
        color: '#3be0b2',
        label: '/wait-what',
        durationMs: 250,
        lift: 68,
        onArrive: () => {
          vfxEngine.spawnRing(targetPt.x, targetPt.y, '#3be0b2', 50, 260);
          vfxEngine.spawnBurst(targetPt.x, targetPt.y, { count: 14, kind: 'emerald', speedMin: 55, speedMax: 175, gravity: 120 });
          vfxEngine.spawnComicStamp(targetPt.x + 22, targetPt.y - 16, stampTxt, '#3be0b2', '#102923', 660);
        },
      });
      return;
    }

    // 8) /implement-spec fan-out: 2 mini-bots -> TICKETS + scanner
    if (actId === 'implement-spec' && view.feedback.ok && !rolledBack) {
      appState.lastVfxEvent = { type: 'implement-spec', actId };
      const ticketsEl = ui.shelfItems && (ui.shelfItems.querySelector('[data-shelf-id="tickets"]') || ui.shelfItems);
      let repoPt = shelfPt;
      if (ticketsEl && ui.shelfItems) {
        if (ui.shelfItems.scrollHeight > ui.shelfItems.clientHeight + 1) {
          const sr0 = ui.shelfItems.getBoundingClientRect();
          const tr0 = ticketsEl.getBoundingClientRect();
          if (tr0.top < sr0.top || tr0.bottom > sr0.bottom) {
            ui.shelfItems.scrollTop += (tr0.top - sr0.top) - 4;
          }
        }
        const tr = ticketsEl.getBoundingClientRect();
        const sr = ui.shelfItems.getBoundingClientRect();
        const visibleInShelf = tr.width > 0 && tr.height > 0 && tr.bottom > sr.top + 2 && tr.top < sr.bottom - 2;
        if (visibleInShelf) {
          repoPt = getElCenter(ticketsEl, shelfPt);
        }
      }
      vfxEngine.spawnArcProjectile(fromPt, repoPt, { color: '#3be0b2', style: 'minibot', durationMs: 300, lift: 84 });
      if (!view.project) vfxEngine.spawnArcProjectile(fromPt, { x: repoPt.x + 26, y: repoPt.y - 8 }, { color: '#ffe174', style: 'minibot', durationMs: 340, lift: 52 });
      vfxEngine.spawnArcProjectile(fromPt, landedStackPt, {
        color: '#ffe174',
        label: '/implement',
        durationMs: 260,
        lift: 74,
        onArrive: () => {
          vfxEngine.spawnBurst(repoPt.x, repoPt.y, { count: 16, kind: 'emerald', speedMin: 55, speedMax: 180, gravity: 170 });
          vfxEngine.spawnComicStamp(repoPt.x, repoPt.y - 20, t('vfxStampFanOut'), '#3be0b2', '#102923', 640);
        },
      });
      return;
    }

    // 9) REPO FILE COMMIT: Manila folder snap + golden pulse + local stamp + hit-stop 45ms
    if (changedFolders.length > 0 && !rolledBack) {
      appState.lastVfxEvent = { type: 'repo-commit', actId };
      vfxEngine.triggerHitStop(45);
      if (hpDelta > 0) flashHealthDeltaBadge(hpDelta);
      const lead = changedFolders[0];
      const compact = !isElementRendered(lead.el) && isElementRendered(ui.mobileShelfToggle);
      const folderPt = compact ? getElCenter(ui.mobileShelfToggle.querySelector('.shelf-stack'), shelfPt)
        : getElCenter(lead.el, shelfPt);
      const stamp = compact ? shelfStatusGlyph(lead.item)
        : lead.item.status === 'done' ? `${lead.item.code} ✓` : lead.item.code;
      vfxEngine.spawnArcProjectile(fromPt, folderPt, {
        color: '#ffe174',
        label: lead.item.code,
        durationMs: 250,
        lift: 68,
        onArrive: () => {
          if (compact) triggerOverlayAnim(ui.mobileShelfToggle, 'is-received', 800);
          for (const cf of changedFolders) triggerOverlayAnim(cf.el, 'is-snapping', 380);
          vfxEngine.spawnBurst(folderPt.x, folderPt.y, { count: 12, kind: 'gold', speedMin: 50, speedMax: 160, gravity: 175 });
          vfxEngine.spawnComicStamp(folderPt.x, folderPt.y - (compact ? 0 : 18), stamp, '#ffe174', '#241f3a', 600);
        },
      });
      return;
    }

    // 10) ROUTINE MOVE: stack squash-and-stretch 300ms + soft arc <= 12 particles, STRICTLY NO stamp!
    if (!isRetroChipSelectionId(actId)) {
      appState.lastVfxEvent = { type: 'routine', actId };
      if (hpDelta !== 0) flashHealthDeltaBadge(hpDelta);
      const target = built
        ? getElCenter(ui.shelfItems.querySelector('[data-shelf-id="tickets"]'),
          getElCenter(ui.mobileShelfToggle.querySelector('.shelf-latest'), shelfPt))
        : landedStackPt;
      const routineLabel = built
        ? `${S.shelf.ticketsDoneCount}/${S.shelf.ticketsTotal}`
        : (/^choose_node_\d+$/.test(actId)
          ? t('vfxTokenRoute')
          : actId);
      vfxEngine.spawnArcProjectile(fromPt, target, {
        color: built ? '#3be0b2' : '#ffe174',
        label: routineLabel,
        durationMs: 255,
        lift: 64,
        onArrive: () => {
          vfxEngine.spawnBurst(target.x, target.y, { count: 10, kind: built ? 'emerald' : 'gold', speedMin: 50, speedMax: 150, gravity: 195 });
        },
      });
    }
  }

  const pendingAudioCueTimers = new Set();

  function clearPendingAudioCues() {
    for (const tid of pendingAudioCueTimers) clearTimeout(tid);
    pendingAudioCueTimers.clear();
    soundEngine.cancelScheduledCues();
  }

  const audioObservedDialogs = new WeakSet();

  function bindNativeDialogAudioSync(dialogEl) {
    if (!dialogEl || audioObservedDialogs.has(dialogEl)) return;
    audioObservedDialogs.add(dialogEl);
    dialogEl.addEventListener('close', () => syncAudioMood());
    if (typeof MutationObserver === 'function') {
      const obs = new MutationObserver(() => syncAudioMood());
      obs.observe(dialogEl, { attributes: true, attributeFilter: ['open'] });
    }
  }

  function isEffectiveVictoryView(view) {
    if (!view) return false;
    if (view.status === 'won') return true;
    return Boolean(
      view.run && view.run.active && view.status !== 'playing'
      && (view.run.overtimeStopped || view.run.victoryLocked)
    );
  }

  function syncAudioMood() {
    const S = kernel.S;
    if (!S) return;
    const st = G.status();
    const isBoss = Boolean(S.boss && S.boss.active);
    const isRun = Boolean(S.run && S.run.active);
    const isDaily = Boolean(S.daily && S.daily.active);
    const smartTension = isBoss ? 0 : Math.max(0, (S.contextK - 90) / 60);
    const healthTension = (isBoss || !getModePolicy(S).hasRepoHealth) ? 0 : Math.max(0, (45 - S.repoHealth) / 45);
    const isTwistComic = Boolean(appState.activeComic && appState.activeComic.stripId === 'strip_boss_matt_twist');
    const isPaused = appState.activeModal === 'pause';
    const journalDialog = $('#project-journal');
    const weekDeskDialog = $('#week-desk');
    const workshopDialog = $('#workshop');
    if (journalDialog) bindNativeDialogAudioSync(journalDialog);
    if (weekDeskDialog) bindNativeDialogAudioSync(weekDeskDialog);
    if (workshopDialog) bindNativeDialogAudioSync(workshopDialog);
    const hasNativeDialogOpen = Boolean(
      (journalDialog && journalDialog.open)
      || (weekDeskDialog && weekDeskDialog.open)
      || (workshopDialog && workshopDialog.open)
    );
    const reading = Boolean(
      (!isTwistComic && appState.activeComic !== null)
      || appState.activeTour !== null
      || (appState.activeModal !== null && !isPaused)
      || hasNativeDialogOpen
    );

    soundEngine.setMood({
      mode: isBoss ? 'boss' : isDaily ? 'daily' : isRun ? 'run' : 'campaign',
      act: (S.mission && S.mission.act) || 1,
      stage: S.stage || 0,
      shift: S.shift || 'day',
      zone: (S.zone && S.zone.id) || 'smart',
      tension: Math.min(1, Math.max(smartTension, healthTension)),
      active: Boolean(S.shelf && S.shelf.docsAgents),
      glossary: Boolean(S.shelf && S.shelf.glossary),
      retro: Boolean(S.mission && S.mission.retroWindow),
      runPhase: isRun ? (S.run.phase || 'stage') : 'stage',
      runDay: isRun ? (S.run.day || 1) : 0,
      overtimeDay: isRun ? (S.run.overtimeDay || 0) : 0,
      bossPhase: isBoss ? (S.boss.phase || 1) : 0,
      bossSuperReady: isBoss && S.boss.superCharge >= 100,
      bossHpRatio: isBoss ? (S.boss.bossHp / Math.max(1, S.boss.bossMaxHp)) : 1,
      twistComic: isTwistComic,
      twistPanel: isTwistComic ? (appState.activeComic.currentIdx || 0) : 0,
      reading,
      paused: isPaused,
      ended: st !== 'playing',
      outcome: st,
    });
  }

  function playVictory(view, stageDone) {
    if (isMotionReduced() || document.hidden) return;
    const panel = stageDone ? ui.debriefModal : ui.end;
    if (!isElementRendered(panel)) {
      if (!stageDone && !appState.endUiMod) appState.pendingEndVictory = true;
      return;
    }
    if (!stageDone) appState.pendingEndVictory = false;
    const mode = kernel.S ? GAME_RULES.resolveMode(kernel.S) : 'campaign';
    const isEffectiveWin = isEffectiveVictoryView(view);
    const grandCelebration = !stageDone && isEffectiveWin && (
      (mode === 'campaign' && view.campaign.startStage === 1)
      || mode === 'run'
      || mode === 'daily'
    );
    triggerOverlayAnim(panel, 'is-celebrating', 1700);
    celebrate(panel, grandCelebration);
    if (stageDone) {
      const frame = panel.querySelector('.result-task .portrait-frame');
      const perfect = !view.lastStageDebrief.hadEvents;
      playPortrait(frame, 'bot', 0, { beat: perfect ? 'perfect' : 'built' });
    }
  }

  function syncAudioButtonsUI() {
    if (ui.soundBtn) ui.soundBtn.textContent = soundEngine.sfxEnabled ? t('soundOn') : t('soundOff');
    if (ui.musicBtn) ui.musicBtn.textContent = soundEngine.musicEnabled ? t('musicOn') : t('musicOff');
    syncAudioControlsUI();
  }

  function announceSr(text) {
    const msg = String(text || '').replace(/\s+/g, ' ').trim();
    if (!ui.srLiveRegion || !msg) return;
    if (msg === appState.lastSrAnnouncement) {
      ui.srLiveRegion.textContent = '';
      requestAnimationFrame(() => {
        if (ui.srLiveRegion) ui.srLiveRegion.textContent = msg;
      });
    } else {
      appState.lastSrAnnouncement = msg;
      ui.srLiveRegion.textContent = msg;
    }
  }

  function showAudioStatusToast(isMuted) {
    if (!ui.audioToast) return;
    const text = isMuted ? t('audioToastMuted') : t('audioToastUnmuted');
    ui.audioToast.textContent = text;
    ui.audioToast.dataset.muted = isMuted ? 'true' : 'false';
    ui.audioToast.hidden = false;
    announceSr(text);
    clearTimeout(appState.audioToastTimer);
    appState.audioToastTimer = setTimeout(() => {
      if (ui.audioToast) ui.audioToast.hidden = true;
    }, 1500);
  }

  function syncAudioControlsUI() {
    const muted = soundEngine.isEffectivelyMuted();
    const muteButtons = [ui.muteBtn, ui.comicMuteBtn, ui.tourMuteBtn];
    for (const btn of muteButtons) {
      if (!btn) continue;
      btn.textContent = muted ? '🔇' : '🔊';
      btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      btn.setAttribute('aria-label', muted ? t('muteBtnAriaOff') : t('muteBtnAriaOn'));
      btn.title = t('muteBtnTitle');
    }
    const mPct = Math.round(soundEngine.musicVolume * 100);
    const sPct = Math.round(soundEngine.sfxVolume * 100);
    if (ui.musicVolSlider && ui.musicVolSlider.value !== String(mPct)) {
      ui.musicVolSlider.value = String(mPct);
    }
    if (ui.musicVolVal) ui.musicVolVal.textContent = `${mPct}%`;
    if (ui.sfxVolSlider && ui.sfxVolSlider.value !== String(sPct)) {
      ui.sfxVolSlider.value = String(sPct);
    }
    if (ui.sfxVolVal) ui.sfxVolVal.textContent = `${sPct}%`;
    if (ui.menuMuteBanner) ui.menuMuteBanner.hidden = !soundEngine.masterMuted;
    if (ui.audioSlidersRow) ui.audioSlidersRow.classList.toggle('is-master-muted', Boolean(soundEngine.masterMuted));
  }

  function handleQuickMuteToggle({ showToast = false, trusted = true } = {}) {
    const wasMuted = soundEngine.isEffectivelyMuted();
    if (wasMuted && trusted) soundEngine.unlock({ force: true });
    const muted = soundEngine.toggleMasterMute();
    syncAudioButtonsUI();
    if (showToast) showAudioStatusToast(muted);
    return muted;
  }

  function bindListeners() {
    document.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || isMotionReduced()) return;
      const card = event.target.closest?.('.playing-card');
      if (card && !card.disabled) {
        const box = (card === appState.activeTiltCard && appState.activeTiltBox && appState.activeTiltBox.width > 0 && appState.activeTiltBox.height > 0)
          ? appState.activeTiltBox
          : null;
        if (box) {
          const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
          const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
          card.style.setProperty('--pitch', ((.5 - y) * 6).toFixed(2) + 'deg');
          card.style.setProperty('--yaw', ((x - .5) * 7).toFixed(2) + 'deg');
          card.style.setProperty('--shine', (x * 100).toFixed(1) + '%');
        }
      }
      const now = performance.now();
      if (now - appState.lastInput < 48) return;
      appState.lastInput = now;
      clearTimeout(appState.idleTimer);
      appState.idleTimer = setTimeout(() => idleBeat(0), 5500);
      glance(card?.querySelector('[data-forecast-zone]')?.dataset.forecastZone || ui.flaskGhost?.dataset.zone, event);
    }, { passive: true });
    for (const event of ['pointerdown', 'keydown', 'visibilitychange']) {
      document.addEventListener(event, resetIdle, true);
    }
    syncReducedMotionAttr();
    if (typeof appState.reducedMotion.addEventListener === 'function') {
      appState.reducedMotion.addEventListener('change', syncReducedMotionAttr);
    } else if (typeof appState.reducedMotion.addListener === 'function') {
      appState.reducedMotion.addListener(syncReducedMotionAttr);
    }
    window.__GA_PERF__ = {
      get renderDeckCount() { return appState.renderDeckCount; },
      get syncDomCount() { return appState.syncDomCount; },
    };
    Object.defineProperty(window, '__GA_ART_STAGE__', {
      configurable: true,
      enumerable: true,
      get() {
        return computeArtStageSnapshot();
      },
    });
    window.__GA_VFX__ = {
      get rafId() { return vfxEngine.rafId; },
      get activeParticles() { return vfxEngine.particles.length; },
      get activeEffects() { return vfxEngine.activeEffectCount(); },
      get stamps() { return vfxEngine.stamps.map((s) => ({ x: s.x, y: s.y, text: s.text })); },
      get activeShakes() { return vfxEngine.shakes.map((s) => (s.el && s.el.id) || ''); },
      get isReducedMotion() { return isMotionReduced(); },
      get prefetched() { return [...prefetchedAssets]; },
      get dpr() { return vfxEngine.dpr; },
      get lastEvent() { return appState.lastVfxEvent; },
      clearAll() {
        clearVfxTimers();
        vfxEngine.clearAll();
      },
    };
    window.__GA_SOUND__ = {
      get unlocked() { return soundEngine.unlocked; },
      get audioUnavailable() { return soundEngine.audioUnavailable; },
      get hasContext() { return Boolean(soundEngine.ctx); },
      get ctx() { return soundEngine.ctx; },
      get ctxState() { return soundEngine.ctx ? soundEngine.ctx.state : null; },
      get timer() { return soundEngine.timer; },
      get schedulerRunning() { return soundEngine.timer !== null; },
      get scheduleTicks() { return soundEngine._scheduleTicks; },
      get stepIndex() { return soundEngine.stepIndex; },
      get mood() { return soundEngine.mood; },
      get lastCueKind() { return soundEngine.lastCueKind; },
      set lastCueKind(val) { soundEngine.lastCueKind = val; },
      get _schedule() {
        const fn = soundEngine._schedule;
        return (...args) => fn.apply(soundEngine, args);
      },
      set _schedule(fn) { soundEngine._schedule = fn; },
      toggleMusic() { return soundEngine.toggleMusic(); },
      toggleSfx() { return soundEngine.toggleSfx(); },
      playCue(kind) { return soundEngine.playCue(kind); },
      get currentScene() { soundEngine._commitElapsedTransition(); return soundEngine.currentScene; },
      get pendingScene() { soundEngine._commitElapsedTransition(); return soundEngine.pendingScene; },
      get tempo() { soundEngine._commitElapsedTransition(); return soundEngine.tempo; },
      get targetTempo() { return soundEngine.targetTempo; },
      get paused() { return soundEngine.mood.paused; },
      get reading() { return soundEngine.mood.reading; },
      get masterMuted() { return soundEngine.masterMuted; },
      get musicEnabled() { return soundEngine.musicEnabled; },
      get sfxEnabled() { return soundEngine.sfxEnabled; },
      get musicVolume() { return soundEngine.musicVolume; },
      get sfxVolume() { return soundEngine.sfxVolume; },
      get musicFilterFreq() { return soundEngine.musicFilter ? soundEngine.musicFilter.frequency.value : null; },
      get musicBusGain() { return soundEngine.musicBus ? soundEngine.musicBus.gain.value : null; },
      get targetCutoff() { return soundEngine._computeBusTargets().targetCutoff; },
      get targetMusicGain() { return soundEngine._computeBusTargets().targetMusic; },
      get previewActive() { return soundEngine._isPreviewActive(); },
      get recentCues() { return soundEngine._recentCues.map((c) => c.kind); },
      clearRecentCues() { soundEngine._recentCues.length = 0; },
      engine: soundEngine,
    };
    soundEngine.bindUnlock(document);
    for (const btn of [ui.muteBtn, ui.comicMuteBtn, ui.tourMuteBtn]) {
      if (!btn) continue;
      btn.addEventListener('click', (ev) => {
        handleQuickMuteToggle({ showToast: false, trusted: ev?.isTrusted !== false });
      });
    }
    if (ui.menuUnmuteBtn) {
      ui.menuUnmuteBtn.addEventListener('click', (ev) => {
        if (soundEngine.masterMuted) {
          handleQuickMuteToggle({ showToast: false, trusted: ev?.isTrusted !== false });
        }
      });
    }
    if (ui.musicVolSlider) {
      ui.musicVolSlider.addEventListener('input', (ev) => {
        const pct = Number(ui.musicVolSlider.value) || 0;
        if (pct > 0 && ev?.isTrusted !== false) {
          const willHaveAudio = soundEngine.musicEnabled || (soundEngine.sfxEnabled && soundEngine.sfxVolume > 0);
          if (willHaveAudio) soundEngine.unlock({ force: true });
        }
        soundEngine.setMusicVolume(pct / 100, { preview: true });
        syncAudioButtonsUI();
      });
    }
    if (ui.sfxVolSlider) {
      ui.sfxVolSlider.addEventListener('input', (ev) => {
        const pct = Number(ui.sfxVolSlider.value) || 0;
        if (pct > 0 && ev?.isTrusted !== false) {
          const willHaveAudio = soundEngine.sfxEnabled || (soundEngine.musicEnabled && soundEngine.musicVolume > 0);
          if (willHaveAudio) soundEngine.unlock({ force: true });
        }
        soundEngine.setSfxVolume(pct / 100, { preview: true });
        syncAudioButtonsUI();
      });
    }
    ui.soundBtn.addEventListener('click', (ev) => {
      const turningOn = !soundEngine.sfxEnabled;
      if (turningOn && ev?.isTrusted !== false && (soundEngine.sfxVolume > 0 || (soundEngine.musicEnabled && soundEngine.musicVolume > 0))) {
        soundEngine.unlock({ force: true });
      }
      soundEngine.toggleSfx();
      syncAudioButtonsUI();
    });
    ui.musicBtn.addEventListener('click', (ev) => {
      const turningOn = !soundEngine.musicEnabled;
      if (turningOn && ev?.isTrusted !== false && (soundEngine.musicVolume > 0 || (soundEngine.sfxEnabled && soundEngine.sfxVolume > 0))) {
        soundEngine.unlock({ force: true });
      }
      soundEngine.toggleMusic();
      syncAudioButtonsUI();
    });
  }

  function clearVfxCanvas() { vfxEngine.clearAll(); }

  function scheduleIdlePrefetch() {
    const mode = kernel.S ? GAME_RULES.resolveMode(kernel.S) : 'campaign';
    const urls = getModeIdlePrefetchUrls(mode);
    return idlePrefetchAssets(urls, {
      prefetchedStore: prefetchedAssets,
      onComplete: () => {},
    });
  }

  return {
    announceSr,
    bindNativeDialogAudioSync,
    clearPendingAudioCues,
    clearVfxTimers,
    getElCenter,
    glance,
    handleQuickMuteToggle,
    isEffectiveVictoryView,
    isElementRendered,
    isMotionReduced,
    orchestrateMoveVfx,
    playPortrait,
    playTeamPose,
    playVictory,
    prefetchedAssets,
    reactToMove,
    resetIdle,
    scheduleVfxTimer,
    spreadHandNeighbors,
    syncArtStageSnapshot,
    syncAudioButtonsUI,
    syncAudioControlsUI,
    syncAudioMood,
    syncReducedMotionAttr,
    triggerOverlayAnim,
    vfxEngine,
    bindListeners,
    clearVfxCanvas,
    scheduleIdlePrefetch,
  };
}
