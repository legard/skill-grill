// Workshop choices are replayable action targets. Inspecting or cancelling
// a draft in the browser never advances the kernel clock or the RNG.
import { billingChoices } from './thursday.js';
import { appendMaterial, archiveScene } from './project.js';

export function isCart(S) {
  return S?.campaignVersion === 3 && S.mode === 'campaign' && S.mission?.scenarioId === 'cart-oneclick-ui';
}

export function workshopTargets(S, id) {
  if (S.mission?.billing) return billingChoices(id);
  if (S.mission?.auth && id === 'grill' && S.mission.archSurveyed && !S.mission.archPlanned) {
    return [{target:'AccessGuard'},{target:'allow_b'}];
  }
  if (S.mission?.auth && id === 'research' && !S.mission.researched) return [{target:'membership'}];
  if (isAnalytics(S)) {
    if (id === 'grill' && S.mission.questionnaireDone) return [{target:'cohort'},{target:'gross'},{target:'new'}];
    if (id === 'handoff' && S.mission.wizardDone && S.mission.definition) return [{target:'denis'}];
    if (id === 'questionnaire' && !S.mission.questionnaire) return [{target:'irina'},{target:'irina-brief'},{target:'denis'}];
    if (id === 'wizard' && !S.mission.wizardDone) return [{target:'demo'}];
  }
  if (isPitch(S)) {
    if (id === 'grill') return [{target:'docs'}];
    if (id === 'grill-me' && !S.mission.pitch) {
      return [
        {target:'pilot',proposal:'pilot',buyers:125},
        {target:'all',proposal:'all',buyers:125},
      ];
    }
    if (id === 'deliver-plan' && S.mission.pitch) return [{target:'lena'}];
  }
  if (id === 'handoff') return cartPackages(S);
  if (isCart(S) && id === 'grill' && !S.mission.grilled) return [{target:'invalid'}];
  if (isCart(S) && id === 'to-spec' && S.mission.cart?.rule && S.mission.prototypeReturned && !S.mission.specDone) {
    const options = [{target:'rule'}, {target:'stack'}];
    if (S.mission.cart.examples.replace) options.unshift({target:'evidence'});
    return options;
  }
  if (isCart(S) && id === 'prototype' && !S.mission.prototyped) {
    // The original unqualified targets replay the complete experiment.
    return ['', ':basic', ':invalid', ':remove'].flatMap(suffix =>
      ['replace','compare'].map(action=>({target:action+suffix})));
  }
  return null;
}

export function couponDetail(examples) {
  if (examples.invalid && examples.remove) return examples.stack?'couponCompared':'couponObserved';
  if (examples.invalid) return examples.stack?'couponInvalidCompared':'couponInvalidOnly';
  if (examples.remove) return examples.stack?'couponRemoveCompared':'couponRemoveOnly';
  return examples.stack?'couponBasicCompared':'couponBasicOnly';
}

export function couponTrial(compare,extra) {
  const base = 1000;
  return {welcome:base-100, ...(compare && {stack:base-100-200}), replace:base-200,
    ...((!extra || extra==='invalid') && {invalid:base-200}),
    ...((!extra || extra==='remove') && {remove:base})};
}

export function recordCouponTrial(S, target) {
  const m = S.mission;
  const [mode,extra] = target.split(':');
  const compare = mode === 'compare';
  const examples=couponTrial(compare,extra);
  m.prototypeReturned = !m.handoffReady;
  const trial = appendMaterial(S, m, {
    name:'proto/cart-coupons', location:'link', status:'verified', source:m.briefId,
    detailKey:couponDetail(examples), examples,
    limits:['couponSandbox'],
  });
  const decision = appendMaterial(S,m,{
    name:'CART', author:'lena', status:'agreed', detailKey:'couponDecision', source:trial.id,
  });
  m.cart = {...m.cart,trial:trial.id, decision:decision.id, examples:trial.examples};
  if (compare) archiveScene(S,'third-coupon',[
    {author:'denis',emotion:'cocky',key:'couponDenis'}, {author:'lena',emotion:'skeptic',right:true,key:'couponLena'},
  ],{shown:true});
}

export const packageSizes = {
  goal:4, model:12, order:8, criteria:8, logs:24,
  decision:8, examples:12, link:2, code:42, history:47,
};

