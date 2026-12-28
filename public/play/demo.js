import {appendMaterial,archiveScene} from './project.js';

// The first option in each scene is the solver's minimal pilot route (<= 8 actions total).
// Optional checks remain available in the workshop and are tracked separately.
export function demoTargets(r,hours) {
  const d=r.demo;
  if (!d) return [{target:'begin-demo'}];
  if (d.scene==='decision') return decisions(r,hours).map(target=>({target}));
  const o=d.order;
  if (d.scene==='buyer') {
    if (o.status==='card') return [{target:'pay'}];
    if (o.charges) return [{target:'receipt'}];
    if (o.status==='requires_action') return (o.doubleClick ? ['confirm','wait','cancel'] :
      ['pay','confirm','wait','cancel']).map(target=>({target}));
    const options=['pilot-pay','welcome','save','invalid','short','pay'];
    if (o.example) options.push('example');
    return options.map(target=>({target,optional:target!=='pilot-pay'}));
  }
  if (d.scene==='events') {
    const nextScene=r.candidate.safeScenes.includes('partner')?'partner':'staff';
    if (d.serial && d.concurrent) return [{target:nextScene},{target:'repeat',optional:true},{target:'parallel',optional:true}];
    if (d.concurrent) return [{target:nextScene},{target:'repeat',optional:true},{target:'parallel',optional:true}];
    return [{target:'pilot-events'},{target:'repeat',optional:true},{target:'parallel',optional:true}];
  }
  if (d.scene==='partner') {
    const options=['report','settings','discount','launch','customers','foreign'];
    return options.map(target=>({target,optional:target!=='report'}));
  }
  if (d.scene==='analytics') {
    return d.metric
      ? [{target:'exit'}]
      : [{target:'exit'},{target:'formula',optional:true}];
  }
  if (d.scene==='refund' && d.role==='staff') {
    return o.refundKopecks
      ? [{target:'buyer'}]
      : [{target:'refund-check'},{target:'refund',optional:true}];
  }
  return [{target:'decision'}];
}

