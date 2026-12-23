import {matchesSource} from './sources.js';
const findingLabels = {
  'auth-flaky-session':'finding_auth-flaky-session',
  'db-deadlock-bug':'finding_db-deadlock-bug',
  'pay-idempotency-bug-rare':'finding_pay-idempotency-bug-rare',
  'cart-race-stock-bug-rare':'finding_cart-race-stock-bug-rare',
  'ana-etl-drift-bug-rare':'finding_ana-etl-drift-bug-rare',
};
const raceLabels = {
  'auto':'race_auto',
  'race':'race_race',
  'ids':'race_ids',
  'mail':'race_mail',
  'inputs':'race_inputs',
  'order':'race_order',
};
const inboxLabels = {
  'duplicates':'inbox_duplicates',
  'missing':'inbox_missing',
  'signup':'inbox_signup',
  'registered':'inbox_registered',
  'time':'inbox_time',
  'refund':'inbox_refund',
  'merge':'inbox_merge',
  'split':'inbox_split',
  'request':'inbox_request',
  'build':'inbox_build',
  'close':'inbox_close',
  'link':'inbox_link',
};
const payQLabels = {
  'activation':'payQ_activation',
  'color':'payQ_color',
  'http':'payQ_http',
};
// Keep a single priced kernel action per assignment. The selected target
// captures the player's route through its questions for replay.
export function actOneTargets(S, id) {
  const m = S.mission;
  if (id === 'grill' && m.scenarioId === 'pay-checkout-setup' && !m.grilled &&
      !S.project.scenes.some(x => x.id === 'checkout-decision')) {
    return ['activation','color','http'].map(target => ({target, labelKey:payQLabels[target]}));
  }
  if (id === 'diagnose' && m.num === 3 && !m.bugFixed) {
    const order = m.scenarioId === 'wh-flaky-bug' ? ['auto','race','ids','mail'] : ['auto','order','inputs'];
    return order.map(target=>({target,labelKey:raceLabels[target]}));
  }
  if (id === 'triage' && m.num === 2 && !m.triaged) {
    const options = m.scenarioId === 'wh-storm-triage' ? ['duplicates','missing']
      : m.scenarioId === 'ana-events-triage' ? ['signup','registered'] : ['time','refund'];
    return options.map(target=>({target,labelKey:inboxLabels[target]}));
  }
  return null;
}

export function currentTickets(S) {
  const m = S.mission;
  if (S.project && (m.num === 1 || m.num === 4 || m.num === 9) && !m.ticketsDone) return 0;
  if (S.project && m.num === 2 && !m.triaged) return 1;
  return m.ticketsTotal;
}

export function manualBuild(S) {
  return Boolean(S.project && (S.mission.num === 1 || S.mission.multiTicket));
}

export function nextTicket(m) {
  if (m.scenarioId === 'wh-storm-triage') {
    if (m.ticketsRemaining === 2) return 'HOOKS-201';
    if (m.triaged) return 'HOOKS-202';
  }
  if (m.scenarioId === 'pay-checkout-setup' && m.ticketsDone) return m.ticketsRemaining === 2 ? 'PAY-101' : 'PAY-102';
  return null;
}

export function checkoutRetest(choice) {
  const conflict=choice?.textParams?.conflict?.key;
  if (conflict==='conflict_dom_payments_review_spec') return 'payRetest';
  if (conflict==='conflict_dom_payments_review_standards') return 'payAccessRetest';
  return 'payReviewPassed';
}

