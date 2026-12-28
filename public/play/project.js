// Persistent project records carry keys and references. Reading the journal never
// turns a reference into a Stack block. Branches and sessions are independent.
import { recordReceipt } from './receipts.js';
import { recordGraph } from './build-graph.js';
import { recordActOne } from './act-one.js';
import { t } from './i18n/index.js';
import { formatHours } from './i18n/plural.js';

const DOSSIER_STAGES = [
  {
    num: 1,
    scenarioId: 'pay-checkout-setup',
    code: '',
    dayKey: 'dossierS1Day',
    titleKey: 'dossierS1Title',
    currentKey: 'dossierS1Current',
    doneKey: 'dossierS1Done',
    artifact: 'GLOSSARY.md + PAY-101',
    cast: [
      { id: 'lena', nameKey: 'speaker_lena', roleKey: 'dossierRolePM', stanceKey: 'dossierS1Cast1', avatar: 'assets/characters/lena-pitch.webp' },
      { id: 'denis', nameKey: 'speaker_denis', roleKey: 'dossierRoleCoder', stanceKey: 'dossierS1Cast2', avatar: 'assets/characters/denis-rush.webp' },
      { id: 'matt', nameKey: 'speaker_matt', roleKey: 'dossierRoleMentor', stanceKey: 'dossierS1Cast3', avatar: 'assets/characters/matt-calm.webp' },
    ],
    clues: [
      { id: 's1-rules', tone: 'warn', icon: '📄', titleKey: 'dossierS1Clue1Title', metricKey: 'dossierS1Clue1Metric', descKey: 'dossierS1Clue1Desc' },
      { id: 's1-charge', tone: 'danger', icon: '💳', titleKey: 'dossierS1Clue2Title', metricKey: 'dossierS1Clue2Metric', descKey: 'dossierS1Clue2Desc' },
    ],
  },
  {
    num: 2,
    scenarioId: 'wh-storm-triage',
    code: 'HOOKS-201',
    dayKey: 'dossierS2Day',
    titleKey: 'dossierS2Title',
    currentKey: 'dossierS2Current',
    doneKey: 'dossierS2Done',
    artifact: 'HOOKS-201 / 202',
    cast: [
      { id: 'denis', nameKey: 'speaker_denis', roleKey: 'dossierRoleCoder', stanceKey: 'dossierS2Cast1', avatar: 'assets/characters/denis-rush.webp' },
      { id: 'bot', nameKey: 'speaker_bot', roleKey: 'dossierRoleAgent', stanceKey: 'dossierS2Cast2', avatar: 'assets/characters/bot-smart.webp' },
      { id: 'support', nameKey: 'dossierActorSupport', roleKey: 'dossierRoleSupport', stanceKey: 'dossierS2Cast3', initialsKey: 'dossierInitialsSupport' },
    ],
    clues: [
      { id: 's2-inbox', tone: 'warn', icon: '📬', titleKey: 'dossierS2Clue1Title', metric: '16k', descKey: 'dossierS2Clue1Desc' },
      { id: 's2-ticket', tone: 'danger', icon: '🎟', titleKey: 'dossierS2Clue2Title', metric: '1/2', descKey: 'dossierS2Clue2Desc' },
    ],
  },
  {
    num: 3,
    scenarioId: 'wh-flaky-bug',
    code: 'HOOKS-203',
    dayKey: 'dossierS3Day',
    titleKey: 'dossierS3Title',
    currentKey: 'dossierS3Current',
    doneKey: 'dossierS3Done',
    artifact: 'regression.test',
    cast: [
      { id: 'denis', nameKey: 'speaker_denis', roleKey: 'dossierRoleCoder', stanceKey: 'dossierS3Cast1', avatar: 'assets/characters/denis-panic.webp' },
      { id: 'lena', nameKey: 'speaker_lena', roleKey: 'dossierRolePM', stanceKey: 'dossierS3Cast2', avatar: 'assets/characters/lena-skeptic.webp' },
      { id: 'bot', nameKey: 'speaker_bot', roleKey: 'dossierRoleAgent', stanceKey: 'dossierS3Cast3', avatar: 'assets/characters/bot-focus.webp' },
    ],
    clues: [
      { id: 's3-dup', tone: 'danger', icon: '🔁', titleKey: 'dossierS3Clue1Title', metric: 'HOOKS-203', descKey: 'dossierS3Clue1Desc' },
      { id: 's3-log', tone: 'warn', icon: '📦', titleKey: 'dossierS3Clue2Title', metric: '56k', descKey: 'dossierS3Clue2Desc' },
    ],
  },
  {
    num: 4,
    scenarioId: 'cart-oneclick-ui',
    code: 'CART-41/42',
    dayKey: 'dossierS4Day',
    titleKey: 'dossierS4Title',
    currentKey: 'dossierS4Current',
    doneKey: 'dossierS4Done',
    artifactKey: 'dossierS4Artifact',
    cast: [
      { id: 'lena', nameKey: 'speaker_lena', roleKey: 'dossierRolePM', stanceKey: 'dossierS4Cast1', avatar: 'assets/characters/lena-pitch.webp' },
      { id: 'denis', nameKey: 'speaker_denis', roleKey: 'dossierRoleCoder', stanceKey: 'dossierS4Cast2', avatar: 'assets/characters/denis-cocky.webp' },
      { id: 'bot', nameKey: 'speaker_bot', roleKey: 'dossierRoleAgent', stanceKey: 'dossierS4Cast3', avatar: 'assets/characters/bot-strained.webp' },
    ],
    clues: [
      { id: 's4-stack', tone: 'warn', icon: '🧹', titleKey: 'dossierS4Clue1Title', metric: '96k / 100k', descKey: 'dossierS4Clue1Desc' },
      { id: 's4-coupon', tone: 'danger', icon: '🏷', titleKey: 'dossierS4Clue2Title', metric: 'CART-41/42', descKey: 'dossierS4Clue2Desc' },
    ],
  },
  {
    num: 5,
    scenarioId: 'lena-pitch-offrepo',
    code: 'PILOT',
    dayKey: 'dossierS5Day',
    titleKey: 'dossierS5Title',
    currentKey: 'dossierS5Current',
    doneKey: 'dossierS5Done',
    artifactKey: 'dossierS5Artifact',
    cast: [
      { id: 'lena', nameKey: 'speaker_lena', roleKey: 'dossierRolePM', stanceKey: 'dossierS5Cast1', avatar: 'assets/characters/lena-urgent.webp' },
      { id: 'board', nameKey: 'dossierActorBoard', roleKey: 'dossierRoleBoard', stanceKey: 'dossierS5Cast2', initialsKey: 'dossierInitialsBoard' },
      { id: 'bot', nameKey: 'speaker_bot', roleKey: 'dossierRoleAgent', stanceKey: 'dossierS5Cast3', avatar: 'assets/characters/bot-strained.webp' },
    ],
    clues: [
      { id: 's5-jargon', tone: 'jargon', icon: '🌫', titleKey: 'dossierS5Clue1Title', metric: '58k', descKey: 'dossierS5Clue1Desc' },
      { id: 's5-offrepo', tone: 'warn', icon: '🎯', titleKey: 'dossierS5Clue2Title', metricKey: 'dossierS5Clue2Metric', descKey: 'dossierS5Clue2Desc' },
    ],
  },
  {
    num: 6,
    scenarioId: 'auth-middleware-debt',
    code: 'AUTH-42',
    dayKey: 'dossierS6Day',
    titleKey: 'dossierS6Title',
    currentKey: 'dossierS6Current',
    doneKey: 'dossierS6Done',
    artifact: 'AUTH-42 + ADR',
    cast: [
      { id: 'lena', nameKey: 'speaker_lena', roleKey: 'dossierRolePM', stanceKey: 'dossierS6Cast1', avatar: 'assets/characters/lena-skeptic.webp' },
      { id: 'denis', nameKey: 'speaker_denis', roleKey: 'dossierRoleCoder', stanceKey: 'dossierS6Cast2', avatar: 'assets/characters/denis-rush.webp' },
      { id: 'matt', nameKey: 'speaker_matt', roleKey: 'dossierRoleMentor', stanceKey: 'dossierS6Cast3', avatar: 'assets/characters/matt-explain.webp' },
    ],
    clues: [
      { id: 's6-copies', tone: 'danger', icon: '🧩', titleKey: 'dossierS6Clue1Title', metricKey: 'dossierS6Clue1Metric', descKey: 'dossierS6Clue1Desc' },
      { id: 's6-guest', tone: 'warn', icon: '🛡', titleKey: 'dossierS6Clue2Title', metric: 'AUTH-42', descKey: 'dossierS6Clue2Desc' },
    ],
  },
  {
    num: 7,
    scenarioId: 'db-zero-downtime-map',
    code: 'BILLING-70',
    dayKey: 'dossierS7Day',
    titleKey: 'dossierS7Title',
    currentKey: 'dossierS7Current',
    doneKey: 'dossierS7Done',
    artifactKey: 'dossierS7Artifact',
    cast: [
      { id: 'lena', nameKey: 'speaker_lena', roleKey: 'dossierRolePM', stanceKey: 'dossierS7Cast1', avatar: 'assets/characters/lena-urgent.webp' },
      { id: 'denis', nameKey: 'speaker_denis', roleKey: 'dossierRoleCoder', stanceKey: 'dossierS7Cast2', avatar: 'assets/characters/denis-panic.webp' },
      { id: 'matt', nameKey: 'speaker_matt', roleKey: 'dossierRoleMentor', stanceKey: 'dossierS7Cast3', avatar: 'assets/characters/matt-explain.webp' },
    ],
    clues: [
      { id: 's7-map', tone: 'warn', icon: '🗺', titleKey: 'dossierS7Clue1Title', metric: 'BILLING-70', descKey: 'dossierS7Clue1Desc' },
      { id: 's7-noise', tone: 'danger', icon: '🧱', titleKey: 'dossierS7Clue2Title', metric: '42k', descKey: 'dossierS7Clue2Desc' },
    ],
  },
  {
    num: 8,
    scenarioId: 'ana-oauth-wall',
    code: 'ANALYTICS-108',
    dayKey: 'dossierS8Day',
    titleKey: 'dossierS8Title',
    currentKey: 'dossierS8Current',
    doneKey: 'dossierS8Done',
    artifact: 'ANALYTICS-108',
    cast: [
      { id: 'lena', nameKey: 'speaker_lena', roleKey: 'dossierRolePM', stanceKey: 'dossierS8Cast1', avatar: 'assets/characters/lena-skeptic.webp' },
      { id: 'irina', nameKey: 'surveyIrina', roleKey: 'dossierRoleAnalytics', stanceKey: 'dossierS8Cast2', initialsKey: 'dossierInitialsIrina' },
      { id: 'denis', nameKey: 'speaker_denis', roleKey: 'dossierRoleCoder', stanceKey: 'dossierS8Cast3', avatar: 'assets/characters/denis-cocky.webp' },
    ],
    clues: [
      { id: 's8-churn', tone: 'danger', icon: '📊', titleKey: 'dossierS8Clue1Title', metricKey: 'dossierS8Clue1Metric', descKey: 'dossierS8Clue1Desc' },
      { id: 's8-oauth', tone: 'warn', icon: '🔐', titleKey: 'dossierS8Clue2Title', metric: '48k', descKey: 'dossierS8Clue2Desc' },
    ],
  },
  {
    num: 9,
    scenarioId: 'pay-nightshift-pack',
    code: 'PAY-301…304',
    dayKey: 'dossierS9Day',
    titleKey: 'dossierS9Title',
    currentKey: 'dossierS9Current',
    doneKey: 'dossierS9Done',
    artifact: 'PAY-301…304',
    cast: [
      { id: 'lena', nameKey: 'speaker_lena', roleKey: 'dossierRolePM', stanceKey: 'dossierS9Cast1', avatar: 'assets/characters/lena-urgent.webp' },
      { id: 'denis', nameKey: 'speaker_denis', roleKey: 'dossierRoleCoder', stanceKey: 'dossierS9Cast2', avatar: 'assets/characters/denis-rush.webp' },
      { id: 'bot', nameKey: 'speaker_bot', roleKey: 'dossierRoleAgent', stanceKey: 'dossierS9Cast3', avatar: 'assets/characters/bot-focus.webp' },
    ],
    clues: [
      { id: 's9-jargon', tone: 'jargon', icon: '🧾', titleKey: 'dossierS9Clue1Title', metric: '18k', descKey: 'dossierS9Clue1Desc' },
      { id: 's9-archive', tone: 'warn', icon: '🗂', titleKey: 'dossierS9Clue2Title', metric: '64k', descKey: 'dossierS9Clue2Desc' },
    ],
  },
  {
    num: 10,
    scenarioId: 'pay-friday-boss',
    code: 'RELEASE-100',
    dayKey: 'dossierS10Day',
    titleKey: 'dossierS10Title',
    currentKey: 'dossierS10Current',
    doneKey: 'dossierS10Done',
    artifact: 'RELEASE-100',
    cast: [
      { id: 'lena', nameKey: 'speaker_lena', roleKey: 'dossierRolePM', stanceKey: 'dossierS10Cast1', avatar: 'assets/characters/lena-urgent.webp' },
      { id: 'denis', nameKey: 'speaker_denis', roleKey: 'dossierRoleCoder', stanceKey: 'dossierS10Cast2', avatar: 'assets/characters/denis-rush.webp' },
      { id: 'legal', nameKey: 'dossierActorLegal', roleKey: 'dossierRoleLegal', stanceKey: 'dossierS10Cast3', initialsKey: 'dossierInitialsLegal' },
    ],
    clues: [
      { id: 's10-api', tone: 'danger', icon: '⚡', titleKey: 'dossierS10Clue1Title', metricKey: 'dossierS10Clue1Metric', descKey: 'dossierS10Clue1Desc' },
      { id: 's10-stack', tone: 'jargon', icon: '🌫', titleKey: 'dossierS10Clue2Title', metric: '96k / 100k', descKey: 'dossierS10Clue2Desc' },
    ],
  },
];

