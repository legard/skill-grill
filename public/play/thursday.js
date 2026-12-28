// Thursday's incoming work belongs to the project. Only the unfinished
// discussion of project-specific roles lives exclusively in Bot's session.
import { appendMaterial, archiveScene, PROJECT_RIGHTS } from './project.js';

export function enterThursday(S) {
  const m = S.mission;
  if (m.scenarioId === 'ana-oauth-wall') {
    m.intro.barkKey = 'churnNeed';
    const task = appendMaterial(S,m,{
      name:'ANALYTICS-108',author:'lena',status:'proposed',location:'tracker',
      detailKey:'churnNeed',source:m.briefId,
    });
    m.analyticsTask = task.id;
  }
  if (m.scenarioId === 'db-zero-downtime-map') {
    m.billing = {answers:{}};
    m.intro.textKey = 'billGoal';
    m.intro.barkKey = 'billBrief';
    m.wayfinderConfig.destination = 'spec';
    m.ticketsTotal = m.ticketsRemaining = 0;
    m.ticketsDone = m.specDone = false;
    m.publishPr = false;
  }
  if (m.scenarioId === 'auth-middleware-debt') {
    const task = appendMaterial(S,m,{
      name:'AUTH-42', author:'denis', status:'ready-for-agent', location:'tracker',
      source:m.briefId,detailKey:'authCriteria', tokensK:4,
    });
    m.auth = {task:task.id};
    m.intro.speaker = 'lena';
    m.intro.emotion = 'happy';
    m.intro.barkKey = 'authBrief';
    m.titleKey = 'authTitle';
    m.focusPhases.planning = ['grill','implement','clear','compact'];
    for (const b of S.stack) if (b.materialId === m.briefId) b.materialId = task.id;
  }
}

export function authSession(S,id) {
  const m = S.mission;
  if (!m.auth || !m.archSurveyed || m.archPlanned) return;
  if (S.stack.some(x => ['authCaveat','authSummary'].includes(x.msgKey))) {
    return {clear:'authLost',compact:'authSummary'}[id];
  }
}

export function authInputs(S,id) {
  if (!['grill','research','arch','implement'].includes(id)) return [];
  const {task,research,report,adr} = S.mission.auth;
  const wanted = [task,research,id === 'grill' && report,adr].filter(Boolean);
  const inputs = wanted.filter(ref => !S.stack.some(x => x.materialId === ref)).map(ref => {
    const record = S.project.materials.find(x => x.id === ref);
    return {materialId:ref,msgKey:record.detailKey,tokensK:record.tokensK};
  });
  if (id === 'grill' && !authSession(S,'clear')) inputs.push({msgKey:'authAskAgain',tokensK:3});
  return inputs;
}

export const sites = ['payments','history','coupons','experiments','analytics','reports'];

export function recordAudit(S,m,id) {
  if (!S.ok || S.rolledBack || !m.auth || !['research','arch'].includes(id)) return false;
  const audit = id === 'arch';
  const entry = appendMaterial(S,m,{
    name:audit ? 'arch-report.html' : 'research.md', action:id,author:'helper',location:'repo',
    source:m.auth.task, read:audit ? 'authCode' : 'authProvider',result:'shelfTitle',
    tokensK:audit ? 6 : 4,status:audit ? 'proposed' : 'verified',
    detailKey:audit ? 'authAlternatives' : 'authFacts',
    ...(audit ? {sites} : {providerVersion:2,sections:['roles','membership']}),
  });
  Object.assign(S.stack.at(-1),{materialId:entry.id,msgKey:audit ? 'authCaveat' : 'authFacts'});
  m.auth[audit ? 'report' : 'research'] = entry.id;
  m.intro.textKey = audit ? 'authReport' : 'authVerified';
  S.lastConsequence = {key:entry.detailKey};
  if (audit && archiveScene(S,'six-copies',[
    {author:'denis',emotion:'cocky',key:'authOne'},{author:'bot',emotion:'smart',right:true,key:'authSix'},
  ],{shown:true})) {
    S.lastConsequence = {key:'authAuditJoke'};
    S.lastBark = {speaker:'bot',emotion:'smart',msgKey:'authSix'};
  }
  return true;
}

