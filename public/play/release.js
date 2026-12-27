// RELEASE-100 belongs to Ship Week's payment finale only. The agreement
// with the board, legal copy, rollout limits and service grants are independent.
import {demoTargets} from './demo.js';
import {stableSlots} from './thursday.js';
import {appendMaterial,archiveScene} from './project.js';

export function enterRelease(S) {
  const m=S.mission;
  if (m.scenarioId!=='pay-friday-boss') return;
  const epic=appendMaterial(S,m,{
    name:'RELEASE-100',author:'lena',location:'tracker',status:'proposed',
    detailKey:'relEpic',source:m.briefId,
  });
  m.release={epic:epic.id,requests:[],permissions:{}};
  if (S.campaignRunCount>0) {
    const run={id:m.scenarioId+'/source',version:2,tokensK:32,labelKey:'relRun',findingKey:'relEvents',requiredBy:['wayfinder']};
    m.sources.push(run);
    appendMaterial(S,m,{name:run.id,author:'team',location:'link',status:'proposed',
      detailKey:run.labelKey,source:epic.id,tokensK:run.tokensK,sourceVersion:run.version});
  }
  m.intro.textKey='relBrief';
  m.intro.barkKey='relLena';
  m.ticketsTotal=m.ticketsRemaining=0;
  if (S.project.access?.policy==='local') {
    m.trailEffects=m.trailEffects.filter(effect=>effect.id!=='unresolved-debt-tax');
    m.trailEffects.push({id:'local-rights',msgKey:'relRights'});
  }
  if (S.project.pilot?.proposal==='all') {
    m.trailEffects=[...(m.trailEffects || []), {id:'pitch-all-s10',msgKey:'pitchAllStage10'}];
    S.stack.push({
      id:'s10-pitch-all',kind:'noise',msgKey:'pitchAllNoise',tokensK:8,
      noise:true,jargon:false,ephemeral:true,compacted:false,clarified:false,
    });
  }
  m.humanWall=false;
  m.uiFog=false;
  m.wizardDone=true;
}

export function releaseHand(S,delegate) {
  const m=S.mission;
  const r=m.release;
  const ids=[];
  if (r.candidate) {
    return {phaseKey:'release',basePhaseKey:'planning',cap:1,focusIds:['begin-demo'],moreSkills:[],moreBoundaries:[]};
  } else if (m.specDone) {
    if (!m.ticketsDone) ids.push('to-tickets');
    if (m.humanWall && !m.wizardDone) ids.push('wizard');
    else if (m.ticketsDone) {
      if (m.ticketsRemaining>1) ids.push('implement-spec');
      ids.push('implement');
      if (delegate) ids.push('subagent');
    }
    if (!m.graph?.jobs.length && scopes(S).length) ids.push('wayfinder_pick_audience');
  } else {
    if (!S.shelf.docsAgents) ids.push('setup');
    if (!m.researched) ids.push('research');
    if (r.pending) ids.push('await-reply');
    else if (!r.permissions.expansion) ids.push('questionnaire');
    if (r.map) {
      const open=questions(S).filter(x=>x.action).map(x=>x.action);
      if (m.wayfound) {
        open.push('to-spec');
        if (scopes(S).length) open.push('wayfinder_pick_audience');
      }
      if (!r.confirmation) open.push('prototype');
      ids.unshift(...open);
    } else if (m.researched && m.questionnaireDone) ids.unshift('wayfinder');
    if (delegate) ids.push('subagent');
    if (m.jargonFog && !m.jargonCleared) ids.push('wait-what');
  }
  if (r.savedDemo) ids.push('begin-demo');
  const focusCap = ids.length >= 4 ? 5 : 4;
  const focusPool = [...ids, 'clear'];
  if (focusPool.length < focusCap && !focusPool.includes('compact')) focusPool.push('compact');
  const focusIds = stableSlots(S.handSlots, focusPool.slice(0, focusCap));
  const boundaries = ['clear', 'compact'].filter((id) => !focusIds.includes(id));
  if (!S.shelf.docsAgents && !focusIds.includes('handoff')) boundaries.splice(Math.max(0, boundaries.length - 1), 0, 'handoff');
  return {phaseKey:'release',basePhaseKey:'planning',cap:focusCap,focusIds,
    moreSkills:ids.filter((id)=>!focusIds.includes(id)),moreBoundaries:boundaries,directWayfinderBranches:Boolean(r.map && !m.wayfound)};
}

