import { verifyRefund } from './receipts.js';

// Tickets become runnable on integration, never merely because a worker started.
// A run records elapsed intervals, so the same trace drives pricing and the replay.
export function createGraph(nodes, branch, {integrationHours=0, contracts=[]}={}) {
  return {nodes, branch, jobs:[],integrationHours,contracts};
}

export function forkGraph(ids, labels, branch, contract) {
  return createGraph(ids.map((id,i)=>({
    id, label:labels[i], needs:i===0 ? [] : i===3 ? ids.slice(1,3) : [ids[0]],
  })),branch,{integrationHours:1,contracts:[{id:contract,tickets:ids.slice(1,3),version:1}]});
}

export function graphFor(m) {
  if (m.release) {
    const graph=forkGraph(['REL-101','REL-102','REL-103','REL-104'],
      ['relAdapter','relBuyer','relRefund','relCombined'],'integration/release','payment.status');
    if (m.release.affected.length) {
      graph.nodes.push({id:'REL-105',needs:['REL-104'],label:'relRights',source:m.release.visibility,hours:1});
    }
    if (m.release.scope==='expand') {
      graph.nodes.push({id:'REL-106',needs:[graph.nodes.at(-1).id],label:'relLoad',source:m.release.plan,hours:1});
    }
    // Audience changes require the combined permissions test again. The
    // adapter, buyer, refund and unchanged local rights have verified jobs.
    if (m.release.savedDemo) {
      graph.jobs=m.release.savedDemo.graph.jobs.filter(job=>job.ticket!=='REL-104');
    }
    return graph;
  }
  if (m.scenarioId==='pay-nightshift-pack') return forkGraph(
    ['PAY-301','PAY-302','PAY-303','PAY-304'],
    ['payHistory','payReceipt','payRefund','payCombined'],'integration/receipts','refund.amount',
  );
  const variant = {
    'cart-oneclick-ui':['CART-4','cartRuleTest','cartDrawerTest','cart'],
    'auth-passkey-proto-rare':['KEY-4','keyLogin','keyRecovery','passkeys'],
    'db-live-schema-proto-rare':['SCHEMA-4','schemaUpdate','schemaRevert','schema'],
    'ana-filters-proto':['FILTER-4','filterApply','filterReset','filters'],
    'pay-split-proto':['SPLIT-4','splitCharge','splitRefund','split'],
    'cart-nightshift-pack':['SHIP-9','shippingQuote','shippingCoupon','shipping','order.total'],
    'db-nightshift-pack':['DB-9','databaseIndex','databaseArchive','archive','replica.sequence'],
  }[m.scenarioId];
  if (!variant) return;
  const [prefix,first,second,branch,field] = variant;
  const tickets = [prefix+'1',prefix+'2'];
  return createGraph([
    {id:tickets[0], needs:[], label:first},
    {id:tickets[1], needs:field?[]:[tickets[0]], label:second},
  ],'integration/'+branch,field ? {integrationHours:1,contracts:[{id:field,tickets,version:1}]} : {});
}

function available(graph, jobs) {
  const done = new Set(jobs.map(j=>j.ticket));
  return graph.nodes.filter(node=>!done.has(node.id) && node.needs.every(id=>done.has(id)));
}

export function graphTargets(m,id) {
  if (!m.graph || !['implement','implement-spec'].includes(id)) return null;
  const ready = available(m.graph,m.graph.jobs);
  if (!ready.length) return null;
  if (id==='implement') return ready.map(node=>({target:node.id}));
  const pair = pendingContract(m.graph);
  return pair ? pair.tickets.map(target=>({target})) : [{target:'graph'}];
}

export function pendingContract(graph) {
  return graph?.contracts.find(c=>c.tickets.every(id=>!graph.jobs.some(job=>job.ticket===id)));
}