export function agreePolicy(S, target = 'AccessGuard') {
  const m = S.mission;
  const exception = target === 'allow_b';
  m.grillSource = 'shelf';
  m.auth.exception = exception;
  const terms = appendMaterial(S,m,{
    name:'GLOSSARY.md',author:'lena',status:'agreed',location:'repo',
    source:m.auth.research,detailKey:'authTerms',
  });
  const adr = appendMaterial(S,m,{
    name:'ADR-'+String(S.shelf.adrCount).padStart(3,'0'),author:exception ? 'denis' : 'lena',
    status:exception ? 'proposed' : 'agreed',location:'repo',
    source:m.auth.report,terms:terms.id,
    detailKey:exception ? 'authADRException' : 'authADR',
    policy:exception ? 'local' : 'AccessGuard',
    limits:exception ? ['authExceptionRisk'] : [],
    tokensK:4,
  });
  m.auth.adr = adr.id;
  m.intro.textKey = adr.detailKey;
  S.stack.at(-1).materialId = adr.id;
}

// This same capability matrix drives both console paths. Always resolve the
// role for the selected project before looking up the requested capability.
export const rights = PROJECT_RIGHTS;

export function verifyGuest(S) {
  const m = S.mission;
  const policy = m.archRefactored && !m.auth?.exception ? 'AccessGuard' : 'local';
  const access = appendMaterial(S,m,{
    name:'AUTH-42 · v2',status:'verified',source:m.auth.adr || m.auth.research,
    detailKey:policy === 'AccessGuard' ? 'authResultShared' : 'authResultLocal',
    checks:['/tdd','/code-review','A / B / C'],policy,sites,adr:m.auth.adr || null,
  });
  S.project.access = {id:access.id,policy,sites,rights,adr:access.adr};
}

export function guestAttempt(S) {
  if (!S.mission.auth && S.lastStageDebrief?.stageNum !== 6) return false;
  return archiveScene(S,'guest-99',[
    {author:'denis',emotion:'cocky',key:'auth99'},{author:'lena',emotion:'skeptic',right:true,key:'authWhy'},{author:'denis',emotion:'rush',key:'authInterest'},
  ],{shown:true,stage:6});
}

// The decision graph is separate from implementation tickets. Fog has a
// topic but no action, answer, or identifiers for undiscovered questions.
function questions(b) {
  const rows = [];
  const add = (id,requires,topic='billQ_'+id) => {
    const answer = b.answers[id];
    const state = answer ? 'answered' : requires.every(dep => b.answers[dep]) ? 'open' : 'blocked';
    rows.push({id,requires,topic,state,...answer,...(state === 'open' && {action:'wayfinder_pick_'+id})});
  };
  add('audit',[]);
  add('lag',['audit']);
  add('scope',['audit']);
  add('sync',['lag']);
  add('isolation',['audit']);
  rows.push({id:'cutover',state:'deferred',topic:'billDeferred',requires:['audit']});
  if (!b.history) rows.push({state:'fog',topic:'billFog',requires:['scope']});
  else if (b.history === 'recent') {
    add('boundary',['scope']);
    rows.push({id:'archive',state:'deferred',topic:'billOld',requires:['scope']});
  } else {
    add('batch',['scope']);
    add('reconcile',['batch']);
  }
  return rows;
}

export function billingView(m,t) {
  const b = m.billing;
  return {destination:'spec',id:b.map,nodes:b.map ? questions(b).map(x => ({
    ...x,title:t(x.topic),...(x.answerKey && {answer:t(x.answerKey)}),
  })) : []};
}