function resolveStageScenarioId(S, num) {
  if (S?.mission?.num === num && S.mission.scenarioId) return S.mission.scenarioId;
  if (Array.isArray(S?.campaignLineup) && S.campaignLineup[num - 1]) return S.campaignLineup[num - 1];
  const futureMatch = Array.isArray(S?.future) ? S.future.find((x) => x && x.num === num) : null;
  if (futureMatch?.scenarioId) return futureMatch.scenarioId;
  const matMatch = (S?.project?.materials || []).find((x) => x && x.stage === num && x.task);
  if (matMatch?.task) return matMatch.task;
  return DOSSIER_STAGES[num - 1]?.scenarioId || null;
}

function rotatedStageArtifact(S, stageNum, loc) {
  const mats = (S?.project?.materials || []).filter((x) => x && x.stage === stageNum && x.location !== 'link' && x.name !== 'brief');
  const names = [...new Set(mats.map((x) => x.name))];
  if (names.length > 0) return names.slice(-2).join(' + ');
  return t(loc, 'dossierRotatedArtifact', { n: stageNum });
}

function buildRotatedStageCast(m, scenarioId, loc) {
  const leadId = m.intro?.speaker && ['lena', 'denis', 'matt', 'bot'].includes(m.intro.speaker)
    ? m.intro.speaker
    : 'lena';
  const roleBySpeaker = {
    lena: 'dossierRolePM',
    denis: 'dossierRoleCoder',
    matt: 'dossierRoleMentor',
    bot: 'dossierRoleAgent',
  };
  const leadAvatar = resolveSceneLineAvatar(leadId, m.intro?.emotion, null);
  const cast = [
    {
      id: leadId,
      name: t(loc, `speaker_${leadId}`),
      role: t(loc, roleBySpeaker[leadId] || 'dossierRolePM'),
      stance: t(loc, `sc_${scenarioId}_bark`),
      avatar: leadAvatar,
      initials: null,
    },
  ];
  if (leadId !== 'bot') {
    cast.push({
      id: 'bot',
      name: t(loc, 'speaker_bot'),
      role: t(loc, 'dossierRoleAgent'),
      stance: t(loc, 'dossierRotatedBotStance'),
      avatar: 'assets/characters/bot-smart.webp',
      initials: null,
    });
  }
  if (leadId !== 'matt') {
    cast.push({
      id: 'matt',
      name: t(loc, 'speaker_matt'),
      role: t(loc, 'dossierRoleMentor'),
      stance: t(loc, 'dossierRotatedMattStance'),
      avatar: 'assets/characters/matt-explain.webp',
      initials: null,
    });
  }
  return cast;
}