export function demoMove(S,target) {
  const r=S.mission.release;
  const react=(id,lines,requires)=>{
    if (archiveScene(S,id,lines,{shown:true,requires})) r.demo.reaction=id;
  };
  if (target==='resume') {
    const m=S.mission;
    const {release,graph,graphVersion}=r.savedDemo;
    Object.assign(m,{release,graph,graphVersion,prMerged:true,wayfound:true,specDone:true,ticketsDone:true,
      wizardDone:true,humanWall:false,ticketsTotal:graph.nodes.length,ticketsRemaining:0});
    Object.assign(S.shelf,{spec:true,tickets:true,ticketsTotal:m.ticketsTotal,ticketsDoneCount:m.ticketsTotal});
    m.intro.textKey='relBuilt';
    return;
  }
  if (!r.demo) {
    r.demo={version:r.candidate.version,scene:r.candidate.safeScenes[0] || 'decision',completed:[],optionalChecks:[]};
    r.demo.role=({partner:'guest',buyer:'buyer'})[r.demo.scene] || 'team';
    if (r.demo.scene==='buyer') r.demo.order={
      id:'TEST-42',amount:1000,status:'cart',attempts:0,charges:0,activations:0,emails:0,
    };
    if (r.demo.order) {
      const examples=S.project.materials.findLast(x=>x.name==='proto/cart-coupons')?.examples;
      if (examples?.replace) r.demo.order.example=examples.remove?'remove':examples.invalid?'invalid':'basic';
    }
    if (r.demo.order) react('demo-chair',[{author:'denis',key:'demoChair'}],'third-coupon');
    return;
  }
  const d=r.demo,o=d.order;
  if (!Array.isArray(d.optionalChecks)) d.optionalChecks=[];
  const markOptional=(tag)=>{ if (!d.optionalChecks.includes(tag)) d.optionalChecks.push(tag); };
  d.last=target;
  delete d.reaction;
  if (d.scene==='decision') return decide(S,target);
  if (target==='pilot-pay') {
    if (!o.coupon) {
      o.coupon='SAVE200';
      o.amount=800;
    }
    o.attempts=Math.max(1,(o.attempts || 0)+1);
    o.status='succeeded';
    o.eventId='E42';
    o.deliveries=1;
    o.challenge=true;
    o.charges=o.activations=o.emails=1;
    d.completed.push('buyer');
    d.scene='events';
    return;
  }
  if (target==='pilot-events') {
    o.deliveries=(o.deliveries || 1)+2;
    d.concurrent=true;
    if (S.project.materials.some(x=>x.task==='wh-flaky-bug' && x.checks.includes('E42 ∥ E42'))) {
      react('demo-parallel',[{author:'lena',key:'demoPlanned'},{author:'denis',key:'demoYes'},{author:'bot',key:'demoTuesday'}]);
    }
    d.completed.push('events');
    if (r.candidate.safeScenes.includes('partner')) {
      d.scene='partner';
      d.role='guest';
    } else {
      d.scene='refund';
      d.role='staff';
    }
    return;
  }
  if (target==='staff') {
    d.completed.push('events');
    d.scene='refund';
    d.role='staff';
    return;
  }
  if (target==='partner') {
    d.completed.push('events');
    d.scene='partner';
    d.role='guest';
    return;
  }
  if (d.scene==='partner') {
    const rights=S.project.access?.rights || S.project.reportAccess?.rights;
    d.allowed=Boolean(target==='foreign'?rights?.outsider.report:rights?.guest[target]);
    if (target!=='report') markOptional('partner:'+target);
    if (!d.allowed) {
      d.denial=target;
      if (target==='discount') react('demo-98',[{author:'denis',key:'demo98'},{author:'lena',key:'demo98Lena'}],'guest-99');
    } else if (target==='settings') d.settings=true;
    else if (target==='report') {
      d.completed.push('partner');
      d.scene='analytics';
    }
    return;
  }
  if (target==='formula') {
    markOptional('analytics:formula');
    const ch=S.project.churn;
    if (ch?.rotated) {
      d.metric={rotated:true,task:ch.task,titleKey:ch.titleKey,detailKey:ch.detailKey};
    } else if (ch) {
      const {lost,base,percent,formula,disputed}=ch;
      d.metric={lost,base,percent,formula,disputed:Boolean(disputed)};
      if (!disputed && !S.project.seen.includes('demo-98')) react('demo-praise',[
        {author:'irina',key:'demoIrina'},{author:'denis',key:'demoPraise'},
      ]);
    }
  }
  if (target==='exit') {
    if (!d.metric && S.project.churn) {
      const ch=S.project.churn;
      d.metric=ch.rotated
        ? {rotated:true,task:ch.task,titleKey:ch.titleKey,detailKey:ch.detailKey}
        : {lost:ch.lost,base:ch.base,percent:ch.percent,formula:ch.formula,disputed:Boolean(ch.disputed)};
    }
    d.completed.push('analytics');
    const refund=r.candidate.safeScenes.includes('refund') && o?.charges===1;
    d.role=refund?'staff':'team';
    d.scene=refund?'refund':'decision';
  }
  if (target==='refund' || target==='refund-check') {
    if (target==='refund') markOptional('refund:inspect');
    o.refundKopecks=20000;
    o.balance=o.amount-o.refundKopecks/100;
  }
  if (target==='buyer') d.role='buyer';
  if (target==='decision' || target==='refund-check') {
    d.completed.push('refund');
    d.role='team';
    d.scene='decision';
  }
  if (d.scene==='decision') {
    r.report=appendMaterial(S,S.mission,{name:'DEMO',status:'verified',author:'team',
      source:r.candidate.pr || r.candidate.failure,detailKey:'demoDecision',
      checks:d.completed.slice(),optionalChecks:d.optionalChecks.slice(),versionShown:d.version}).id;
  }
  if (target==='example') {
    markOptional('buyer:example');
    o.status='cart';
    if (o.example==='remove') delete o.coupon;
    else o.coupon='SAVE200';
    o.amount=o.coupon?800:1000;
    if (o.example==='invalid') d.last='invalid';
    delete o.example;
  }
  if (target==='welcome' || target==='save') {
    markOptional('buyer:'+target);
    react('demo-thumb',[{author:'denis',key:'demoThumb'}],'demo-chair');
    o.coupon=target==='welcome'?'WELCOME100':'SAVE200';
    o.amount=target==='welcome'?900:800;
  }
  if (target==='invalid') markOptional('buyer:invalid');
  if (target==='cancel') { markOptional('buyer:cancel'); o.status='cancelled'; }
  if (target==='short') { markOptional('buyer:short'); o.status='card'; }
  if (target==='pay' && o.status!=='card') {
    markOptional('buyer:pay');
    if (o.status==='requires_action') o.doubleClick=true;
    else {
      o.status='requires_action';
      o.attempts++;
      o.doubleClick=false;
    }
  }
  if (target==='confirm' || (target==='pay' && o.status==='card')) {
    if (o.status==='card') o.attempts++;
    o.status='succeeded';
    o.eventId='E42';
    o.deliveries=1;
    o.challenge=target==='confirm';
    o.charges=o.activations=o.emails=1;
  }
  if (target==='repeat' || target==='parallel') {
    markOptional('events:'+target);
    const parallel=target==='parallel';
    o.deliveries+=parallel?2:1;
    d[parallel?'concurrent':'serial']=true;
    if (parallel && S.project.materials.some(x=>x.task==='wh-flaky-bug' && x.checks.includes('E42 ∥ E42'))) {
      react('demo-parallel',[{author:'lena',key:'demoPlanned'},{author:'denis',key:'demoYes'},{author:'bot',key:'demoTuesday'}]);
    }
  }
  if (target==='receipt') {
    d.completed.push('buyer');
    d.scene='events';
  }
}