export function stableSlots(previous=[],choices) {
  previous ||= [];
  const slots = choices.map((_,i) => choices.includes(previous[i]) ? previous[i] : null);
  const remaining = choices.filter(id => !slots.includes(id));
  return slots.map(id => id || remaining.shift());
}

export function billingHand(m,previous) {
  const b = m.billing;
  const actions = !b.map ? ['wayfinder', 'to-spec'] : m.wayfound ? ['to-spec'] :
    questions(b).filter(x => x.action).map(x => x.action);
  const pool = [...actions, 'clear'];
  if (pool.length < 4) pool.push('compact');
  const cap = Math.max(4, Math.min(5, pool.length));
  const focusIds = stableSlots(previous, pool.slice(0, cap));
  const moreBoundaries = ['clear', 'compact'].filter(id => !focusIds.includes(id));
  return {phaseKey:'billing',basePhaseKey:'planning',cap,focusIds,
    moreSkills:[],moreBoundaries,directWayfinderBranches:Boolean(b.map && !m.wayfound)};
}

export function billingInputs(S,id) {
  if (['clear','compact','wait'].includes(id)) return [];
  const {billing,briefId} = S.mission;
  const materialId = billing.map || briefId;
  if (S.stack.some(x => x.materialId === materialId)) return [];
  const record = S.project.materials.find(x => x.id === materialId);
  return [{materialId,msgKey:billing.map ? 'billRead' : 'projectBriefLabel',tokensK:record.tokensK}];
}

export function chartBilling(S) {
  const m = S.mission, b = m.billing;
  const audit = appendMaterial(S,m,{
    name:'BILLING-70/audit',author:'helper',status:'verified',location:'tracker',
    read:'billSource',source:m.briefId,detailKey:'billAudit',result:'projectTracker',action:'wayfinder',
  });
  b.answers.audit = {answerKey:'billAudit',source:audit.id};
  if (S.project.access?.policy === 'AccessGuard') {
    b.answers.isolation = {answerKey:'billShared',source:S.project.access.id};
  }
  const map = appendMaterial(S,m,{
    name:'wayfinder:map',location:'tracker',status:'proposed',detailKey:'billGoal',source:audit.id,tokensK:4,
  });
  b.map = map.id;
  refreshMap(S);
}

function refreshMap(S) {
  const m = S.mission, b = m.billing;
  const nodes = questions(b);
  const tickets = nodes.filter(x => x.id && x.state !== 'deferred').map(x => ({
    id:x.id,titleKey:x.topic,type:x.id === 'audit' ? 'research' : 'grilling',
    resolved:x.state === 'answered',outcomeKey:x.answerKey,status:x.state,
  }));
  const decisionsSoFar = tickets.filter(x => x.resolved);
  const next = nodes.filter(x => x.action);
  S.shelf.wayfinderMap = {
    destination:'spec',tickets,decisionsSoFar,total:tickets.length,resolved:decisionsSoFar.length,
    fogOfWar:nodes.filter(x => x.state === 'fog').map(x => ({titleKey:x.topic,status:'fog'})),
    outOfScope:nodes.filter(x => x.state === 'deferred').map(x => ({titleKey:x.topic})),
    hoursSavedTotal:0,
  };
  m.wayfound = next.length === 0;
  m.grilled = m.wayfound;
  m.intro.textKey = m.wayfound ? 'billReady' : 'billExplore';
  m.planningInWindow = true;
}

export const billingOptions = {
    wayfinder:['audit'], 'to-spec':['spec'], wayfinder_pick_lag:['quarter','instant','daily'],
    wayfinder_pick_scope:['recent','archive'], wayfinder_pick_sync:['poll','stream'],
    wayfinder_pick_boundary:['date'],wayfinder_pick_batch:['throttle'],
    wayfinder_pick_reconcile:['compare'],wayfinder_pick_isolation:['tenant'],
};

export function billingChoices(id) {
  return billingOptions[id]?.map(target => ({target})) || null;
}