function buildRotatedStageClues(m, scenarioId, loc) {
  const blocks = Array.isArray(m.startStack) ? m.startStack : [];
  const taskBlock = blocks.find((b) => b && b.kind === 'task') || blocks[0] || null;
  const hazardBlock = blocks.find((b) => b && (b.jargon || b.noise)) || null;
  const primarySource = Array.isArray(m.sources) && m.sources.length > 0 ? m.sources[0] : null;
  const totalStartK = Number(m.startTokens) || blocks.reduce((sum, b) => sum + (Number(b?.tokensK) || 0), 0);
  const clues = [
    {
      id: `s${m.num}-rot-scope`,
      tone: 'warn',
      icon: '📄',
      title: taskBlock?.msgKey ? t(loc, taskBlock.msgKey) : t(loc, `sc_${scenarioId}_title`),
      metric: totalStartK > 0 ? `${totalStartK}k` : t(loc, 'dossierRotatedScopeMetric'),
      desc: t(loc, `sc_${scenarioId}_mission`),
    },
  ];
  if (primarySource) {
    clues.push({
      id: `s${m.num}-rot-source`,
      tone: 'danger',
      icon: '📦',
      title: t(loc, primarySource.labelKey),
      metric: `${primarySource.tokensK}k`,
      desc: t(loc, primarySource.findingKey),
    });
  } else if (hazardBlock) {
    clues.push({
      id: `s${m.num}-rot-hazard`,
      tone: hazardBlock.jargon ? 'jargon' : 'danger',
      icon: hazardBlock.jargon ? '🌫' : '🧱',
      title: hazardBlock.msgKey ? t(loc, hazardBlock.msgKey) : t(loc, 'dossierRotatedHazardMetric'),
      metric: `${hazardBlock.tokensK}k`,
      desc: t(loc, `sc_${scenarioId}_bark`),
    });
  }
  return clues;
}