export function cartPackages(S) {
  if (!isCart(S)) return null;
  const m = S.mission;
  const packet = (target, ...parts) => ({
    target, parts, nextK:parts.reduce((k,id) => k + packageSizes[id],0),
  });
  if (!m.handoffReady && !m.prototyped) {
    const kit = ['goal','model','order','criteria'];
    return [packet('experiment',...kit), packet('experiment+logs',...kit,'logs')];
  }
  if (m.prototyped && !m.prototypeReturned) {
    return [
      packet('decision+examples+link','decision','examples','link'),
      packet('decision+link','decision','link'),
      packet('decision+examples','decision','examples'),
      packet('decision','decision'),packet('code','code'),packet('history','history'),
    ];
  }
  return null;
}

export function cartPacket(S, target) {
  const packets = cartPackages(S);
  return target ? packets?.find(packet => packet.target === target) : packets?.[0];
}

export function transferCart(S, packet) {
  const m = S.mission;
  const back = m.prototyped;
  const {parts,nextK} = packet;
  const item = appendMaterial(S,m,{
    name:'handoff.md',status:'agreed',source:back ? m.cart.decision : m.briefId,
    tokensK:nextK,parts,detailKey:back ? 'kitBack' : 'kitOut',
  });
  S.lastHandoffDir = back ? 'back' : 'out';
  m.handoffReady = !back;
  m.prototypeReturned = back;
  if (back) {
    m.planningInWindow = true;
    if (!parts.includes('examples') && !parts.includes('history')) m.cart.examples = {};
    m.cart.received = parts;
  }
  S.stack = parts.map(part => ({
    id:item.id+'/'+part,kind:'handoff',msgKey:'kit_'+part,materialId:item.id,
    tokensK:packageSizes[part],noise:['logs','code','history'].includes(part),
    jargon:false,ephemeral:true,compacted:false,clarified:false,
  }));
  return item;
}

export function couponRule(S, precise) {
  const m = S.mission;
  const detailKey = precise ? 'couponPrecise' : 'couponVague';
  const source = m.cart?.decision || m.briefId;
  const entry = appendMaterial(S,m,{
    name:'GLOSSARY.md',author:'lena',location:'repo',status:'agreed',source,detailKey,
  });
  appendMaterial(S,m,{
    name:'ADR',author:'lena',location:'repo',status:'agreed',source:entry.id,detailKey:'couponInvalidRule',
  });
  m.cart ??= {examples:{}};
  m.cart.rule = detailKey;
  m.cart.invalidPolicy = 'keep';
}

export function writeCouponSpec(S, target) {
  const m = S.mission;
  const cart = m.cart;
  if (target === 'stack') {
    // Denis's rejected proposal conflicts with the owner's decision. Hold the
    // draft and finish this same assignment after a free clarification.
    appendMaterial(S,m,{
      name:'SPEC.md',status:'proposed',source:cart.decision,detailKey:'couponConflict',
    });
    m.pendingGlossaryChoice = {
      id:'coupon-clarification',speaker:'bot',emotion:'focus',
      titleKey:'couponClarify',promptKey:'couponConflict',
      options:[
        {id:'glossary_precise',lineKey:'couponKeepRule'},
        {id:'glossary_vague',lineKey:'couponKeepExamples'},
      ],
    };
    return 'couponConflict';
  }
  const hasExamples = target === 'evidence' && cart.examples.replace === 800;
  const examples = hasExamples ? {...cart.examples} : {};
  delete examples.stack; // The rejected stacking variant is not an acceptance criterion.
  const ambiguous = cart.rule !== 'couponPrecise' && !hasExamples;
  const detailKey = ambiguous ? 'couponAmbiguous' : hasExamples ? couponDetail(examples) : 'couponPrecise';
  const spec = appendMaterial(S,m,{
    name:'SPEC.md',location:'repo',status:'agreed',source:cart.decision,
    detailKey,examples,rule:cart.rule,invalidPolicy:cart.invalidPolicy,
    limits:[...(ambiguous ? ['couponAmbiguous'] : []),...(m.noisySpec ? ['noisySpecPill'] : [])],
  });
  cart.spec = spec.id;
  cart.ambiguous = ambiguous;
  m.specDone = true;
  S.shelf.spec = true;
  return detailKey;
}

export function ambiguousCoupon(S) {
  return isCart(S) && S.mission.cart?.spec
    ? S.mission.cart.ambiguous
    : S.shelf.glossaryWording === 'vague';
}

export function isPitch(S) {
  return S?.campaignVersion === 3 && S.mode === 'campaign' && S.mission?.scenarioId === 'lena-pitch-offrepo';
}