export function answerBilling(S,id,target) {
  const m = S.mission, b = m.billing;
  const name = id.slice('wayfinder_pick_'.length);
  const question = questions(b).find(x => x.action === id);
  if (name === 'lag') b.lagMinutes = target === 'instant' ? 0 : target === 'daily' ? 1440 : 15;
  if (name === 'scope') b.history = target;
  if (name === 'sync') b.sync = target;
  const answerKey = 'billA_'+target;
  const dependencies = question.requires.map(dep => b.answers[dep].source);
  if (name === 'isolation' && S.project.access) dependencies.push(S.project.access.id);
  const record = appendMaterial(S,m,{
    name:'BILLING-70/Q-'+name,source:dependencies.at(-1),dependencies,
    author:name === 'lag' ? 'lena' : 'team',location:'tracker',
    status:name === 'isolation' ? 'verified' : 'agreed',detailKey:answerKey,
  });
  b.answers[name] = {answerKey,source:record.id};
  if (target === 'recent') {
    archiveScene(S,'long-list',[
      {author:'denis',key:'billFive'},{author:'bot',key:'billRoll'},{author:'denis',key:'billBack'},
    ],{shown:true});
  }
  refreshMap(S);
  return answerKey;
}

export function writeBillingPlan(S) {
  const m = S.mission, b = m.billing;
  const decisions = Object.values(b.answers);
  const lagMinutes = Number.isFinite(b.lagMinutes) ? b.lagMinutes : 15;
  const plan = appendMaterial(S,m,{
    name:'SPEC.md',status:'agreed',source:b.map,location:'repo',detailKey:'billResult',
    history:b.history,lagMinutes,sync:b.sync,isolation:b.answers.isolation.source,
    answers:decisions.map(x => x.answerKey),references:decisions.map(x => x.source),
    limits:['billDeferred'],
  });
  S.project.billing = {id:plan.id,status:plan.status,history:plan.history,sync:plan.sync,
    lagMinutes:plan.lagMinutes,isolation:plan.isolation,accessId:S.project.access?.id || null};
  S.shelf.spec = m.specDone = true;
}

export function analyticsHand(m,previous) {
  const actions = [];
  if (!m.questionnaire) actions.push('questionnaire');
  if (!m.wizardDone) actions.push('wizard');
  if (m.questionnaire?.status === 'waiting') actions.push('await-reply');
  if (m.questionnaireDone && !m.definition) actions.push('grill','grill-me');
  if (m.wizardDone && m.definition) actions.push(m.handoffExternalDone ? 'implement' : 'handoff');
  actions.push('clear');
  if (actions.length < 4) actions.push('compact');
  const cap = Math.max(4, Math.min(5, actions.length));
  const focusIds = stableSlots(previous, actions.slice(0, cap));
  const moreBoundaries = ['clear', 'compact'].filter(id => !focusIds.includes(id));
  return {phaseKey:'report',basePhaseKey:'planning',cap,focusIds,moreSkills:[],
    moreBoundaries,directWayfinderBranches:false};
}

export function reportInputs(S,id) {
  const m = S.mission;
  const ref = id === 'implement' ? m.packet : ['grill','grill-me'].includes(id) ? m.questionnaire?.answer : null;
  if (!ref || S.stack.some(b => b.materialId === ref)) return [];
  const source = S.project.materials.find(x => x.id === ref);
  return [{materialId:ref,tokensK:source.tokensK,msgKey:source.detailKey}];
}

function calculate({base,cancelled,restored,newCustomers = 0}, formula = 'cohort') {
  const lost = formula === 'gross' ? cancelled : (cancelled - restored);
  const denom = formula === 'new' ? (base + newCustomers) : base;
  return {base:denom,lost,percent:Math.round((10000*lost)/denom)/100,formula};
}