export function schedule(graph, automatic, target) {
  const jobs = [...graph.jobs];
  const running = [];
  const start = jobs.at(-1)?.end || 0;
  let clock = start;
  do {
    const ready = available(graph,jobs).filter(n=>!running.some(job=>job.ticket===n.id));
    const selected = ready.find(n=>n.id===target) || ready[0];
    for (const node of automatic ? ready : [selected]) {
      if (!node) break;
      const ticket = node.id;
      running.push({
        ticket, start:clock, end:clock+1, base:jobs.at(-1)?.merge || 'main',
        branch:automatic ? ticket : 'main',directory:automatic ? './'+ticket : '.',
        destination:automatic ? graph.branch : 'main',fresh:automatic,
        merge:'merge/'+ticket, localTest:true,
      });
    }
    if (!running.length) break;
    // The tie breaker changes merge order, never the start time or base.
    running.sort((a,b)=>a.end-b.end || Number(b.ticket===target)-Number(a.ticket===target));
    const next = running.shift();
    clock = next.end;
    jobs.push(next);
    next.unlocked = available(graph,jobs)
      .filter(n=>n.needs.includes(next.ticket)).map(n=>n.id);
  } while (automatic);
  const workHours = clock-start;
  // Work in the current branch includes the final test. Coordinating
  // concurrent branches adds a separate merge and integration pass.
  const overlap = jobs.some((job,i)=>i>graph.jobs.length && job.start<jobs[i-1].end);
  const integrationHours = overlap ? graph.integrationHours : 0;
  return {jobs:jobs.slice(graph.jobs.length),workHours,integrationHours,hours:workHours+integrationHours};
}

export function recordGraph(m,id,target,{add,latest,failedIntegration,scene}) {
  if (id === 'to-tickets' && m.graph) {
    for (const {id,needs,label} of m.graph.nodes) {
      if (m.graph.jobs.some(job=>job.ticket===id)) continue;
      add(id,'tracker','agreed',label,{needs,source:latest('SPEC.md').id});
    }
    return true;
  }
  const graph = m.graph;
  if (graph && id === 'subagent' && target === m.contractCheck) {
    add('analysis','history','verified','projectChecked',{
      author:'helper',source:latest('SPEC.md').id,read:'projectContracts',result:'projectTracker',
      target,checks:pendingContract(graph).tickets,action:id,
    });
    return true;
  }
  if (!graph || !['implement','implement-spec','review_fix'].includes(id)) return false;
  if (id !== 'review_fix') {
    graph.pending = schedule(graph,id==='implement-spec',target).jobs;
  }
  if (m.receipt && id==='implement-spec' && (m.pendingReviewChoice || failedIntegration)) {
    verifyRefund(m,{jobs:[...graph.jobs,...graph.pending],failed:true,add,latest,scene});
    return true;
  }
  if (m.pendingReviewChoice || !graph.pending) return true;
  for (const job of graph.pending) {
    const task = latest(job.ticket);
    add(job.ticket,'tracker','verified',task.detailKey,{
      source:task.id,checks:['/tdd',job.merge],state:'closed',job,
    });
    graph.jobs.push(job);
  }
  delete graph.pending;
  if (m.ticketsRemaining || m.release) return true;
  if (m.receipt) {
    verifyRefund(m,{jobs:graph.jobs,failed:false,add,latest,scene});
    return true;
  }
  if (!m.cart) {
    if (![4,9].includes(m.num)) return false;
    add(m.publishPr?'PR':'branch','history','verified','graphAccepted',{
      jobs:graph.jobs,source:latest('SPEC.md').id,checks:['/tdd','/code-review'],
    });
    return true;
  }
  const examples = {welcome:900,replace:800,invalid:800,remove:1000};
  add('PR','history','verified','couponObserved',{
    jobs:graph.jobs,source:m.cart.spec,examples,checks:['/tdd','/code-review'],
  });
  scene('cart-order',[
    {author:'denis',key:'cartOrderWhy'},{author:'bot',key:'cartOrderBecause'},
    {author:'denis',key:'cartOrderSmart'},{author:'bot',key:'cartOrderWait'},
  ]);
  return true;
}

// A change to the shared field or either of its descriptions invalidates
// the check. An edit to the final consumer leaves that evidence intact.
export function contractTarget(m) {
  const pair = pendingContract(m.graph);
  if (!pair) return 'contract@'+(m.graphVersion || 1);
  const versions = pair.tickets.map(id=>id+'@'+(m.graph.nodes.find(n=>n.id===id).version || 1));
  return ['contract@'+m.graphVersion,pair.id+'@'+pair.version,...versions].join('/');
}