export function pitchDraft({proposal,buyers = 125}) {
  return {proposal,buyers,revenue:buyers*800,price:800,controlBuyers:100,controlPrice:1000};
}

export function sharePitch(S) {
  const m = S.mission;
  const {proposal,buyers,revenue} = m.pitch;
  const plan = appendMaterial(S,m,{
    name:'PILOT',author:'lena',status:'proposed',source:m.briefId,detailKey:'pitchPlan',
    ...m.pitch,params:{buyers,revenue},checks:['control','conversion','revenue','renewals'],
    limits:['pitchEvidence'],
  });
  S.project.pilot = {id:plan.id,board:'pending',proposal,buyers};
}

export function explainPitch(S) {
  S.mission.pitchExplained = true;
  return archiveScene(S,'synergy',[
    {author:'lena',key:'pitchLena'}, {author:'bot',key:'pitchBot'},
  ],{shown:true});
}

export function isAnalytics(S) {
  return S?.campaignVersion === 3 && S.mode === 'campaign' && S.mission?.scenarioId === 'ana-oauth-wall';
}

export const churnQuestions = ['period','base','loss','trials','return','example'];

export function askIrina(S, target = 'irina') {
  const m = S.mission;
  const isBrief = target === 'irina-brief';
  const isDenis = target === 'denis';
  const asked = isBrief ? churnQuestions.slice(0, 3) : churnQuestions.slice();
  const recipient = isDenis ? 'denis' : 'irina';
  const draft = appendMaterial(S,m,{
    name:'to-questionnaire.md',status:'proposed',source:m.briefId,
    detailKey:isDenis ? 'surveyDraftDenis' : isBrief ? 'surveyDraftBrief' : 'surveyDraft',
    recipient,questions:asked,target,
  });
  S.shelf.questionnaireDoc = true;
  if (isBrief || isDenis) {
    const answer = appendMaterial(S,m,{
      name:'ANALYTICS-108',author:recipient,status:isDenis ? 'proposed' : 'agreed',
      detailKey:isDenis ? 'surveyAnswerDenis' : 'surveyAnswerBrief',
      source:draft.id,location:'link',tokensK:isDenis ? 8 : 6,
      limits:[isDenis ? 'surveyDenisRisk' : 'surveyBriefRisk'],
      example:{base:1000,cancelled:90,restored:50,newCustomers:200},
    });
    m.questionnaire = {
      draft:draft.id,answer:answer.id,status:'received',recipient,questions:asked,remaining:0,target,
    };
    m.questionnaireDone = true;
    m.analyticsBriefRisk = isDenis ? 25 : 15;
    m.intro.textKey = 'surveyDelivered';
    return;
  }
  m.questionnaire = {
    draft:draft.id,status:'waiting',recipient,questions:asked,remaining:1,target:'irina',
  };
  m.analyticsBriefRisk = 0;
  m.intro.textKey = 'surveyWaiting';
}

// Start counting after sending. Only elapsed engineering work, including
// explicit waiting, advances delivery. No timer or outstanding callback.
export function deliverAnswer(S, elapsed) {
  const m = S.mission;
  const survey = m.questionnaire;
  if (survey?.status !== 'waiting' || elapsed <= 0) return;
  survey.remaining = Math.max(0,survey.remaining-elapsed);
  if (survey.remaining) return;
  const answer = appendMaterial(S,m,{
    name:'ANALYTICS-108',author:'irina',status:'agreed',detailKey:'surveyAnswer',
    source:survey.draft,location:'link',tokensK:4,
    example:{base:1000,cancelled:90,restored:50,newCustomers:200},
  });
  survey.answer = answer.id;
  survey.status = 'received';
  m.questionnaireDone = true;
  m.intro.textKey = 'surveyDelivered';
}

export function connectDemo(S) {
  const m = S.mission;
  m.wizardDone = true;
  const setup = appendMaterial(S,m,{
    name:'ANALYTICS-108 · Demo', author:'team', status:'verified',detailKey:'wizardConnected',
    source:m.briefId,environment:'demo',permissions:['read:own-project-demo'],
  });
  S.project.analyticsAccess = {id:setup.id,environment:setup.environment,permissions:setup.permissions};
  archiveScene(S,'bot-back',[
    {author:'denis',emotion:'cocky',key:'wizardDenis'},
    {author:'bot',visual:'bot-back',right:true,key:'wizardBot'},
    {author:'matt',emotion:'approve',key:'wizardMatt'},
  ],{shown:true});
}
