import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_MODIFIERS,
  GAME_RULES,
} from '../../public/play/rules.js';
import {
  makePolicy,
} from '../../agents/policy.mjs';
import {
  runBalanceEpisode,
} from './_helpers.mjs';

test('Balance T08 (Slice 5): Level 1 CI Gate — Daily Grill (365 calendar dates, 8 modifiers, S-rates & tactical shifts)', () => {
  const makeLcg = (seed) => {
    let w = (seed >>> 0) || 42;
    return {
      rand() {
        w = (Math.imul(w, 1664525) + 1013904223) >>> 0;
        return w / 4294967296;
      },
    };
  };

  const startMs = Date.UTC(2026, 0, 1);
  const dates = Array.from({ length: 365 }, (_, i) => new Date(startMs + i * 86400000).toISOString().slice(0, 10));

  const runDailyMode = (mode) => {
    const pol = makePolicy(mode);
    let wins = 0;
    let sRanks = 0;
    let hackRuns = 0;
    let hackSRanks = 0;
    const byMod = {};
    for (const m of DAILY_MODIFIERS) {
      byMod[m.id] = {
        n: 0,
        wins: 0,
        sRanks: 0,
        compacts: 0,
        subagents: 0,
        clears: 0,
        fanouts: 0,
        hoursLeftSum: 0,
        peakSum: 0,
      };
    }
    for (const d of dates) {
      const S = GAME_RULES.makeDailyState(d, makeLcg(1));
      const modId = S.daily.modifier.id;
      const st = byMod[modId];
      st.n += 1;
      const r = runBalanceEpisode(S, pol);
      if (r.status === 'won') {
        wins += 1;
        st.wins += 1;
        if (r.rank === 'S') {
          sRanks += 1;
          st.sRanks += 1;
        }
      }
      if (r.denisHacksUsed > 0) {
        hackRuns += 1;
        if (r.status === 'won' && r.rank === 'S') hackSRanks += 1;
      }
      st.compacts += r.actionCounts.compact || 0;
      st.subagents += r.actionCounts.subagent || 0;
      st.clears += r.actionCounts.clear || 0;
      st.fanouts += r.actionCounts['implement-spec'] || 0;
      st.hoursLeftSum += r.stageHoursSum;
      st.peakSum += r.peakTokens;
    }
    return { wins, sRanks, hackRuns, hackSRanks, byMod };
  };

  const opt = runDailyMode('optimal');
  const caut = runDailyMode('cautious');
  const risky = runDailyMode('risky');

  // 1. optimal: 365/365 (100%) wins, >=70% S yearly avg, >=60% S on each of 8 modifiers
  assert.equal(opt.wins, 365, `Daily Grill optimal must win 365/365, got ${opt.wins}/365`);
  const optSPct = (opt.sRanks / 365) * 100;
  assert.ok(optSPct >= 70, `Daily Grill optimal yearly S-rate must be >= 70%, got ${optSPct.toFixed(1)}%`);
  const minModDays = Math.floor(365 / DAILY_MODIFIERS.length);
  for (const m of DAILY_MODIFIERS) {
    const st = opt.byMod[m.id];
    assert.ok(st.n >= minModDays, `Modifier ${m.id} must appear evenly across 365 days (>=${minModDays}), got n=${st.n}`);
    assert.equal(st.wins, st.n, `Modifier ${m.id} optimal must win 100%, got ${st.wins}/${st.n}`);
    const modSPct = (st.sRanks / st.n) * 100;
    assert.ok(modSPct >= 60, `Modifier ${m.id} optimal S-rate must be >= 60%, got ${modSPct.toFixed(1)}%`);
  }

  // 2. cautious has lower S-rank rate than optimal
  assert.ok(
    caut.sRanks < opt.sRanks,
    `Daily Grill cautious S-ranks (${caut.sRanks}) must be strictly below optimal (${opt.sRanks})`,
  );

  // 3. risky with Denis Shortcut gets 0% S
  assert.ok(risky.hackRuns > 0, 'Daily Grill risky must use Denis Shortcuts on at least some dates');
  assert.equal(risky.hackSRanks, 0, 'Daily Grill risky with Denis Shortcut must get 0% S');

  // 4. Measurable tactical shift across the 8 modifiers
  assert.equal(opt.byMod.no_compact.compacts, 0, 'no_compact modifier must have 0 /compact actions');
  assert.equal(opt.byMod.single_implement.fanouts, 0, 'single_implement modifier must have 0 /implement-spec actions');
  const profiles = DAILY_MODIFIERS.map((m) => {
    const st = opt.byMod[m.id];
    return {
      id: m.id,
      vec: [
        st.compacts / st.n,
        st.subagents / st.n,
        st.clears / st.n,
        st.fanouts / st.n,
        st.hoursLeftSum / st.n,
        st.peakSum / st.n,
      ],
    };
  });
  // Verify every pair of modifiers has a measurable tactical shift (Euclidean distance > 0.25 on normalized metrics)
  for (let i = 0; i < profiles.length; i++) {
    for (let j = i + 1; j < profiles.length; j++) {
      const a = profiles[i].vec;
      const b = profiles[j].vec;
      const diff = Math.abs(a[0] - b[0]) * 4
        + Math.abs(a[1] - b[1]) * 4
        + Math.abs(a[2] - b[2]) * 2
        + Math.abs(a[3] - b[3]) * 2
        + Math.abs(a[4] - b[4]) * 0.5
        + Math.abs(a[5] - b[5]) * 0.1;
      assert.ok(
        diff > 0.25,
        `Modifiers ${profiles[i].id} and ${profiles[j].id} must produce measurably distinct tactical profiles (diff=${diff.toFixed(3)})`,
      );
    }
  }
});