function buildProjectDossier(S, scenes, loc) {
  const m = S && S.mission;
  if (!m) return null;
  const stageNum = Math.max(1, Math.min(10, Number(m.num) || 1));
  const spec = DOSSIER_STAGES[stageNum - 1] || DOSSIER_STAGES[0];
  const currentScenarioId = resolveStageScenarioId(S, stageNum);
  const isRotatedCurrent = Boolean(currentScenarioId && currentScenarioId !== spec.scenarioId);
  const actNum = stageNum <= 3 ? 1 : (stageNum <= 7 ? 2 : 3);
  const shiftLabel = t(loc, S.shift === 'night' ? 'shiftNight' : 'shiftDay');
  const hoursLabel = formatHours(Math.max(0, Number(S.hoursLeft) || 0), { locale: loc });
  const stageTitle = isRotatedCurrent ? t(loc, `sc_${currentScenarioId}_title`) : t(loc, spec.titleKey);
  const fullTitle = (!isRotatedCurrent && spec.code && !stageTitle.includes(spec.code))
    ? `${spec.code} · ${stageTitle}`
    : stageTitle;
  const stageScenes = scenes.filter((sc) => sc.stage === stageNum);

  const cast = isRotatedCurrent
    ? buildRotatedStageCast(m, currentScenarioId, loc)
    : spec.cast.map((c) => ({
      id: c.id,
      name: t(loc, c.nameKey),
      role: t(loc, c.roleKey),
      stance: t(loc, c.stanceKey),
      avatar: c.avatar || null,
      initials: c.initialsKey ? t(loc, c.initialsKey) : (c.initials || null),
    }));

  const clues = isRotatedCurrent
    ? buildRotatedStageClues(m, currentScenarioId, loc)
    : spec.clues.map((cl) => ({
      id: cl.id,
      tone: cl.tone,
      icon: cl.icon,
      title: t(loc, cl.titleKey),
      metric: cl.metricKey ? t(loc, cl.metricKey) : cl.metric,
      desc: t(loc, cl.descKey),
    }));

  const weekMap = DOSSIER_STAGES.map((item) => {
    const status = item.num < stageNum ? 'done' : (item.num === stageNum ? 'current' : 'future');
    const itemScenes = status === 'future' ? [] : scenes.filter((sc) => sc.stage === item.num);
    const itemScenarioId = resolveStageScenarioId(S, item.num);
    const isRotatedItem = Boolean(itemScenarioId && itemScenarioId !== item.scenarioId);
    const title = isRotatedItem ? t(loc, `sc_${itemScenarioId}_title`) : t(loc, item.titleKey);
    const summary = status === 'future'
      ? t(loc, 'dossierWeekFuture')
      : isRotatedItem
        ? (status === 'current'
          ? t(loc, `sc_${itemScenarioId}_mission`)
          : t(loc, 'dossierRotatedDone', { title }))
        : (status === 'current' ? t(loc, item.currentKey) : t(loc, item.doneKey));
    const artifact = status === 'future'
      ? t(loc, 'dossierWeekUpcomingArtifact')
      : isRotatedItem
        ? rotatedStageArtifact(S, item.num, loc)
        : (item.artifactKey ? t(loc, item.artifactKey) : item.artifact);
    return {
      num: item.num,
      scenarioId: itemScenarioId,
      status,
      day: t(loc, item.dayKey),
      title,
      summary,
      artifact,
      sceneIds: itemScenes.map((sc) => sc.id),
      hasScene: status !== 'future' && itemScenes.length > 0,
    };
  });

  return {
    stageNum,
    scenarioId: currentScenarioId,
    kicker: t(loc, 'dossierKicker', { n: stageNum }),
    title: fullTitle,
    stamp: t(loc, 'dossierStamp', { act: actNum, shift: shiftLabel, hours: hoursLabel }),
    sceneIds: stageScenes.map((sc) => sc.id),
    hasScene: stageScenes.length > 0,
    cast,
    clues,
    weekMap,
  };
}

export const checkoutSamples = {triage:6, diagnose:14};

export const PROJECT_RIGHTS = {
  admin:   {settings:true, report:true, discount:true, launch:true, customers:true},
  staff:   {settings:true, report:true, discount:true, launch:false,customers:true},
  guest:   {settings:true, report:true, discount:false,launch:false,customers:false},
  outsider:{settings:false,report:false,discount:false,launch:false,customers:false},
};

export function projectSavings(S,id) {
  if (!S.project) return 0;
  const stage = S.mission.num;
  if (stage === 8 && id === 'grill') {
    let saved = 0;
    if (S.project.billing?.history === 'archive') saved += 6;
    if (S.project.billing?.lagMinutes === 0) saved += 4;
    return saved;
  }
  if (stage === 8 && id === 'implement' && S.project.billing?.sync) {
    return S.project.billing.sync === 'poll' ? 4 : -4;
  }
  if (stage === 9 && id === 'grill' && S.project.billing?.sync === 'stream') {
    return 10;
  }
  if (stage !== {triage:2,diagnose:3}[id] || S.project.checkoutSample !== id) return 0;
  return checkoutSamples[id];
}

const stateKeys = {
  'ready-for-agent':'journalReady', 'needs-triage':'journalTriage', 'needs-info':'journalInfo',
  grouped:'journalGrouped', investigating:'journalInvestigating', blocked:'journalBlocked',
  done:'journalDone',closed:'journalClosed',deferred:'journalDeferred',
};
const statusKeys = { 'ready-for-agent':'authReady', proposed:'projectProposed', agreed:'projectAgreed', implemented:'projectImplemented', verified:'projectVerified', disputed:'projectDisputed' };
const authorKeys = { irina:'surveyIrina', platform:'inboxPlatform', team:'projectTeam', lena:'speaker_lena', bot:'speaker_bot', denis:'speaker_denis', matt:'speaker_matt', helper:'projectHelper' };