export function defineChurn(S, target = 'cohort') {
  const m = S.mission;
  const formula = ['cohort','gross','new'].includes(target) ? target : 'cohort';
  const answer = S.project.materials.find(x => x.id === m.questionnaire.answer);
  const detailKey = formula === 'gross' ? 'churnGrossFormula' : formula === 'new' ? 'churnNewFormula' : 'churnFormula';
  const definition = appendMaterial(S,m,{
    name:'GLOSSARY.md',author:formula === 'cohort' ? 'irina' : 'denis',location:'repo',
    source:answer.id,status:formula === 'cohort' ? 'agreed' : 'proposed',
    detailKey,period:'calendar-month',
    exclude:formula === 'cohort' ? ['trials','new','restored'] : formula === 'gross' ? ['trials','new'] : ['trials'],
    example:answer.example,calculation:calculate(answer.example,formula),formula,
    limits:formula === 'gross' ? ['churnGrossRisk'] : formula === 'new' ? ['churnNewRisk'] : [],
  });
  m.grilled = true;
  m.grillSource = 'shelf';
  m.definition = definition.id;
  m.churnFormula = formula;
  m.churnReviewRisk = formula === 'gross' ? 100 : formula === 'new' ? 45 : 0;
  m.intro.textKey = 'churnNeed';
  S.shelf.glossary = true;
}

export const reportParts = ['task','answer','formula','example','connection'];

export function transferReport(S) {
  const m = S.mission;
  const definition = S.project.materials.find(x => x.id === m.definition);
  const formula = m.churnFormula || definition.formula || 'cohort';
  const packet = appendMaterial(S,m,{
    name:'handoff.md',status:'agreed',source:m.definition,recipient:'denis',parts:reportParts,
    references:[m.analyticsTask,m.questionnaire.answer,m.definition,S.project.analyticsAccess.id],
    example:definition.example,detailKey:'churnPacket',tokensK:32,formula,
  });
  m.packet = packet.id;
  m.handoffExternalDone = true;
  m.windowCompacted = false;
  m.intro.textKey = 'churnBuiltNext';
  S.lastHandoffDir = 'external';
  S.stack = [{id:packet.id,materialId:packet.id,kind:'handoff',tokensK:packet.tokensK,
    noise:false,ephemeral:true,jargon:false,compacted:false,clarified:false,msgKey:'churnPacket'}];
  packet.calculation = calculate(packet.example,formula);
  archiveScene(S,'denis-fraction',[
    {author:'denis',key:'churnGot'},{author:'irina',key:'churnShow'},{author:'denis',key:'churnFlip'},
  ],{shown:true});
}

export function verifyReport(S, { fixedReview = false } = {}) {
  const m = S.mission;
  const packet = S.project.materials.find(x => x.id === m.packet);
  const {access,billing,analyticsAccess} = S.project;
  const reused = access && billing?.accessId === access.id;
  const isolation = reused ? billing.isolation : appendMaterial(S,m,{
    name:'ANALYTICS-108 · A/B',status:'verified',source:access?.id || analyticsAccess.id,detailKey:'churnCheck',
  }).id;
  const finalCalc = fixedReview && packet.calculation?.formula !== 'cohort'
    ? calculate(packet.example, 'cohort')
    : packet.calculation;
  const disputed = finalCalc.formula !== 'cohort';
  const record = appendMaterial(S,m,{
    name:`ANALYTICS-108 · ${finalCalc.percent}%`,
    status:disputed ? 'disputed' : 'verified',
    source:packet.id,
    detailKey:disputed ? 'churnResultDisputed' : 'churnResult',
    ...(disputed && { params: { lost: finalCalc.lost, base: finalCalc.base, percent: finalCalc.percent } }),
    checks:['/tdd','/code-review','A / B'],
    limits:disputed ? ['churnDisputedLimit'] : [],
    isolation,
    connection:analyticsAccess.id,
    calculation:finalCalc,
    disputed,
  });
  if (!access) S.project.reportAccess = {rights};
  S.project.churn = {id:record.id,...record.calculation,environment:analyticsAccess.environment,
    scope:'own-project',isolation,definition:m.definition,packet:packet.id,disputed};
}