export function releaseTargets(S,id) {
  const r=S.mission.release;
  if (!r) return null;
  if (id==='begin-demo') return r.savedDemo ? [{target:'resume'}] : demoTargets(r,S.hoursLeft);
  if (['wizard','to-spec'].includes(id)) return [{target:id}];
  if (id==='wayfinder_pick_audience') return scopes(S).map(target=>({target,key:'relScope_'+target}));
  if (id==='prototype') return [{target:'full-flow',key:'relProto_full'},{target:'short-path',key:'relProto_short'}];
  if (['wayfinder_pick_confirmation','wayfinder_pick_visibility'].includes(id)) return [{target:id}];
  if (id==='questionnaire') {
    const scopes=r.permissions.audience?['expand','all']:['pilot','draft'];
    return scopes.map(target=>({target,key:'relAsk_'+target}));
  }
  return null;
}

export function releaseMove(S,id,target) {
  const m=S.mission;
  const r=m.release;
  target??=releaseTargets(S,id)?.[0]?.target;
  if (id==='wizard') {
    const grant=appendMaterial(S,m,{
      name:'RELEASE-100/grant',location:'repo',author:'team',status:'verified',
      source:r.plan,detailKey:'relGrant',permissions:['payments:confirm','payments:refund'],
    });
    S.project.paymentAccess={id:grant.id,permissions:grant.permissions};
    m.wizardDone=S.shelf.wizardScript=true;
    return {key:'relGrant',materialId:grant.id};
  }
  if (id==='await-reply') return {key:'relReply'};
  if (id==='research') {
    const facts=appendMaterial(S,m,{
      name:'research.md',author:'helper',location:'repo',status:'verified',action:id,
      source:r.epic,read:'relDocs',detailKey:'relFacts',result:'shelfTitle',tokensK:6,
      sections:['payments/v1','payments/v2/confirmation','payments/v2/refunds'],
      confirmation:'requires_action',paid:'succeeded',refund:{amount:20000,unit:'kopeck'},
    });
    m.researched=true;
    r.api=facts.id;
    S.shelf.researchDoc=true;
    return {key:'relFacts',materialId:facts.id};
  }
  if (id==='questionnaire') {
    const expansion=['expand','all'].includes(target);
    const ask=appendMaterial(S,m,{
      name:'to-questionnaire.md',location:'repo',status:'proposed',source:r.epic,
      detailKey:'relAsk_'+target,target,questions:expansion?{expansion:'owner'}:
        {warning:'legal',audience:'lena',stop:'irina'},
    });
    S.shelf.questionnaireDoc=true;
    r.requests.push(ask.id);
    r.pending={id:ask.id,target,remaining:1};
    return {key:'relWaiting',materialId:ask.id};
  }
  return planMove(S,id,target);
}

export function receiveReleaseAnswers(S,prior,elapsed) {
  const m=S.mission;
  const r=m.release;
  if (prior && r.pending && elapsed>=prior.remaining) {
    const {target,id}=prior;
    const expansion=['expand','all'].includes(target);
    const answers=expansion ? {expansion:target==='all'?'denied':'approved'} :
      {warning:target==='draft'?'unconfirmed':'approved',audience:'partners',stop:'duplicate',
        ...(target==='pilot' && S.project.pilot?.proposal==='all' ? {expansion:'approved'} : {})};
    const reply=appendMaterial(S,m,{
      name:'RELEASE-100/'+target,author:'team',location:'tracker',source:id,
      detailKey:'relAnswer_'+target,status:target==='draft'||target==='all'?'proposed':'agreed',answers,
    });
    Object.assign(r.permissions,answers);
    r.latest=reply.detailKey;
    delete r.pending;
    if (!expansion) m.questionnaireDone=true;
  }
  if (m.researched && m.questionnaireDone) m.jargonCleared=true;
  if (r.candidate) return;
  if (r.map) {
    m.intro.textKey=r.scope?'relScope_'+r.scope:'relMap';
    return;
  }
  m.intro.textKey=r.pending ? 'relWaiting' : !m.researched ? 'relBrief' :
    !m.questionnaireDone ? 'relUnknown' : r.latest;
}

