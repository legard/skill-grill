// Game-Anything kernel: turns a pure rules definition into window.__GA__.
// The random generator lives inside the state, so reset/snapshot/restore are exact for free.
(function () {
  function mulberry32Step(state) {
    const nextState = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(nextState ^ (nextState >>> 15), nextState | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return {
      state: nextState,
      value: ((t ^ (t >>> 14)) >>> 0) / 4294967296,
    };
  }

  function makeKernel(def, makeReset) {
    let S = null;
    const listeners = [];
    let quiet = false;
    const clone = (x) => JSON.parse(JSON.stringify(x));

    function rand() {
      const step = mulberry32Step(S._rng);
      S._rng = step.state;
      return step.value;
    }
    const tools = {
      rand,
      int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)),
      pick: (arr) => arr[Math.floor(rand() * arr.length)],
      chance: (p) => rand() < p,
      log: (text, kind) => { S.log.push({ t: S.turn, text, kind: kind || 'info' }); if (S.log.length > 60) S.log.shift(); },
    };
    const emit = (ev, a) => { if (!quiet) listeners.forEach((f) => f(ev, a)); };
    // A synchronous rules probe can suppress view notifications while it explores a snapshot.
    function withoutNotifications(run) {
      const previous = quiet;
      quiet = true;
      try { return run(); }
      finally { quiet = previous; }
    }

    function resetState(seed, setup, descriptor) {
      seed = (seed >>> 0) || 1;
      S = { _rng: Math.imul(seed, 2654435761) >>> 0, seed, turn: 0, stepSeq: 0, log: [] };
      Object.assign(S, def.init(seed, tools));
      if (setup) setup(S);
      emit('reset', descriptor);
    }
    function status() { return def.status(S); }
    function legalActions() { return status() === 'playing' ? def.actions(S) : []; }
    function find(a) {
      const id = typeof a === 'string' ? a : a && a.id;
      return legalActions().find((x) => x.id === id);
    }
    function step(a) {
      const act = find(a);
      if (!act) return false;
      let payload = act;
      if (a?.target !== undefined && act.targets) {
        if (!act.targets.some(option => option.target === a.target)) return false;
        payload = { ...act, target: a.target };
      }
      if (a && typeof a === 'object' && a.replaceSlot !== undefined) {
        if (!Number.isInteger(a.replaceSlot) || a.replaceSlot < 0 || a.replaceSlot >= (act.replaceSlotCount || 0)) {
          return false;
        }
        payload = { ...act, replaceSlot: a.replaceSlot };
      }
      def.apply(S, payload, tools);
      S.stepSeq = (Number(S.stepSeq) || 0) + 1;
      if (!S.rolledBack && payload.consumesTurn !== false) {
        S.turn += 1;
      }
      emit('step', payload);
      return true;
    }
    return {
      def,
      on: (f) => listeners.push(f),
      get S() { return S; },
      api: {
        version: 1,
        withoutNotifications,
        reset: makeReset ? makeReset(resetState) : (seed) => resetState(seed),
        state: () => clone(S),
        status,
        legalActions: () => clone(legalActions()),
        step,
        progress: () => Math.max(0, Math.min(1, def.progress(S))),
        snapshot: () => clone(S),
        restore: (snap) => { S = clone(snap); if (typeof def.onRestore === 'function') def.onRestore(S); emit('restore'); },
        actionTags: (a) => { const act = find(a); return act && def.tags ? def.tags(S, act) : []; },
        phase: () => (def.phase ? String(def.phase(S)) : 'all'),
      },
    };
  }
  makeKernel.mulberry32Step = mulberry32Step;
  window.GAKernel = makeKernel;
})();