const SCENE_AUTHOR_DEFAULT_PORTRAITS = {
  lena: 'assets/characters/lena-pitch.webp',
  denis: 'assets/characters/denis-rush.webp',
  matt: 'assets/characters/matt-calm.webp',
  bot: 'assets/characters/bot-smart.webp',
};

const SCENE_AUTHOR_INITIALS = {
  irina: { key: 'dossierInitialsIrina' },
  support: { key: 'dossierInitialsSupport' },
  board: { key: 'dossierInitialsBoard' },
  legal: { key: 'dossierInitialsLegal' },
};

const OPENER_SCENE_IDS_BY_STAGE = {
  2: 'hooks-mail',
  3: 'flaky-intro',
  5: 'pitch-intro',
  6: 'auth-intro',
  8: 'churn-intro',
  9: 'next-friday',
};

const OPENER_SCENE_ID_SET = new Set(Object.values(OPENER_SCENE_IDS_BY_STAGE));

const SCENE_META = {
  'hooks-mail': { titleKey: 'sceneTitleHooksMail', isOpener: true },
  'flaky-intro': { titleKey: 'sceneTitleFlakyIntro', isOpener: true },
  'pitch-intro': { titleKey: 'sceneTitlePitchIntro', isOpener: true },
  'auth-intro': { titleKey: 'sceneTitleAuthIntro', isOpener: true },
  'churn-intro': { titleKey: 'sceneTitleChurnIntro', isOpener: true },
  'next-friday': { titleKey: 'sceneTitleNextFriday', isOpener: true },
  'release-plans': { titleKey: 'sceneTitleReleasePlans', isOpener: false },
  'bot-back': { titleKey: 'sceneTitleBotBack', isOpener: false },
  'six-copies': { titleKey: 'sceneTitleSixCopies', isOpener: false },
  'guest-99': { titleKey: 'sceneTitleGuest99', isOpener: false },
  'third-coupon': { titleKey: 'sceneTitleThirdCoupon', isOpener: false },
  'receipt-mismatch': { titleKey: 'sceneTitleReceiptMismatch', isOpener: false },
  'receipt-saved': { titleKey: 'sceneTitleReceiptSaved', isOpener: false },
  'receipt-fixed': { titleKey: 'sceneTitleReceiptFixed', isOpener: false },
  'receipt-zeros': { titleKey: 'sceneTitleReceiptZeros', isOpener: false },
  'checkout-clicks': { titleKey: 'sceneTitleCheckoutClicks', isOpener: false },
  'checkout-orchestration': { titleKey: 'sceneTitleCheckoutOrch', isOpener: false },
  'denis-fraction': { titleKey: 'sceneTitleDenisFraction', isOpener: false },
};

function resolveSceneLineAvatar(author, emotion, visual) {
  if (visual === 'bot-back') return null;
  if (emotion && SCENE_AUTHOR_DEFAULT_PORTRAITS[author]) {
    return `assets/characters/${author}-${emotion}.webp`;
  }
  return SCENE_AUTHOR_DEFAULT_PORTRAITS[author] || null;
}

function resolveSceneLineInitials(author, speaker, loc) {
  const entry = SCENE_AUTHOR_INITIALS[author];
  if (entry) return entry.key ? t(loc, entry.key) : entry.literal;
  const clean = String(speaker || author || '').replace(/[^\p{L}\p{N}]/gu, '');
  return [...clean].slice(0, 2).join('').toUpperCase() || '•';
}

function stripSpeakerPrefix(speaker, text) {
  if (!speaker || !text) return text;
  const prefix = `${speaker} · `;
  return text.startsWith(prefix) ? text.slice(prefix.length) : text;
}

export function appendMaterial(S, mission, item) {
  const { materials } = S.project;
  const task = mission.scenarioId;
  const prior = materials.filter(x => x.task === task && x.name === item.name);
  const version = prior.length + 1;
  const record = {
    id: `${task}/${item.name}@${version}`, task, stage: mission.num, version,
    author:'bot', location:'history', checks:[], limits:[], ...item,
  };
  materials.push(record);
  return record;
}