export function releaseLesson(id,field) {
  if (field === 'not') {
    return {
      'await-reply': 'relAwaitNot',
      prototype: 'relPrototypeNot',
      wayfinder_pick_audience: 'relAudienceNot',
    }[id] || null;
  }
  if (field === 'stage') {
    return {
      'to-spec': 'relSpec',
      wayfinder_pick_visibility: 'relVisibility',
      wayfinder_pick_confirmation: 'relConfirmStage',
      wayfinder_pick_audience: 'relMonitor',
      questionnaire: 'relOwners',
      'await-reply': 'relWaiting',
      wizard: 'relGrantAsk',
      research: 'relDocs',
      wayfinder: 'relMap',
      prototype: 'relConfirmStage',
    }[id] || null;
  }
  return null;
}

function scopes(S) {
  const {permissions:p,scope}=S.mission.release;
  const canPilot=S.project.pilot?.board==='limited' && p.warning==='approved' && p.audience && p.stop;
  const options=canPilot?['pilot','demo']:['demo'];
  if (canPilot && p.expansion==='approved') options.push('expand');
  const sizes=['demo','pilot','expand'];
  return options.filter(id=>S.mission.specDone ? sizes.indexOf(id)<sizes.indexOf(scope) : id!==scope);
}

function questions(S) {
  const {release:r}=S.mission;
  const {billing,access}=S.project;
  const rows=[];
  function add(id,answerKey,source,requires=[]) {
    const state=answerKey?'answered':requires.some(key=>!rows.find(x=>x.id===key)?.answerKey)?'fog':'open';
    rows.push({id,topic:'relQ_'+id,answerKey,source,state,requires,
      ...(state==='open' && {action:'wayfinder_pick_'+id})});
  }
  if (billing) add('billing','rel_7',billing.id);
  if (access) add('access',access.policy==='local'?'relLocal':'relShared',access.id);
  add('api','relFacts',r.api);
  add('confirmation',r.confirmation && 'relConfirm',r.confirmation,['api']);
  add('visibility',r.visibility && 'relVisibility',r.visibility,['api']);
  add('audience',r.scope && 'relScope_'+r.scope,r.plan,['confirmation','visibility']);
  return rows;
}

export function releaseMapView(S,t) {
  const r=S.mission.release;
  if (!r.map) return null;
  const {billing,access}=S.project;
  return {release:true,id:r.map,nodes:questions(S).map(n=>{
    let title=t(n.topic);
    if (n.id==='billing' && billing.history) {
      title='BILLING-70 · '+t(billing.history==='archive'?'routeHistory_archive':'routeHistory_recent');
    }
    if (n.id==='access') title='AUTH-42 · '+(access.policy==='local'?t('routeLocal'):'AccessGuard');
    return {...n,title,...(n.answerKey && {answer:t(n.answerKey)})};
  })};
}

function updateMap(S) {
  const m=S.mission;
  const nodes=questions(S);
  const tickets=nodes.filter(n=>n.state!=='fog').map(n=>({
    id:n.id,titleKey:n.topic,type:'task',resolved:n.state==='answered',status:n.state,outcomeKey:n.answerKey,
  }));
  const decisionsSoFar=tickets.filter(x=>x.resolved);
  S.shelf.wayfinderMap={destination:'spec',tickets,decisionsSoFar,total:nodes.length,resolved:decisionsSoFar.length,
    fogOfWar:nodes.filter(x=>x.state==='fog').map(x=>({titleKey:x.topic,status:'fog'})),
    outOfScope:[],hoursSavedTotal:0};
  m.wayfound=nodes.every(n=>n.state==='answered');
}