// A guest can reopen the workshop or switch locale without exposing the
// order. Only the private kernel snapshot retains the live receipt.
export function releaseView(r) {
  const copy=JSON.parse(JSON.stringify(r));
  delete copy.savedDemo;
  if (copy.demo?.role==='guest') delete copy.demo.order;
  return copy;
}

export const recovery={
  warning:{owner:'lena',consequence:'demoWarningRisk',action:'demoLegal',check:'demoNoticeCheck'},
  integration:{owner:'denis',consequence:'demoIntegrationRisk',action:'demoRepair',check:'demoRecheck'},
  hours:{owner:'lena',consequence:'demoPostponeRisk',action:'demoPostponeAction',check:'demoPostponeCheck'},
};

function readyLaunchScopes(r) {
  const c=r.candidate;
  if (!c || c.blockers.length) return [];
  return c.launchScopes.filter(scope=>!c.blockers.length && c.pr && r.monitor && r.stop && r.rollback &&
    r.permissions.warning==='approved' && (scope!=='expand' || r.permissions.expansion==='approved'));
}

function decisions(r,hours) {
  const c=r.candidate;
  const ready=readyLaunchScopes(r);
  if (r.decision?.outcome===null) {
    if (c.scope==='demo' && hours>0) return ['prepare','revise'];
    if (!ready.length) return ['postpone','revise'];
    return ['revise'];
  }
  if (r.recommendation) return [r.recommendation.startsWith('stop-')?'sign-off':'launch-approved','revise'];
  if (c.blockers.length) return c.blockers.map(x=>'stop-'+x);
  return ready.concat('defer');
}