export function enterProject(S) {
  const m = S.mission;
  if (!S.project) {
    S.project = { materials:[], scenes:[], seen:[] };
    // A campaign starting after the board meeting needs its decision, but
    // no invented player moves, scores or proof of earlier implementations.
    if (m.num > 5) {
      const approval = appendMaterial(S,m,{name:'PILOT', author:'lena', status:'agreed', detailKey:'pitchApproved'});
      S.project.pilot = {id:approval.id,board:'limited'};
    }
  }
  if (m.num === 6 && S.project.pilot?.board === 'pending') {
    S.project.pilot.board = 'limited';
    appendMaterial(S,m,{name:'PILOT',author:'lena',status:'agreed',source:S.project.pilot.id,detailKey:'pitchApproved'});
  }
  if (m.num === 6 && S.project.pilot?.proposal === 'all') {
    m.trailEffects = [...(m.trailEffects || []), { id: 'pitch-all-scrutiny', msgKey: 'pitchAllStage6' }];
    S.stack.push({
      id: 's6-pitch-all', kind: 'noise', msgKey: 'pitchAllNoise', tokensK: 10,
      noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false,
    });
  }
  if (m.num === 8 && S.project.billing) {
    m.trailEffects = [...(m.trailEffects || [])];
    if (S.project.billing.lagMinutes === 0) {
      m.trailEffects.push({ id: 'bill-lag-instant', msgKey: 'billLagInstantTrail' });
      S.stack.push({
        id: 's8-lag-instant', kind: 'noise', msgKey: 'billLagInstantNoise', tokensK: 10,
        noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false,
      });
    } else if (S.project.billing.lagMinutes === 1440) {
      m.trailEffects.push({ id: 'bill-lag-daily', msgKey: 'billLagDailyTrail' });
      S.stack.push({
        id: 's8-lag-daily', kind: 'noise', msgKey: 'billLagDailyNoise', tokensK: 10,
        noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false,
      });
    }
    if (S.project.billing.sync === 'poll') {
      m.trailEffects.push({ id: 'sync-poll-s8', msgKey: 'syncPollStage8' });
    } else if (S.project.billing.sync === 'stream') {
      m.trailEffects.push({ id: 'sync-stream-s8', msgKey: 'syncStreamStage8' });
    }
  }
  if (m.num === 9 && S.project.billing?.sync) {
    m.trailEffects = [...(m.trailEffects || [])];
    m.trailEffects.push({
      id: S.project.billing.sync === 'stream' ? 'sync-stream-s9' : 'sync-poll-s9',
      msgKey: S.project.billing.sync === 'stream' ? 'syncStreamStage9' : 'syncPollStage9',
    });
  }
  const textKey = {
    'pay-nightshift-pack':'receiptBrief',
    'auth-middleware-debt':'authBrief', 'db-zero-downtime-map':'billGoal',
    'ana-oauth-wall':'surveyBrief', 'lena-pitch-offrepo':'pitchBrief', 'cart-oneclick-ui':'couponBrief',
  }[m.scenarioId];
  if (textKey) m.intro.textKey = textKey;
  const checkout = m.scenarioId === 'pay-checkout-setup';
  const brief = appendMaterial(S, m, {
    name:'brief', author: checkout ? 'lena' : 'team', location:'link', status:'proposed',
    detailKey: checkout ? 'projectBrief' : m.intro?.textKey || m.titleKey,
    tokensK: m.startStack.filter(b => b.kind === 'task').reduce((sum,b) => sum + b.tokensK, 0),
  });
  m.briefId = brief.id;
  for (const source of m.sources || []) {
    appendMaterial(S,m,{ name:source.id, author:'team', location:'link', status:'proposed',
      detailKey:source.labelKey, tokensK:source.tokensK, source:brief.id });
  }
  if (m.scenarioId === 'wh-flaky-bug') {
    Object.assign(brief, {author:'lena',detailKey:'raceBrief'});
    appendMaterial(S,m,{name:'HOOKS-203',location:'tracker',status:'proposed',author:'lena',
      state:'investigating',source:brief.id,detailKey:'raceBrief'});
    archiveScene(S,'flaky-intro',[
      {author:'lena',emotion:'skeptic',key:'sceneS3Lena'},
      {author:'denis',emotion:'panic',right:true,key:'sceneS3Denis'},
      {author:'bot',emotion:'focus',key:'sceneS3Bot'},
    ]);
  }
  if (m.scenarioId === 'lena-pitch-offrepo') {
    archiveScene(S,'pitch-intro',[
      {author:'lena',emotion:'urgent',key:'pitchProposal'},
      {author:'bot',emotion:'strained',right:true,key:'pitchJargon'},
      {author:'matt',emotion:'calm',key:'sceneS5Matt'},
    ]);
  }
  if (m.scenarioId === 'auth-middleware-debt') {
    archiveScene(S,'auth-intro',[
      {author:'lena',emotion:'skeptic',key:'sceneS6Lena'},
      {author:'denis',emotion:'rush',right:true,key:'sceneS6Denis'},
      {author:'matt',emotion:'explain',key:'sceneS6Matt'},
    ]);
  }
  if (m.scenarioId === 'ana-oauth-wall') {
    archiveScene(S,'churn-intro',[
      {author:'lena',emotion:'skeptic',key:'sceneS8Lena'},
      {author:'irina',key:'sceneS8Irina'},
      {author:'denis',emotion:'cocky',right:true,key:'sceneS8Denis'},
      {author:'matt',emotion:'skeptic',key:'sceneS8Matt'},
    ]);
  }
  if (m.scenarioId === 'pay-nightshift-pack') {
    brief.author = 'lena';
    m.publishPr = true;
    archiveScene(S,'next-friday',[
      {author:'lena',emotion:'urgent',key:'receiptBrief'},
      {author:'denis',emotion:'cocky',right:true,key:'receiptDelay'},
      {author:'lena',emotion:'skeptic',key:'receiptNo'},
      {author:'denis',emotion:'rush',right:true,key:'receiptAsking'},
    ]);
  }
  if (m.scenarioId==='pay-friday-boss') {
    archiveScene(S,'release-plans',['lena','denis','matt','bot','irina'].map((author,i)=>({
      author,key:['relLena','relDenis','relMatt','relBot','relIrina'][i],
    })));
  }
  if (m.num === 2) S.shelf.ticketsTotal = 1;
  if (m.scenarioId === 'wh-storm-triage') {
    const archive = S.project.materials.findLast(x=>x.name===m.sources[0].id);
    Object.assign(archive,{state:'needs-triage',detailKey:'inboxExamples'});
    appendMaterial(S,m,{name:'HOOKS-201',location:'tracker',status:'agreed',author:'platform',
      state:'ready-for-agent',source:brief.id,detailKey:'inboxQueue'});
    archiveScene(S,'hooks-mail',[
      {author:'denis',emotion:'rush',key:'inboxBugs'},
      {author:'bot',emotion:'smart',right:true,key:'inboxMail'},
      {author:'matt',emotion:'calm',key:'sceneS2Matt'},
    ]);
  }
  for (const block of S.stack) if (block.kind === 'task') block.materialId = brief.id;
}

// A scene may be archived on skip. Only a witnessed setup permits a callback.
export function archiveScene(S, id, lines, { shown = false, requires, stage = S.mission.num } = {}) {
  const project = S.project;
  if (!project || (requires && !project.seen.includes(requires))) return false;
  if (!project.scenes.some(scene => scene.id === id)) {
    project.scenes.push({id, stage, lines});
  }
  if (!shown || project.seen.includes(id)) return false;
  project.seen.push(id);
  return true;
}

export function recordWitnessedProjectScenes(S, { actId = '', stageChanged = false, lastStageNum = null, activeComic = false } = {}) {
  const project = S && S.project;
  if (!project || !Array.isArray(project.scenes) || !Array.isArray(project.seen)) return;
  const markIfArchived = (sceneId) => {
    if (sceneId && project.scenes.some((x) => x.id === sceneId) && !project.seen.includes(sceneId)) {
      project.seen.push(sceneId);
    }
  };
  if (S.ok && !S.rolledBack && (actId === 'triage' || actId === 'diagnose')) {
    markIfArchived(actId === 'triage' ? OPENER_SCENE_IDS_BY_STAGE[2] : 'hooks-reproduction');
  }
  if (stageChanged && !activeComic && lastStageNum === 1) {
    markIfArchived('checkout-clicks');
    markIfArchived('checkout-orchestration');
  }
}