function planMove(S,id,target) {
  const m=S.mission;
  const r=m.release;
  const note=(name,detailKey,extra={})=>appendMaterial(S,m,{
    name,detailKey,status:'agreed',location:'tracker',source:r.map || r.api,...extra,
  }).id;
  let key;
  if (id==='wayfinder') {
    key='relMap';
    r.map=note('wayfinder:map',key,{
      author:'helper',action:id,read:'relLinks',result:'projectTracker',status:'proposed',tokensK:4,
      references:[r.api,S.project.billing?.id,S.project.access?.id].filter(Boolean),
    });
    // Visibility & affected sites are already determined by the Stage 6 access policy.
    // Auto-resolving visibility on chart trims a rubber-stamp step and tightens Friday pacing (SG-PX-10).
    if (!r.visibility) {
      r.affected=S.project.access?.policy==='local'?['payments','history']:[];
      r.visibility=note('Q-visibility','relVisibility',{affected:r.affected,policy:S.project.access?.id});
    }
  } else if (id==='prototype' || id==='wayfinder_pick_confirmation') {
    const trial=id==='prototype';
    const shortPath=trial && target==='short-path';
    key=shortPath?'relProto_short':'relConfirm';
    if (trial) {
      m.prototyped=m.prototypeReturned=S.shelf.prototypeBranch=true;
      r.shortPrototype=shortPath;
      r.trial={amount:800,pendingAccess:false,cancelledAccess:false,charges:1,ordinaryClicks:2,shortPath};
    }
    r.confirmation=note(trial?'proto/confirmation':'Q-confirmation',key,
      trial
        ? (shortPath
          ? {trial:r.trial,status:'proposed',checks:['succeeded'],limits:['relProtoShortRisk']}
          : {trial:r.trial,status:'verified',checks:['requires_action','cancel','retry','succeeded']})
        : {author:'lena'});
  } else if (id==='wayfinder_pick_visibility') {
    key='relVisibility';
    r.affected=S.project.access?.policy==='local'?['payments','history']:[];
    r.visibility=note('Q-visibility',key,{affected:r.affected,policy:S.project.access?.id});
  } else if (id==='wayfinder_pick_audience') {
    key='relScope_'+target;
    const pilot=target!=='demo';
    const plan={scope:target,monitor:pilot?'irina':null,stop:pilot?'duplicate':null,
      rollback:pilot?'disable-flag':null};
    Object.assign(r,plan,{plan:note('Q-audience',key,plan)});
    m.humanWall=pilot;
    m.wizardDone=!pilot || hasGrant(S);
    if (m.specDone) {
      specification(S);
      if (m.graph && target!=='expand') {
        const removed=m.graph.nodes.filter(node=>node.id==='REL-106');
        for (const node of removed) {
          note(node.id,'relDrop',{source:r.plan,status:'proposed',state:'deferred'});
          m.graph.nodes.splice(m.graph.nodes.indexOf(node),1);
          m.ticketsTotal=m.ticketsRemaining=S.shelf.ticketsTotal=m.graph.nodes.length;
        }
      }
    }
  } else return;
  updateMap(S);
  return {key,...(id==='wayfinder' && {materialId:r.map})};
}

function hasGrant(S) {
  const grants=S.project.paymentAccess?.permissions;
  return ['payments:confirm','payments:refund'].every(p=>grants?.includes(p));
}

// Bind every claim to the accepted artifact in this run by stage slot (1..9),
// so both curated and rotated "New Week" campaigns retain complete proof (SG-PX-09).
function paymentProof(S) {
  const {materials,access,churn}=S.project;
  function verifiedStage(stage,preferredName,preferredCheck) {
    if (preferredName) {
      const exact=materials.findLast(x=>x.stage===stage && x.name===preferredName && x.status==='verified'
        && (!preferredCheck || x.checks.includes(preferredCheck)));
      if (exact) return exact.id;
    }
    const fallback=materials.findLast(x=>x.stage===stage && x.status==='verified' && x.location!=='link');
    return fallback ? fallback.id : null;
  }
  return {
    buyer:[verifiedStage(1,'PR','PAY-102'),verifiedStage(4,'PR','/code-review')].filter(Boolean),
    events:[verifiedStage(2,'HOOKS-202','/tdd'),verifiedStage(3,'regression.test','E42 ∥ E42')].filter(Boolean),
    partner:[access?.id || verifiedStage(6)].filter(Boolean),
    analytics:[churn?.id || verifiedStage(8)].filter(Boolean),
    refund:[verifiedStage(9,'PR','50000 → 500')].filter(Boolean),
  };
}

