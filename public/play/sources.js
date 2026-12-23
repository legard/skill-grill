export function matchesSource(item,source) {
  return Boolean(source && item.sourceId===source.id && item.sourceVersion===source.version);
}

// A source is outside the session. The role comes from the scenario slot,
// irrespective of the order or translated wording of its Stack blocks.
export function prepareSources(m) {
  const requiredBy = {2:['triage'],3:['diagnose'],9:['grill','grill-me','to-spec']}[m.num];
  m.sources = [];
  if (!requiredBy) return;
  const raw = m.startStack.find(block => block.kind === 'logs');
  if (!raw) return;
  m.startStack = m.startStack.filter(block => block !== raw);
  m.startTokens -= raw.tokensK;
  m.sources.push({
    id:m.scenarioId + '/source', version:1, tokensK:raw.tokensK, labelKey:({'wh-flaky-bug':'projectLog','wh-storm-triage':'projectTickets','pay-nightshift-pack':'projectArchive'})[m.scenarioId] || raw.msgKey,
    requiredBy, embedded:m.num === 2, findingKey:['findings',m.scenarioId].join('.'),
  });
  if (m.num === 3) m.twoStepDiagnose = false;
}

function savedReport(S, source) {
  return S.project.materials.findLast(item => item.location === 'repo' && item.report &&
    matchesSource(item,source));
}

export function sourceReady(S, source) {
  return S.stack.some(block => !block.compacted && matchesSource(block,source))
    || S.project.materials.some(item => item.location === 'repo' && item.report && matchesSource(item,source)
      && S.stack.some(block => block.materialId === item.id));
}

export function requiredInputs(S, id) {
  const m = S.mission;
  if (m.scenarioId === 'lena-pitch-offrepo' && id === 'grill-me' && m.pitchCleared) {
    const brief = S.project.materials.find(x => x.id === m.briefId);
    if (brief && !S.stack.some(b => b.materialId === brief.id)) {
      return [{materialId:brief.id,tokensK:brief.tokensK,msgKey:'pitchRestore'}];
    }
  }
  if (m.scenarioId === 'cart-oneclick-ui' && id === 'prototype' && !m.prototyped) {
    const source = m.handoffReady
      ? S.project.materials.findLast(x => x.task === m.scenarioId && x.name === 'handoff.md')
      : S.project.materials.find(x => x.id === m.briefId);
    if (source && !S.stack.some(b => b.materialId === source.id && !b.compacted)) {
      return [{materialId:source.id,tokensK:source.tokensK,msgKey:source.parts ? 'kitOut' : 'projectBriefLabel'}];
    }
  }
  if (!m.sources?.length) return [];
  const relevant = m.sources.filter(x => x.requiredBy.includes(id) && !x.embedded);
  if (!relevant.length || (m.multiTicket && m.specDone) || (id === 'to-spec' && m.grilled && m.grillSource === 'shelf')) return [];
  const inputs = [];
  const brief = S.project.materials.find(item => item.id === m.briefId);
  if (brief && !S.stack.some(b => b.materialId === brief.id && !b.compacted)) {
    inputs.push({materialId:brief.id, tokensK:brief.tokensK, msgKey:'projectBriefLabel'});
  }
  for (const source of relevant) {
    if (sourceReady(S,source)) continue;
    const saved = savedReport(S, source);
    inputs.push({sourceId:source.id, sourceVersion:source.version,
      tokensK:saved?.tokensK ?? source.tokensK, msgKey:saved?.detailKey ?? source.labelKey,
      ...(saved ? {materialId:saved.id} : {})});
  }
  return inputs;
}

export function sourceJobs(S) {
  const m = S.mission;
  if (m.release?.map || m.num < 3 || (m.multiTicket && (m.specDone || m.ticketsDone || (m.grilled && m.grillSource === 'shelf'))) || (m.bugActive && m.bugFixed)) return [];
  return (m.sources || []).filter(x => !x.embedded && !sourceReady(S,x) && !savedReport(S,x)).map(x => ({
    target:x.id + '@' + x.version, sourceId:x.id, sourceVersion:x.version,
    labelKey:x.labelKey, resultKey:x.findingKey, tokensK:x.tokensK, next:x.requiredBy[0],
  }));
}