export function recordProjectMove(S, m, id, target, reviewChoice) {
  const failedIntegration = m.receipt && id==='implement-spec' && S.lastNotice==='reviewFixDeadline';
  if ((!S.ok && !failedIntegration) || S.rolledBack || !m.briefId || S.lastNotice === 'tddSeamsIntercepted') return;
  const checkout = m.scenarioId === 'pay-checkout-setup';
  const latest = name => S.project.materials.findLast(x => x.task === m.scenarioId && x.name === name);
  const add = (name, location, status, detailKey, fields = {}) =>
    appendMaterial(S,m,{ name, location, status, detailKey, source:m.briefId, ...fields });
  if (id === 'subagent') {
    const source = m.sources?.find(x => target === x.id+'@'+x.version);
    if (source) {
      add('analysis','history','proposed',source.findingKey,{
        author:'helper',read:source.labelKey,result:'projectStack',source:latest(source.id)?.id || m.briefId,
        action:id,target,sourceVersion:source.version,
      });
      return;
    }
  }
  if (recordReceipt(m,id,target,{add,latest,stack:S.stack})) return;
  if (recordGraph(m,id,target,{add,latest,failedIntegration,scene:(name,lines)=>archiveScene(S,name,lines,{stage:m.num})})) return;
  if (m.release) return;
  if (recordActOne(m,id,{add, latest, target, review:reviewChoice, stack:S.stack, scene:(name,lines) => archiveScene(S,name,lines,{stage:m.num})})) return;
  const review = {
    'auth-passkey-setup':'reviewPasskey','cart-promo-setup':'reviewPromo',
  }[m.scenarioId] || 'projectCompareCode';
  const internal = {
    triage:m.sources?.[0]?.findingKey, arch:({
      'db-legacy-monolith':'auditDatabase','cart-spaghetti-debt':'auditBasket',
      'pay-legacy-billing-debt-rare':'auditBilling','wh-retry-spaghetti-debt-rare':'auditRetries',
      'ana-metrics-spaghetti-debt-rare':'auditMetrics',
    })[m.scenarioId] || 'projectDependency',
    research:({
      'cart-friday-boss':'auditLoad','wh-friday-boss':'auditDelivery',
      'auth-friday-boss-rare':'auditIdentity','db-friday-boss-rare':'auditQueries',
    })[m.scenarioId] || 'projectResearch', wayfinder:({
      'pay-multicurrency-map':'billCountries','auth-multitenant-map':'billCookies',
      'cart-marketplace-map-rare':'billSeller','wh-federation-map-rare':'billRegions',
    })[m.scenarioId] || 'projectDependency',
    implement:review, 'implement-spec':'projectBuilt',
    review_fix:review,
  }[id];
  if (internal) {
    const read = id === 'triage' ? m.sources[0].labelKey :
      id === 'research' && m.num === 10 ? m.startStack.find(x=>x.kind==='logs')?.msgKey || m.titleKey : m.titleKey;
    const result = id === 'triage' ? 'projectTracker' : m.offRepo ? 'projectStack' : 'shelfTitle';
    add('analysis','history','proposed',internal, {author:'helper', read, result, action:id,
      source: id === 'triage' ? m.sources[0].id + '@' + m.sources[0].version : latest('SPEC.md')?.id || m.briefId});
  }
  if (id === 'setup') add('docs/agents/', 'repo', 'implemented', 'projectSetup');
  if (id === 'grill' && !m.definition && !m.auth && m.grillSource === 'shelf' && m.scenarioId !== 'cart-oneclick-ui') {
    const author = checkout ? 'lena' : 'team';
    add('GLOSSARY.md','repo','agreed', checkout ? 'projectTerms' : m.titleKey, {author});
    const decision = add(checkout ? 'ADR-001' : 'ADR','repo','agreed', checkout ? 'projectCheckout' : m.titleKey, {author});
    if (checkout) archiveScene(S,'checkout-decision',[
      {author:'bot',key:'payQ_'+(target || 'activation')},
      ...(target && target !== 'activation' ? [{author:'matt',key:'payRefocus'}, {author:'bot',key:'payQ_activation'}] : []),
      {author,key:'payAnswer'}, {author:'bot', key:decision.detailKey}
    ]);
  }
  if (id === 'to-spec' && m.specDone && !m.cart?.spec) {
    add('SPEC.md','repo','agreed', checkout ? 'projectSpec' : m.titleKey, {
      source: latest(checkout ? 'ADR-001' : 'ADR')?.id || m.briefId,
      limits: m.noisySpec ? ['noisySpecPill'] : [],
    });
  }
  if (id === 'to-tickets' && m.ticketsDone) {
    add('TICKETS','tracker','proposed', m.titleKey, {source:latest('SPEC.md')?.id || m.briefId});
  }
  if (['implement','implement-spec','review_fix','diagnose'].includes(id) && !m.pendingReviewChoice) {
    const built = add('branch','history','implemented', m.titleKey, {source:latest('TICKETS')?.id || m.briefId});
    let verified = null;
    if ((S.lastCascade?.includes('code-review') && S.lastCascade.includes('tdd')) || id === 'review_fix') {
      verified = add('review','history','verified',m.titleKey,{source:built.id, checks:['/tdd','/code-review']});
    }
    // Rotated Stage 8 scenarios record their own verified proof (without synthetic 4% churn)
    // so Friday's demo scenes unlock using actual rotated scenario evidence.
    if (m.num === 8 && m.scenarioId !== 'ana-oauth-wall' && !S.project.churn) {
      const report = verified || add('review','history','verified',m.titleKey,{source:built.id, checks:['/tdd','/code-review']});
      const isolation = S.project.billing?.isolation || S.project.access?.id || report.id;
      if (!S.project.access && !S.project.reportAccess) S.project.reportAccess = { rights: PROJECT_RIGHTS };
      S.project.churn = {
        id: report.id,
        task: m.scenarioId,
        titleKey: `sc_${m.scenarioId}_title`,
        detailKey: `sc_${m.scenarioId}_mission`,
        environment: 'demo',
        scope: 'own-project',
        isolation,
        rotated: true,
      };
    }
    // Rotated Stage 6 scenarios (variedEnv) record access policy proof when finished.
    if (m.num === 6 && m.scenarioId !== 'auth-middleware-debt' && !S.project.access) {
      const accessRec = verified || add('review','history','verified',m.titleKey,{source:built.id, checks:['/tdd','/code-review']});
      S.project.access = {
        id: accessRec.id,
        policy: m.archRefactored ? 'AccessGuard' : 'local',
        sites: ['payments','history','coupons','experiments','analytics','reports'],
        rights: PROJECT_RIGHTS,
        adr: null,
        rotated: true,
      };
    }
  }
}