function specification(S) {
  const m=S.mission,r=m.release;
  const references=Object.values(paymentProof(S)).flat();
  for (const id of references.slice()) {
    const record=S.project.materials.find(x=>x.id===id);
    const spec=S.project.materials.findLast(x=>x.task===record.task && x.name==='SPEC.md' && x.status==='agreed');
    if (spec) references.push(spec.id);
  }
  if (S.project.pilot) references.push(S.project.pilot.id);
  if (S.project.billing) references.push(S.project.billing.id);
  r.spec=appendMaterial(S,m,{
    name:'SPEC.md',location:'repo',status:'agreed',source:r.plan,detailKey:'relSpec',
    scope:r.scope,references:[r.api,r.confirmation,r.visibility,...references],
    limits:m.noisySpec?['noisySpecPill']:[],checks:['requires_action','succeeded','20000 → 200','E42 ∥ E42'],
  }).id;
}

export function recordRelease(S,act) {
  const m=S.mission,r=m.release;
  if (act.id==='to-spec' && m.specDone) {
    specification(S);
    S.stack.at(-1).materialId=r.spec;
  }
  if (act.id==='to-tickets' && m.graph) {
    archiveScene(S,'silence',[{author:'matt',key:'relSilence'},{author:'denis',key:'relAdr'}],{shown:true});
    S.lastConsequence={key:'relSilence'};
    S.lastBark={speaker:'denis',emotion:'happy',msgKey:'relAdr'};
  }
  if (m.pendingReviewChoice) {
    const failure=appendMaterial(S,m,{name:'release.test',status:'implemented',
      detailKey:'relFailed',source:r.spec,limits:['relBlock_integration']});
    r.failure=failure.id;
  }
  if (m.prMerged && !r.candidate) {
    const version='RELEASE-100/rc'+m.graphVersion;
    const blockers=r.permissions.warning==='approved'?[]:['warning'];
    const launchScopes=[];
    if (!blockers.length && r.scope!=='demo' && hasGrant(S) && S.project.pilot?.board==='limited') {
      launchScopes.push('pilot');
      if (r.scope==='expand' && r.permissions.expansion==='approved') launchScopes.push('expand');
    }
    const proof=paymentProof(S);
    const cited=Object.values(proof).flat();
    const verifiedStages=S.project.materials.filter(x=>cited.includes(x.id)).map(x=>x.stage);
    const pr=appendMaterial(S,m,{name:'PR',status:'verified',detailKey:'relBuilt',
      source:r.spec,jobs:m.graph.jobs,build:version,checks:['/tdd','REL-104','/code-review'],
      limits:blockers.map(x=>'relBlock_'+x),
    });
    delete r.savedDemo;
    r.candidate={pr:pr.id,version,verifiedStages,proof,scope:r.scope,launchScopes,blockers,
      safeScenes:S.project.churn?['buyer','events','partner','analytics','refund']:['buyer','events','refund'],debt:S.project.access?.policy==='local'};
    S.lastCause='';
    m.intro.textKey='relBuilt';
  }
}

// A failed build never reaches partners. Only the previously verified
// sandbox report and cabinet are independent of payment changes.
export function limitRelease(S,id) {
  const m=S.mission,r=m.release;
  m.pendingReviewChoice=m.activeMidEvent=null;
  const safe=id==='limit-demo' && S.project.access && S.project.churn;
  const blockers=['integration'];
  if (r.permissions.warning==='unconfirmed') blockers.push('warning');
  delete r.savedDemo;
  r.candidate={scope:'demo',version:safe?'ANALYTICS-108':null,launchScopes:[],
    blockers,verifiedStages:[],proof:safe?{partner:[S.project.access.id],analytics:[S.project.churn.id]}:{},safeScenes:safe?['partner','analytics']:[],
    debt:S.project.access?.policy==='local',failure:r.failure};
  appendMaterial(S,m,{name:'RELEASE-100/hold',status:'agreed',source:r.failure,
    author:'team',detailKey:'act_'+id+'_ru',limits:['relBlock_integration']});
  m.intro.textKey='relBlock_integration';
}
