import {matchesSource} from './sources.js';
// These terms belong to the receipt brief, not every Check Shift variant.
export function isReceipt(S) {
  return S?.project && S.mission.scenarioId === 'pay-nightshift-pack';
}

export function receiptTargets(S,id) {
  if (!isReceipt(S) || S.mission.grilled || !S.mission.jargonCleared || !['grill','grill-me'].includes(id)) return null;
  return [
    {target:'display',key:'amountDisplay'},
    {target:'service',key:'amountService'},
    {target:'raw',key:'amountRaw'},
  ];
}

export function recordReceipt(m,id,target,{add,latest,stack}) {
  if (m.scenarioId !== 'pay-nightshift-pack') return false;
  const source = m.sources[0];
  if (['grill','grill-me'].includes(id) && m.grilled) {
    const convertAt = target || 'display';
    const helper = stack.some(x=>x.kind==='subagent' && matchesSource(x,source));
    const contract = {
      convertAt, kopecks:50000, rubles:500, disputed:convertAt==='raw',
      reader:helper ? 'helper':'bot', sourceVersion:source.version,
      key:{display:'amountDisplay',service:'amountService',raw:'amountRaw'}[convertAt],
    };
    const docs = m.grillSource==='shelf';
    const terms = add(docs?'GLOSSARY.md':'refund.amount',docs?'repo':'history','agreed',contract.key,{
      contract,author:'lena',source:latest(helper?'analysis':source.id).id,
    });
    m.receipt = {...contract,terms:terms.id};
    if (docs) add('ADR','repo','agreed',contract.key,{author:'lena',source:terms.id});
    return true;
  }
  if (id==='to-spec' && m.receipt && m.specDone) {
    const contract = m.receipt;
    const spec = add('SPEC.md','repo','agreed',contract.key,{
      contract,source:contract.terms,
      limits:[...(contract.disputed ? ['amountConflict']:[]),...(m.noisySpec ? ['noisySpecPill']:[])],
    });
    m.receiptSpec = spec.id;
    return true;
  }
  return false;
}

export function verifyRefund(m,{jobs,failed,add,latest,scene}) {
  const expected = m.receipt.kopecks / 100;
  const actual = failed ? m.receipt.kopecks : expected;
  const test = add('refund.test','history',failed?'implemented':'verified',failed?'refundMismatch':'payTest',{
    source:m.receiptSpec,jobs,actual,expected,checks:['PAY-302 ✓','PAY-303 ✓'],
  });
  if (failed) {
    m.returnedReceipt = test.id;
    scene('receipt-mismatch',[
      {author:'bot',emotion:'focus',key:'refundLocal'},{author:'bot',emotion:'strained',key:'refundMismatch'},
      {author:'denis',emotion:'panic',right:true,key:'refundCount'},
    ]);
    return;
  }
  const contract = {...m.receipt,disputed:false};
  if (contract.convertAt==='raw') {
    contract.convertAt='display';
    contract.key='amountDisplay';
    add('SPEC.md','repo','agreed',contract.key,{source:m.receiptSpec,contract});
  }
  const pr = add('PR','history','verified','payTest',{
    source:latest('SPEC.md').id,jobs,contract,test:test.id,
    checks:['/tdd','50000 → 500','/code-review'],
  });
  m.receiptPr = pr.id;
  if (m.returnedReceipt) {
    scene('receipt-fixed',[{author:'matt',key:'refundWritten'},{author:'denis',key:'refundByTest'}]);
  } else if (m.receipt.disputed && m.contractCheck) {
    scene('receipt-saved',[
      {author:'denis',emotion:'cocky',key:'refundSaved'},{author:'bot',emotion:'smart',right:true,key:'refundSim'},{author:'denis',emotion:'rush',key:'refundFinePrint'},
    ]);
  } else {
    scene('receipt-zeros',[{author:'denis',key:'refundZeros'}]);
  }
}