export function projectView(S, loc) {
  const authorName = id => t(loc,authorKeys[id] || 'projectTeam');
  const materials = S.project.materials.map(item => ({
    ...item, authorName:authorName(item.author), title:t(loc, `sc_${item.task}_title`),
    label: item.name === 'analysis' ? t(loc,'projectIncluded') : item.name.endsWith('/source') ? t(loc,'projectEvidence') : ({ diagnosis:t(loc,'raceTrace'), brief:t(loc,'projectBriefLabel'), branch:t(loc,'projectBranch'), review:t(loc,'projectReview') })[item.name] || item.name,
    ...(stateKeys[item.state] && {stateLabel:t(loc,stateKeys[item.state])}),
    statusLabel:t(loc,statusKeys[item.status]), detail:item.read ? t(loc,'projectReceipt',{
      who:authorName(item.author),read:t(loc,item.read),result:t(loc,item.detailKey),where:t(loc,item.result)
    }) : t(loc,item.detailKey,item.params),
    ...(item.name === 'DEMO' && {checks:item.checks.map(scene=>t(loc,'relScene_'+scene))}),
    ...(item.name === 'PILOT' && item.status === 'proposed' && {
      checks:item.checks.map(key => t(loc,'pitchCheck_'+key)),
    }),
    ...(item.name === 'SPEC.md' && item.invalidPolicy === 'keep' && {
      detail:[...new Set([item.rule,item.detailKey,'couponInvalidRule'])].map(key => t(loc,key)).join(' · '),
    }),
    ...(item.name === 'handoff.md' && item.parts && item.task === 'cart-oneclick-ui' && {
      detail:[t(loc,item.detailKey),...item.parts.map(part => t(loc,'kit_'+part))].join(' · '),
    }),
    ...(item.name === 'SPEC.md' && item.answers && item.task === 'db-zero-downtime-map' && {
      detail:[item.detailKey,...item.answers].map(key => t(loc,key)).join(' · '),
    }),
    limits:item.limits.map(key => t(loc,key)),
  }));
  const scenes = S.project.scenes.map(scene => {
    const meta = SCENE_META[scene.id] || null;
    const isOpener = Boolean(meta ? meta.isOpener : OPENER_SCENE_ID_SET.has(scene.id));
    const stageSpec = DOSSIER_STAGES[Math.max(0, Math.min(9, (Number(scene.stage) || 1) - 1))];
    const title = meta && meta.titleKey
      ? t(loc, meta.titleKey)
      : (stageSpec ? t(loc, stageSpec.titleKey) : scene.id);
    const kicker = t(loc, isOpener ? 'sceneKickerOpener' : 'sceneKickerStage', { n: scene.stage });
    const cta = t(loc, isOpener ? 'sceneCtaBoard' : 'sceneCtaBack');
    const lines = scene.lines.map((line, idx) => {
      const speaker = authorName(line.author);
      const rawText = t(loc, line.key, line.params);
      const text = stripSpeakerPrefix(speaker, rawText);
      const visual = line.visual || (scene.id === 'bot-back' && line.author === 'bot' ? 'bot-back' : null);
      const avatar = resolveSceneLineAvatar(line.author, line.emotion, visual);
      const initials = avatar || visual ? null : resolveSceneLineInitials(line.author, speaker, loc);
      const right = typeof line.right === 'boolean' ? line.right : (idx % 2 === 1);
      return {
        author: line.author,
        speaker,
        text,
        avatar,
        initials,
        ...(visual && { visual }),
        right,
      };
    });
    return { ...scene, isOpener, kicker, title, cta, lines };
  });
  const curStageNum = Number(S.mission?.num) || 1;
  const openerId = OPENER_SCENE_IDS_BY_STAGE[curStageNum] || null;
  const openerScene = openerId ? (scenes.find(sc => sc.id === openerId && sc.stage === curStageNum) || null) : null;
  const dossier = buildProjectDossier(S, scenes, loc);
  return {materials, scenes, openerScene, ...(dossier && {dossier}), ...(S.mission.release && {readiness:readiness(S,materials,loc)}),...(S.project.churn && {churn:S.project.churn}),...(S.project.access && {access:S.project.access})};
}

// Evidence from earlier versions stays inspectable. A new release check
// must cite the version it ran against, including on a rotated repeat campaign.
function readiness(S,materials,loc) {
  return Array.from({ length: 9 }, (_, i) => {
    const stage = i + 1;
    const records = materials.filter(x => x.name === 'PILOT' ? stage === 5 : x.stage === stage && x.location !== 'link');
    const policy = stage === 6 && S.project.access?.policy;
    const candidate = S.mission.release?.candidate;
    const stageScenarioId = resolveStageScenarioId(S, stage);
    const curatedId = DOSSIER_STAGES[stage - 1]?.scenarioId;
    const title = stageScenarioId && curatedId && stageScenarioId !== curatedId
      ? t(loc, `sc_${stageScenarioId}_title`)
      : t(loc, 'rel_' + stage);
    return {
      stage,
      title,
      records,
      ...(records.length && candidate?.verifiedStages.includes(stage) && { checkedOn: candidate.version }),
      ...(policy && { policy, limit: t(loc, policy === 'local' ? 'relLocal' : 'relShared') }),
    };
  });
}

export function hasPreciseGlossaryWin(S) {
  return Boolean(S.runLog?.some((e) => e.action === 'glossary_precise' && e.ok) && S.runLog.some((e) => e.consequence?.key === 'notice_glossary_proof_clean_v2'));
}