export function recordActOne(m, id, {add, latest, scene, target, stack, review}) {
  if (m.num === 3 && ['retro-a','retro-b','retro-log','retro_skip'].includes(id)) {
    const choice = id === 'retro_skip' ? 'skip' : m.logGuardrail || m.retroChoices[id === 'retro-b' ? 1 : 0];
    const file = {tdd_seams:'pre-commit / CI', double_review:'CODING_STANDARDS.md'}[choice];
    const race = m.scenarioId === 'wh-flaky-bug';
    const detail = choice === 'skip' ? 'retroPassed'
      : choice === 'tdd_seams' ? (race ? 'raceCi' : 'retroCi') : (race ? 'raceReview' : 'retroReview');
    add(file || '/retro', file ? 'repo' : 'history', file ? 'implemented' : 'agreed',detail,{
      choice,action:'retro',source:latest('regression.test')?.id || m.briefId,
    });
    return true;
  }
  if (m.num === 3 && ['diagnose','review_fix'].includes(id)) {
    const race = m.scenarioId === 'wh-flaky-bug';
    const ticket = latest('HOOKS-203');
    if (id === 'diagnose') {
      const report = stack.some(b=>b.kind==='subagent' && matchesSource(b,m.sources[0]));
      const first = target || 'auto';
      const order = race ? ['race','ids','mail'] : ['order','inputs'];
      if (first !== 'auto') order.unshift(...order.splice(order.indexOf(first),1));
      add('diagnosis','history','agreed',race ? 'raceTimeline' : findingLabels[m.scenarioId],{
        source:ticket?.id || m.briefId, reader:report?'helper':'bot', first, order, action:id,
        limits:m.pendingReviewChoice ? ['projectDiagnosisReview'] : [],
      });
      if (race) scene('hooks-reproduction',[{author:'denis',key:'raceDenis'},{author:'bot',key:'raceTwice'}]);
    }
    if (m.bugFixed) {
      if (ticket) Object.assign(ticket,{status:'verified',state:'done'});
      const source = latest('diagnosis')?.id || m.briefId;
      const code = add('branch','history','implemented',race ? 'raceFix' : findingLabels[m.scenarioId],{source});
      add('regression.test','history','verified',race ? 'raceGreen' : 'raceRecheck',{
        source:code.id, checks:race ? ['E42 → E42','E42 ∥ E42','E42 ∥ E43'] : ['/tdd','/code-review'],
      });
      if (id === 'review_fix') add('review','history','verified','raceRework',{source:code.id,action:id});
    }
    return true;
  }
  if (m.num === 2 && id === 'triage' && m.scenarioId !== 'wh-storm-triage') {
    add('analysis','history','agreed',inboxLabels[target],{author:'helper',read:m.sources[0].labelKey,
      result:'projectTracker',source:m.sources[0].id+'@1', action:id});
    return true;
  }
  if (m.scenarioId === 'wh-storm-triage') {
    const queue = latest('HOOKS-201');
    if (!queue) return false;
    if (id === 'triage') {
      const archive = latest(m.sources[0].id);
      archive.state = 'grouped';
      const reports = (first,count) => Array.from({length:count},(_,i)=>'SUP-'+(first+i));
      add('analysis','history','agreed','inboxResult',{source:archive.id, author:'helper',
        read:'projectTickets',result:'projectTracker',action:id});
      add('HOOKS-202','tracker','agreed','inboxRetry',{source:archive.id, reports:reports(1,9),
        state:'ready-for-agent', category:'bug', limits:['inboxConcurrent']});
      queue.reports = reports(10,3);
      for (const name of reports(13,2)) add(name,'tracker','proposed','inboxRequest',{state:'needs-info',source:archive.id});
      return true;
    }
    if (!['implement','review_fix'].includes(id) || m.pendingReviewChoice) return false;
    const ticket = m.ticketsRemaining === 1 ? queue : latest('HOOKS-202');
    if (!ticket) return false;
    completeTicket(ticket,id,add,ticket.detailKey,ticket.detailKey);
    return true;
  }
  if (m.scenarioId !== 'pay-checkout-setup') return false;
  if (id === 'to-tickets') {
    const source = latest('SPEC.md')?.id || m.briefId;
    add('PAY-101','tracker','agreed','paySuccess',{source, state:'ready-for-agent'});
    add('PAY-102','tracker','agreed','payDecline',{source, dependsOn:'PAY-101',state:'blocked'});
    return true;
  }
  if (!['implement','review_fix'].includes(id) || m.pendingReviewChoice) return false;
  const first = m.ticketsRemaining === 1;
  const ticket = latest(first ? 'PAY-101' : 'PAY-102');
  if (!ticket) return false;
  const result = id==='review_fix' ? checkoutRetest(review) : first ? 'paySuccessTest' : 'payDeclineTest';
  const built=completeTicket(ticket,id,add,result,'payRules');
  if (first) latest('PAY-102').state = 'ready-for-agent';
  else {
    add('PR','history','verified','payAccepted',{source:built.id, checks:['PAY-101','PAY-102','/pr']});
    scene('checkout-clicks',[{author:'lena',key:'payThree'},{author:'bot',key:'payOne'}]);
    scene('checkout-orchestration',[{author:'matt',key:'payTwenty'},{author:'denis',key:'payTired'},{author:'matt',key:'payLater'}]);
  }
  return true;
}

function completeTicket(ticket,action,add,result,read) {
  ticket.state='done';
  ticket.status='verified';
  ticket.checks=['/tdd','/code-review'];
  const built=add('branch','history','implemented',result,{source:ticket.id});
  add('review','history','verified',result,{
    source:built.id,author:'helper',read,result:'projectBranch',checks:ticket.checks,action,
  });
  return built;
}