function decide(S,target) {
  const m=S.mission,r=m.release,c=r.candidate;
  if (target==='defer') {
    const action=S.hoursLeft<=0 && !readyLaunchScopes(r).length
      ? 'demoPostponeAction'
      : (c.scope==='demo'?'demoPrepare':'demoRevisit');
    r.recommendation='defer';
    r.launched=false;
    r.decision={outcome:null,owner:'lena',action};
    const alreadyLogged=S.project.materials.some(x=>x.task===m.scenarioId && x.name==='RELEASE-100/next' && x.source===r.report);
    if (!alreadyLogged) {
      appendMaterial(S,m,{name:'RELEASE-100/next',status:'proposed',author:'lena',source:r.report,
        detailKey:action});
    }
    return;
  }
  if (target==='postpone') {
    r.launched=false;
    r.decision={outcome:'stopped',blocker:'hours',...recovery.hours};
    const src=r.report || c.failure;
    const alreadyHeld=S.project.materials.some(x=>x.task===m.scenarioId && x.name==='RELEASE-100/hold' && x.source===src);
    if (!alreadyHeld) {
      appendMaterial(S,m,{name:'RELEASE-100/hold',status:'agreed',author:r.decision.owner,source:src,
        detailKey:r.decision.check,...r.decision});
    }
    return;
  }
  if (target==='prepare') {
    // Keep the previous report and version in history. Only the audience
    // and dependent work must be specified again. Hours are never rewound.
    r.savedDemo={release:{...r},graph:m.graph,graphVersion:m.graphVersion};
    for (const key of ['decision','report','recommendation','candidate','demo','scope','spec','plan','launched']) delete r[key];
    delete m.graph;
    m.wayfound=m.prMerged=m.specDone=m.ticketsDone=m.reviewBouncedOnce=false;
    m.ticketsRemaining=m.ticketsTotal=S.shelf.ticketsTotal=S.shelf.ticketsDoneCount=0;
    S.shelf.tickets=S.shelf.spec=false;
    return;
  }
  if (target==='revise') {
    delete r.launched;
    delete r.decision;
    delete r.recommendation;
    return;
  }
  if (target==='sign-off') {
    const blocker=r.recommendation.slice(5);
    r.launched=false;
    r.decision={outcome:'stopped',blocker,...recovery[blocker]};
    appendMaterial(S,m,{name:'RELEASE-100/hold',status:'agreed',author:r.decision.owner,source:r.report || c.failure,
      detailKey:r.decision.check,...r.decision});
    return;
  }
  if (target==='launch-approved') {
    r.launched=r.recommendation;
    r.decision={outcome:c.debt?'debt':'controlled',version:c.version,monitor:r.monitor,stop:r.stop,rollback:r.rollback};
    appendMaterial(S,m,{name:'RELEASE-100/launch',status:'verified',author:'lena',source:r.report,
      detailKey:'relMonitor',scope:r.launched,...r.decision});
    return;
  }
  r.recommendation=target;
}

const outcomes={controlled:'demoControlled',debt:'demoDebtTitle',stopped:'demoStopped',lost:'demoLost'};

export function ending(S,status,t) {
  const r=S.mission.release;
  if (!r || status==='playing') return;
  if (status==='lost') return {outcome:'lost',title:t('demoLost'),titleKey:'demoLost',stampKey:'demoStampMiss',next:t('demoRetry'),comic:[]};
  const outcome=r.decision?.outcome;
  if (!outcome) return;
  const titleKey=outcomes[outcome];
  const held=outcome==='stopped';
  const stampKey=held?'demoStampHold':r.launched==='expand'?'demoStampExpand':'demoStampPilot';
  const next=held?[r.decision.consequence,r.decision.action,r.decision.check].map(k=>t(k)).join(' '):
    t('relMonitor')+(r.candidate.debt?' '+t('demoDebt'):'');
  const p=S.project,o=r.demo.order;
  const callback=o?.doubleClick && p.seen.includes('checkout-clicks');
  const meet=held?'demoMeetHold':callback?'demoMeetRepeat':o.challenge?'demoMeetChallenge':o.attempts===1?'demoMeetClick':'demoMeetSingle';
  const monday=p.materials.find(x=>x.stage===1 && x.name==='SPEC.md');
  const file=monday || p.materials.find(x=>x.id===r.spec);
  const memory=monday && S.runLog.some(e=>e.ok && ['clear','handoff'].includes(e.action));
  const role=!p.access?'demoRoleOther':p.access.policy==='local'?'demoRoleLocal':'demoRoleShared';
  const comic=[
    {speaker:'lena',text:t(meet)},
    {speaker:'bot',text:memory?t('demoMemory'):t('demoSource',{file:file?.name || 'RELEASE-100'})},
    {speaker:'denis',text:t(role)},
    {speaker:'matt',text:t(held?r.decision.check:'demoMonday')+' '+t('demoClosing')},
  ];
  return {outcome,title:t(titleKey),titleKey,stampKey,next,comic};
}
