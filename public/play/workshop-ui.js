import { campaignForecast } from './rules.js';
import { projectSavings } from './project.js';
import {releaseMapView} from './release.js';
import {recovery} from './demo.js';
import {matchesSource} from './sources.js';
import { schedule } from './build-graph.js';
import { billingView, reportParts } from './thursday.js';
import { churnQuestions, isAnalytics, isPitch, pitchDraft, couponDetail, couponTrial, packageSizes } from './workshops.js';
import { formatNumber, formatRub } from './i18n/plural.js';

function activeLocale() {
  return (typeof document !== 'undefined' && document.documentElement?.lang) || 'en';
}

function isElementFocusable(el) {
  if (!el || !el.isConnected || el.disabled) return false;
  if (el === document.body || el === document.documentElement) return false;
  if (typeof el.closest === 'function' && el.closest('[hidden], [inert]')) return false;
  if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return false;
  return true;
}

function restoreWorkshopFocus(trigger, actionId) {
  if (isElementFocusable(trigger)) {
    trigger.focus({ preventScroll: true });
    return;
  }
  const safeId = actionId && typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
    ? CSS.escape(actionId)
    : actionId;
  const candidates = [
    safeId ? document.querySelector(`#hand-cards .playing-card[data-ga-action="${safeId}"]`) : null,
    safeId ? document.querySelector(`#boundary-controls [data-ga-action="${safeId}"]`) : null,
    document.querySelector('#hand-cards .playing-card:not(:disabled)'),
    document.querySelector('#boundary-controls button:not(:disabled)'),
  ];
  for (const el of candidates) {
    if (isElementFocusable(el)) {
      el.focus({ preventScroll: true });
      return;
    }
  }
}

function element(parent, tag, text, id) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (id) el.id = id;
  parent.append(el);
  return el;
}

function button(parent, id, label, action) {
  const node = element(parent,'button',label,id);
  node.onclick = action;
  return node;
}

function syncWorkshopLocaleBtn(btn, t) {
  if (!btn) return;
  const loc = activeLocale();
  btn.title = t('langSwitchTitle');
  btn.setAttribute('aria-label', t('langSwitchAria'));
  btn.querySelectorAll('[data-lang-opt]').forEach((el) => {
    el.classList.toggle('is-active', el.getAttribute('data-lang-opt') === loc);
  });
}

function makeWorkshop(t, card, actionId, onSwitchLocale) {
  for (const stale of document.querySelectorAll('dialog#workshop')) {
    if (!stale.open) stale.remove();
  }
  const dialog = element(document.body,'dialog',null,'workshop');
  dialog.setAttribute('aria-labelledby','workshop-title');
  // A held key must never confirm the next scene, even when focus moves.
  dialog.addEventListener('keydown',event=>{
    if (event.isComposing || event.keyCode === 229) return;
    if (event.repeat && (event.key==='Enter' || event.key===' ')) event.preventDefault();
  });
  const header = element(dialog,'header');
  const title = element(header,'h2','','workshop-title');
  const trigger = document.activeElement;
  const headActions = element(header, 'div', null);
  headActions.className = 'workshop-head-actions';
  let localeBtn = null;
  if (typeof onSwitchLocale === 'function') {
    localeBtn = document.createElement('button');
    localeBtn.type = 'button';
    localeBtn.id = 'workshop-locale-btn';
    localeBtn.className = 'ga-button tab-btn tool-lang workshop-locale-btn';
    localeBtn.innerHTML =
      '<span class="lang-opt" data-lang-opt="en">EN</span>'
      + '<span class="lang-sep">/</span>'
      + '<span class="lang-opt" data-lang-opt="zh">中文</span>'
      + '<span class="lang-sep">/</span>'
      + '<span class="lang-opt" data-lang-opt="ru">RU</span>';
    syncWorkshopLocaleBtn(localeBtn, t);
    localeBtn.onclick = (e) => {
      const opt = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-lang-opt]') : null;
      const chosen = opt ? opt.getAttribute('data-lang-opt') : undefined;
      if (chosen && chosen === activeLocale()) return;
      onSwitchLocale(chosen);
    };
    headActions.append(localeBtn);
  }
  const cancelBtn = button(headActions,'workshop-cancel',t('workshopCancel'),() => dialog.close());
  const body = element(dialog,'section');
  dialog.onclose = () => {
    const insideDialog = dialog.contains(document.activeElement);
    dialog.remove();
    if (!dialog.returnValue && (!document.activeElement || document.activeElement === document.body || insideDialog)) {
      restoreWorkshopFocus(trigger, actionId);
    }
  };
  if (card) {
    dialog.classList.add('action-sheet');
    const image = document.createElement('img');
    image.alt = '';
    image.src = card==='handoff' ? 'assets/boundaries/handoff-day.webp'
      : 'assets/cards/'+(card==='subagent'?'implement-spec':card)+'.webp';
    header.prepend(image);
  }
  return {dialog,title,body,trigger,cancelBtn,localeBtn};
}

function captureBodyUiState(body) {
  const detailsOpen = [...body.querySelectorAll('details')].map((d) => d.open);
  return { scrollTop: body.scrollTop, detailsOpen };
}

function restoreBodyUiState(body, snap) {
  if (!snap) return;
  const details = [...body.querySelectorAll('details')];
  snap.detailsOpen.forEach((isOpen, idx) => {
    if (details[idx]) details[idx].open = isOpen;
  });
  body.scrollTop = snap.scrollTop;
}

export function openWorkshop(S, id, t, step, forecast, legalActions, onSwitchLocale) {
  if (document.querySelector('dialog#workshop[open]')) return false;
  const actions=legalActions();
  const check = actions.find(a=>a.id==='subagent' && a.targets?.[0].tickets);
  const {targets:options,workshop}=actions.find(a=>a.id===id) || {};
  if (!workshop) return false;
  if (!options) return false;
  const route = S.mission.billing || (S.mission.release?.map && (id.startsWith('wayfinder_pick_') || id==='to-spec'));
  const analytics = isAnalytics(S);
  const art = id==='begin-demo' ? 'pr'
    : route ? 'wayfinder'
    : workshop==='graph' || analytics || id==='prototype' ? id : null;
  const {dialog,title,body,trigger,cancelBtn,localeBtn} = makeWorkshop(t,art,id,onSwitchLocale);
  const price = element(dialog,'p',forecast(id)?.text);
  const confirm = target => {
    if (id==='begin-demo') {
      step({id,target});
      const next=legalActions().find(action=>action.id===id);
      if (S.mission.release?.demo && !S.mission.release.decision?.outcome && next?.targets) {
        body.replaceChildren();
        demoWorkshop({...ui,options:next.targets,fresh:true});
        body.scrollTop=0;
        const focus=body.querySelector('[autofocus]');
        focus?.focus({preventScroll:true});
        focus?.scrollIntoView({block:'nearest'});
        return;
      }
    }
    dialog.close('commit');
    dialog.remove();
    if (id!=='begin-demo') {
      step({id,target});
      if (
        !document.querySelector('dialog[open]')
        && !document.querySelector('#end:not([hidden]), #debrief-modal:not([hidden]), #scene-modal:not([hidden])')
        && (!document.activeElement || document.activeElement === document.body)
      ) {
        restoreWorkshopFocus(trigger, id);
      }
    } else {
      document.querySelector('#end:not([hidden]) #end-locale-btn')?.focus({preventScroll:true});
    }
  };
  const submit = button(dialog,'workshop-submit','',() => confirm(options[0].target));
  const sharedState = {
    authSelected: options[0].target,
    cart: { op: '', compared: false, invalid: false, extra: '' },
    handoff: { initialized: false, recipient: null, checked: {} },
    couponSpecTarget: options[0].target,
    pitch: { proposal: null, showProofNote: false, buyers: null, metric: 'control', explainedNow: false },
    questionnaire: { selected: 'irina', checked: null },
    churnSelected: 'cohort',
    buildTarget: options[0].target,
    refundChoice: options[0].target,
    release: { selected: options[0].target, trialStep: 'confirm', previewKey: null },
    wayfinder: { selectedAction: id, last: null, selectedTarget: null },
  };
  const ui = {S,id,t,title,body,price,submit,confirm,options,step,forecast,actions,check,dialog,legalActions,sharedState};
  function renderWorkshopBody() {
    const curActions = legalActions();
    const curCheck = curActions.find(a=>a.id==='subagent' && a.targets?.[0].tickets);
    const curAct = curActions.find(a=>a.id===id) || {};
    ui.actions = curActions;
    ui.check = curCheck;
    if (curAct.targets) ui.options = curAct.targets;
    for (const warn of dialog.querySelectorAll('.plan-warning')) warn.remove();
    body.replaceChildren();
    price.replaceChildren();
    price.textContent = forecast(id)?.text || '';
    submit.hidden = false;
    submit.disabled = false;
    submit.onclick = () => confirm(ui.options[0].target);
    if (id==='begin-demo' && S.mission.release.demo) demoWorkshop(ui);
    else if (S.mission.release && id==='questionnaire') {
      title.textContent='RELEASE-100 · /to-questionnaire';
      element(body,'strong',t('relOwners'));
      element(body,'p',t('relWaiting'));
      submit.hidden=true;
      for (const {target,key} of ui.options) button(body,'rel-'+target,t(key),()=>confirm(target));
    } else if (route) wayfinderMap(ui);
    else if (workshop==='release') releaseChoice(ui);
    else if (workshop==='receipt') refundTerms(ui);
    else if (workshop==='graph') buildPlan(ui);
    else if (analytics) analyticsWorkshop(ui);
    else if (S.mission.auth && id === 'grill') {
      title.textContent = 'AUTH-42 · AccessGuard';
      element(body,'strong',t('authCompare'));
      element(body,'p',t('authQuestionB'));
      const answer = element(body,'output',t(sharedState.authSelected === 'allow_b' ? 'authADRException' : 'authADR'));
      const refreshAuthForecast = (choiceTarget) => {
        for (const w of dialog.querySelectorAll('.plan-warning')) w.remove();
        const prev = forecast(id, choiceTarget);
        price.textContent = prev?.text || '';
        if (prev && (prev.lossWarning || prev.zone === 'risk')) {
          const warnEl = element(price.parentNode, 'p', prev.lossWarning || t('zoneRisk'));
          warnEl.className = 'plan-warning';
          price.before(warnEl);
        }
      };
      refreshAuthForecast(sharedState.authSelected);
      submit.disabled = false;
      submit.textContent = t('authApprove');
      submit.onclick = () => confirm(sharedState.authSelected);
      const group = element(body,'div');
      group.className = 'workshop-choice-group';
      for (const [key,choiceTarget,tradeoffKey,resultKey] of [
        ['authAllowB','allow_b','authAllowBTradeoff','authADRException'],
        ['authDenyB','AccessGuard','authDenyBTradeoff','authADR'],
      ]) {
        const btn = button(group,key,'',() => {
          sharedState.authSelected = choiceTarget;
          for (const other of group.querySelectorAll('button')) other.setAttribute('aria-pressed',String(other===btn));
          answer.textContent = t(resultKey);
          refreshAuthForecast(choiceTarget);
        });
        element(btn,'span',t(key));
        const hint = element(btn,'small',t(tradeoffKey));
        hint.className = 'choice-tradeoff';
        btn.setAttribute('aria-pressed',String(choiceTarget===sharedState.authSelected));
      }
    } else if (S.mission.auth) {
      title.textContent = 'AUTH-42 · /research';
      element(body,'strong',t('authCriteria'));
      element(body,'p',t('authProvider'));
      submit.textContent = t('authQuestion');
    } else if (isPitch(S)) pitchMeeting(ui);
    else ({prototype:cartDrawer, handoff, grill:couponInterview, 'to-spec':couponSpec})[id](ui);
  }
  dialog._refreshLocale = () => {
    if (!dialog.open) return;
    const focusId = document.activeElement && dialog.contains(document.activeElement) ? document.activeElement.id : '';
    const snap = captureBodyUiState(body);
    cancelBtn.textContent = t('workshopCancel');
    syncWorkshopLocaleBtn(localeBtn, t);
    renderWorkshopBody();
    restoreBodyUiState(body, snap);
    if (focusId) {
      const targetFocus = dialog.querySelector(`#${CSS.escape(focusId)}`);
      if (targetFocus && !targetFocus.disabled && !targetFocus.hidden) targetFocus.focus({ preventScroll: true });
    }
  };
  renderWorkshopBody();
  dialog.showModal();
  return true;
}

// Both the trial and the live demo show the order from their own model.
function basket(output,t,total,code) {
  const loc = activeLocale();
  output.replaceChildren();
  const line=element(output,'span');
  line.className='basket-line';
  const item=element(line,'span');
  element(item,'strong',t('basketItem'));
  if (code) element(item,'code',code);
  const sum=element(line,'span');
  if (total<1000) element(sum,'del',formatRub(loc, 1000));
  else element(sum,'small',t('basketPrice'));
  element(sum,'b',formatRub(loc, total));
}

function cardBudget({S,id,price,t,actions,forecast}, target) {
  if (price.parentNode) {
    for (const oldWarn of price.parentNode.querySelectorAll(':scope > .plan-warning')) oldWarn.remove();
  }
  const cost = target ? campaignForecast(S, id, target) : actions.find(action=>action.id===id).forecast;
  renderBudget(price,t,S.contextK,cost);
  const saved=projectSavings(S,id);
  if (saved) element(price,'strong',t(id==='grill'?'archiveSaved':'checkoutSaved',{n:saved}));
  const preview=forecast(id, target);
  const risk=id==='diagnose' && cost.reviewRisk && cost.rework
    ? t('diagnosisCost',{risk:cost.reviewRisk,extra:t('planHours',{n:cost.rework}),left:t('planHours',{n:cost.hoursAfter-cost.rework})}) : '';
  if (preview.lossWarning || risk || preview.zone==='risk') {
    const warning=element(price.parentNode,'p',[preview.lossWarning,risk].filter(Boolean).join(' · ') || t('zoneRisk'));
    warning.className='plan-warning';
    price.before(warning);
  }
  return cost;
}

function cartDrawer(ui) {
  const {t,title,body,submit,confirm,sharedState}=ui;
  const cartState = sharedState?.cart || { op: '', compared: false, invalid: false, extra: '' };
  title.textContent='/prototype';
  element(title,'small',t('basketPreview'));
  cardBudget(ui);
  const output=element(body,'output',null,'trial-order');
  const comparePrompt=element(body,'p',null,'trial-compare-prompt');
  comparePrompt.className='coupon-compare-prompt';
  const actions=element(body,'div',null,'trial-coupons');
  const notes=element(body,'aside',null,'trial-notes');
  const help=element(body,'details');
  const summary=element(help,'summary',t('basketRules'));
  const guide=element(help,'p',t('couponGuide'));
  element(help,'p',t('couponSandbox'));
  const amounts=couponTrial(true);
  const controls=[
    ['welcome','basketApply','WELCOME100'],
    ['stack','basketAdd','SAVE200'],
    ['replace','basketSwap','SAVE200'],
    ['invalid','basketTry','BAD'],
    ['remove','couponRemove',''],
  ];
  function update(op, { silentFocus = false } = {}) {
    cartState.op = op;
    const code={welcome:'WELCOME100',stack:'WELCOME100 + SAVE200',replace:'SAVE200',invalid:'SAVE200'}[op];
    basket(output,t,amounts[op] || 1000,code);
    notes.replaceChildren();
    if (op==='stack') cartState.compared=true;
    if (cartState.compared && (op==='stack' || op==='replace')) {
      element(notes,'span',t('speaker_denis')+' · '+t('couponDenis'));
      element(notes,'span',t('speaker_lena')+' · '+t('couponLena'));
    }
    if (op==='invalid') cartState.invalid=true;
    const ready=['replace','invalid','remove'].includes(op);
    if (ready) {
      cartState.extra=op==='remove' ? (cartState.invalid?'':'remove') : cartState.invalid?'invalid':'basic';
      summary.textContent=t('basketDone');
      const examples=couponTrial(cartState.compared,cartState.extra);
      guide.textContent=t(couponDetail(examples));
      if (op==='invalid') element(notes,'strong',t('couponError'));
      if (op!=='remove') element(notes,'span',t('basketOptional'));
      if (cartState.compared) element(notes,'code',`${formatRub(activeLocale(), 700)} → ${formatRub(activeLocale(), 800)}`);
    }
    const promptKey = !op ? 'couponCompareInit' : op === 'welcome' ? 'couponCompareNow' : op === 'stack' ? 'couponCompareFinish' : '';
    comparePrompt.hidden = !promptKey;
    if (promptKey) comparePrompt.textContent = t(promptKey);
    actions.dataset.step = op === 'welcome' ? 'compare' : (op || 'init');
    const next={welcome:['stack','replace'],stack:['replace'],replace:['invalid','remove'],invalid:['remove'],remove:[]}[op] || ['welcome'];
    for (const el of actions.children) el.hidden=!next.includes(el.dataset.op);
    actions.hidden=!next.length;
    submit.disabled=!ready;
    if (op && !silentFocus) (submit.disabled ? actions.querySelector('button:not([hidden])') : submit).focus();
  }
  for (const [op,label,code] of controls) {
    const el=button(actions,'coupon-'+op,t(label),()=>update(op));
    if (code) element(el,'code',code);
    el.dataset.op=op;
  }
  submit.textContent=t('couponSend');
  submit.onclick=()=>confirm((cartState.compared?'compare':'replace')+(cartState.extra?':'+cartState.extra:''));
  update(cartState.op || '', { silentFocus: Boolean(cartState.op) });
}

function checkbox(body,id,text,type='checkbox') {
  const label = element(body,'label');
  const input = element(label,'input',null,id);
  input.type = type;
  label.append(text);
  return input;
}

function handoff({S,t,title,body,price,submit,confirm,options,sharedState}) {
  const back = S.mission.prototyped;
  const hState = sharedState?.handoff || { initialized: false, recipient: null, checked: {} };
  title.textContent = 'handoff.md';
  element(body,'p',t('kitSession'));
  const recipient = element(body,'select',null,'kit-recipient');
  recipient.setAttribute('aria-label',t('kitTo'));
  const destinations = {kitTo:'kitTo',kitOut:'kitOutShort',kitBack:'kitBackShort'};
  for (const [value,label] of Object.entries(destinations)) element(recipient,'option',t(label)).value = value;
  const required = back ? 'kitBack' : 'kitOut';
  const auto = button(body,'kit-auto',t('kitAuto'),() => {
    recipient.value = required;
    hState.recipient = required;
    for (const [part,input] of entries) {
      input.checked = options[0].parts.includes(part);
      hState.checked[part] = input.checked;
    }
    update();
  });
  const parts = [...new Set(options.flatMap(option => option.parts))];
  const entries = parts.map(part => {
    const input = checkbox(body,'kit-'+part,t('kit_'+part)+' · '+packageSizes[part]+'k');
    if (hState.initialized && Object.hasOwn(hState.checked, part)) input.checked = Boolean(hState.checked[part]);
    input.onchange = () => {
      if (back && input.checked) {
        for (const [other,node] of entries) {
          if (part !== other && (['code','history'].includes(part) || ['code','history'].includes(other))) {
            node.checked = false;
            hState.checked[other] = false;
          }
        }
      }
      hState.checked[part] = input.checked;
      update();
    };
    return [part,input];
  });
  const details = element(body,'output');
  function update() {
    hState.recipient = recipient.value;
    const included = entries.filter(([,node]) => node.checked).map(([part]) => part);
    const packet = options.find(option => option.parts.length === included.length && option.parts.every(p => included.includes(p)));
    const missing = recipient.value !== required ? t('kitRecipient') :
      !packet ? t('kitMissing') : back && !included.includes('examples') && !included.includes('history') ? t('kitNoExamples') : '';
    const k = included.reduce((sum,part) => sum+packageSizes[part],0);
    details.textContent = S.contextK+'k → '+k+'k · '+missing;
    submit.disabled = !packet || recipient.value !== required;
    submit.onclick = () => confirm(packet.target);
  }
  price.textContent = t('kitCost',{n:S.hoursLeft-1});
  recipient.onchange = update;
  submit.textContent = '/handoff';
  if (!hState.initialized) {
    hState.initialized = true;
    if (back) auto.click();
    else update();
  } else {
    if (hState.recipient && Object.hasOwn(destinations, hState.recipient)) recipient.value = hState.recipient;
    update();
  }
}

function couponInterview({t,title,body,submit}) {
  title.textContent = '/grill-with-docs';
  element(body,'p',t('couponDecision'));
  element(body,'output',t('couponInvalidRule'));
  submit.disabled = false;
  submit.textContent = t('couponWrite');
}

function couponSpec({S,t,title,body,submit,options,confirm,sharedState}) {
  title.textContent = 'SPEC.md';
  element(body,'p',t(S.mission.cart.rule));
  element(body,'p',t('couponInvalidRule'));
  if (options[0].target !== 'evidence') element(body,'strong',t('kitNoExamples'));
  let selectedTarget = options.some((o) => o.target === sharedState?.couponSpecTarget)
    ? sharedState.couponSpecTarget
    : options[0].target;
  for (const {target} of options) {
    const input = checkbox(body,'spec-'+target,t({evidence:couponDetail(S.mission.cart.examples),rule:'couponRuleOnly',stack:'couponProposal'}[target]),'radio');
    input.name = 'coupon';
    input.checked = target === selectedTarget;
    input.onchange = () => {
      selectedTarget = target;
      if (sharedState) sharedState.couponSpecTarget = target;
      submit.onclick = () => confirm(target);
    };
  }
  submit.textContent = '/to-spec';
  submit.onclick = () => confirm(selectedTarget);
}

function pitchMeeting({S,id,t,title,body,price,submit,confirm,step,forecast,options,sharedState}) {
  const pState = sharedState?.pitch || { proposal: null, showProofNote: false, buyers: null, metric: 'control', explainedNow: false };
  title.textContent = t('pitchTitle');
  element(body,'p',t('pitchProposal'));
  element(body,'p',t('pitchJargon'));
  if (id === 'grill') {
    element(body,'strong',t('pitchNoDocs'));
    submit.textContent = t('pitchTryDocs');
    return;
  }
  const m = S.mission;
  if (id === 'deliver-plan') {
    element(body,'strong',t('pitchPlan',m.pitch));
    element(body,'p',t('pitchEvidence'));
    element(body,'p',t('pitchPending'));
    submit.textContent = t('act_deliver-plan_ru');
    return;
  }
  const explanation = element(body,'section');
  function plain(showBarks = false) {
    explanation.replaceChildren();
    element(explanation,'strong',t('pitchPlain'));
    const terms = element(explanation,'details');
    element(terms,'summary',t('pitchTerms'));
    element(terms,'p',t('pitchDefinitions'));
    if (showBarks) element(explanation,'p',t('pitchLena')+' '+t('pitchBot'));
  }
  if (m.pitchExplained) plain(pState.explainedNow);
  else if (m.jargonFog && !m.jargonCleared && S.hoursLeft >= 2) {
    button(explanation,'pitch-explain',t('pitchExplain'),() => {
      step({id:'wait-what',target:'plain'});
      price.textContent = forecast(id)?.text;
      pState.explainedNow = true;
      plain(true);
    });
  }
  if (m.pitchCleared) element(body,'strong',t('pitchRestore')+' · +22k');
  const question = element(body,'section');
  const next = element(body,'section');
  element(question,'p',t('pitchRequest'));
  submit.disabled = true;
  submit.textContent = t('pitchDraft');
  const pilotBtn = button(question,'pitch-pilot','',() => check('pilot', false));
  element(pilotBtn,'span',t('pitchLimited'));
  element(pilotBtn,'small',t('pitchLimitedTradeoff')).className = 'choice-tradeoff';
  const allBtn = button(question,'pitch-all','',() => check('all', true));
  element(allBtn,'span',t('pitchEveryone'));
  element(allBtn,'small',t('pitchEveryoneTradeoff')).className = 'choice-tradeoff';
  function check(proposal, showProofNote = false) {
    pState.proposal = proposal;
    pState.showProofNote = showProofNote;
    pilotBtn.setAttribute('aria-pressed', String(proposal === 'pilot'));
    allBtn.setAttribute('aria-pressed', String(proposal === 'all'));
    next.replaceChildren();
    if (showProofNote) element(next,'p',t('pitchProve'));
    element(next,'p',t('pitchBase'));
    const chosen = options.find((x) => x.proposal === proposal) || { target: proposal, proposal, buyers: 125 };
    const { buyers, revenue } = pitchDraft(chosen);
    const result = element(next, 'output');
    result.textContent = t('pitchCalc', { buyers, revenue: formatNumber(activeLocale(), revenue) });
    element(next,'p',t('pitchEvidence'));
    element(next,'strong',t('pitchHow'));
    const isSignups = pState.metric === 'signups';
    const reaction = element(next,'p',t(isSignups ? 'pitchNo' : 'pitchTable'));
    const signupsBtn = button(next,'pitch-signups',t('pitchCount'),() => {
      pState.metric = 'signups';
      signupsBtn.setAttribute('aria-pressed','true');
      controlBtn.setAttribute('aria-pressed','false');
      reaction.textContent = t('pitchNo');
    });
    const controlBtn = button(next,'pitch-control',t('pitchControl'),() => {
      pState.metric = 'control';
      signupsBtn.setAttribute('aria-pressed','false');
      controlBtn.setAttribute('aria-pressed','true');
      reaction.textContent = t('pitchTable');
    });
    signupsBtn.setAttribute('aria-pressed',String(isSignups));
    controlBtn.setAttribute('aria-pressed',String(!isSignups));
    submit.disabled = false;
    submit.onclick = () => confirm(chosen.target);
  }
  if (pState.proposal && options.some((x) => x.proposal === pState.proposal)) {
    check(pState.proposal, pState.showProofNote);
  }
}

// All four analytics cards use the same clock and Stack forecast as the hand.
function analyticsWorkshop(ui) {
  const {id,title,body,t,submit} = ui;
  body.className = 'analytics';
  body.dataset.card = id;
  title.textContent = {questionnaire:'/to-questionnaire',wizard:'/wizard',grill:'/grill-with-docs',handoff:'/handoff'}[id];
  element(title,'small',id==='wizard' ? t('wizardTitle') : 'ANALYTICS-108');
  const cost=cardBudget(ui);
  if (id==='questionnaire') questionnaire(ui);
  else if (id==='wizard') wizard(ui);
  else if (id==='grill') compareChurn(ui,cost);
  else {
    const packet = element(body,'div');
    packet.className = 'packet';
    const denis = element(packet,'img');
    denis.alt = '';
    denis.src = 'assets/characters/denis-respect.webp';
    element(packet,'strong','✓ '+t('churnReady',{n:cost.nextK}));
    const list = element(body,'ul');
    for (const key of reportParts) element(list,'li',t('send_'+key));
    element(body,'p',t('churnExclude'));
    submit.textContent = t('churnDenis');
  }
}

function questionnaire(ui) {
  const {t,body,submit,confirm,sharedState} = ui;
  const qState = sharedState?.questionnaire || { selected: 'irina', checked: null };
  if (!qState.checked) {
    qState.checked = Object.fromEntries(churnQuestions.map((k) => [k, true]));
  }
  element(body,'strong',t('surveyGoal'));
  const recipients = element(body,'div',null,'survey-owner');
  recipients.className = 'analytics-choices';
  recipients.setAttribute('role','group');
  recipients.setAttribute('aria-label',t('kitTo'));
  let selected = qState.selected || 'irina';
  for (const [id,name,tradeoffKey] of [
    ['irina','surveyName','surveyTradeoff_irina'],
    ['quick','surveyQuickName','surveyTradeoff_brief'],
    ['denis','speaker_denis','surveyTradeoff_denis'],
  ]) {
    const choice = button(recipients,'survey-'+id,'',()=>{
      selected = id;
      qState.selected = id;
      for (const other of recipients.children) other.setAttribute('aria-pressed',String(other===choice));
      update();
    });
    choice.setAttribute('aria-pressed',String(id === selected));
    element(choice,'b',t(name)[0]).setAttribute('aria-hidden','true');
    element(choice,'span',t(name));
    element(choice,'small',t(tradeoffKey)).className = 'choice-tradeoff';
  }
  const draft = element(body,'details');
  const summary = element(draft,'summary');
  const count = element(summary,'b');
  element(summary,'code','to-questionnaire.md');
  const questions = churnQuestions.map(key=>{
    const input = checkbox(draft,'ask-'+key,t('survey_'+key));
    input.checked = Object.hasOwn(qState.checked, key) ? Boolean(qState.checked[key]) : true;
    input.onchange = () => {
      qState.checked[key] = input.checked;
      update();
    };
    return input;
  });
  const feedback = element(body,'output');
  function resolveTarget() {
    if (selected === 'denis') return 'denis';
    if (selected === 'quick') return 'irina-brief';
    return questions.some(q=>!q.checked) ? 'irina-brief' : 'irina';
  }
  function update() {
    const missing = questions.filter(q=>!q.checked);
    const activeTarget = resolveTarget();
    cardBudget(ui, activeTarget);
    count.textContent = t('surveyReview')+' '+(questions.length-missing.length)+'/'+questions.length;
    submit.disabled = false;
    submit.textContent = t(activeTarget === 'irina' ? 'surveySend' : activeTarget === 'denis' ? 'surveySendDenis' : 'surveySendBrief');
    submit.onclick = () => confirm(activeTarget);
    feedback.dataset.error = String(activeTarget !== 'irina');
    feedback.textContent = activeTarget === 'denis'
      ? t('surveyAnswerDenis')
      : activeTarget === 'irina-brief'
        ? t('surveyAnswerBrief')
        : t('surveyDelay');
  }
  update();
}

function wizard({t,body,submit}) {
  element(body,'strong',t('wizardDemo'));
  element(body,'p',t('wizardPrivate'));
  element(body,'strong',t('wizardScope'));
  element(body,'p',t('wizardScopeNote'));
  // Single-screen scope confirmation: the bot-back Office Scene plays once via #scene-modal after submit.
  submit.textContent = t('wizardAllow');
  submit.hidden = false;
  submit.disabled = false;
}

function renderBudget(price,t,contextK,cost) {
  const hours = value => t('planHours',{n:value});
  price.replaceChildren();
  price.className = 'build-budget';
  for (const [key,value] of [['planCost',hours(cost.hours)],['projectStack',contextK+'k → '+cost.nextK+'k'],['planLeft',hours(cost.hoursAfter)]]) {
    const stat = element(price,'span',t(key));
    element(stat,'b',value);
  }
}

function buildPlan({S,id,title,body,price,t,options,forecast,submit,confirm,check,actions,sharedState}) {
  const graph = S.mission.graph;
  const automatic = id === 'implement-spec';
  const checking = id === 'subagent';
  const initialTarget = options.some((o) => o.target === sharedState?.buildTarget)
    ? sharedState.buildTarget
    : options[0].target;
  const plan = schedule(graph,true);
  const merged = new Set(graph.jobs.map(job=>job.ticket));
  const remaining = graph.nodes.length - merged.size;
  const {forecast:cost} = actions.find(action=>action.id===id);
  const hours = value => t('planHours',{n:value});
  title.textContent = checking ? t('projectContracts') : '/'+id;
  element(title,'small',automatic ? graph.branch : checking ? 'SPEC.md' : t('graphCurrent'));
  // A column is a dependency level, not the worker's finish or merge order.
  const flow = element(body,'ol');
  flow.className = 'build-flow';
  const levels = new Map();
  const lanes = [];
  for (const node of graph.nodes) {
    const level = Math.max(0,...node.needs.map(dep=>levels.get(dep)+1));
    levels.set(node.id,level);
    const lane = lanes[level] ??= element(flow,'li');
    const needs = node.needs.filter(dep=>!merged.has(dep));
    const done = merged.has(node.id);
    const item = element(lane,'article');
    item.className = done ? 'done' : needs.length ? 'waiting' : 'ready';
    if (id==='implement' && options.length>1 && options.some(o=>o.target===node.id)) {
      button(item,'build-'+node.id,node.id,()=>select(node.id));
    } else element(item,'code',node.id);
    element(item,'b',t(node.label));
    element(item,'small',done ? '✓ '+t('planMerged') : needs.length
      ? t('graphWait')+' '+needs.join(' + ') : '▶ '+t('graphReady'));
  }
  if (automatic && options.length>1) {
    const tie = element(body,'fieldset');
    element(tie,'legend',t('graphTie'));
    for (const option of options) {
      const label = element(tie,'label');
      const input = element(label,'input',null,'merge-'+option.target);
      input.type = 'radio';
      input.name = 'tie';
      input.checked = option.target === initialTarget;
      input.onchange = ()=>select(option.target);
      label.append(option.target);
    }
  }
  const extra = element(body,'details');
  extra.className = 'build-extra';
  element(extra,'summary',t('planDetails'));
  if (plan.integrationHours) {
    element(extra,'p',t('graphCosts',{manual:remaining,auto:plan.workHours,extra:plan.integrationHours,remaining:S.hoursLeft}));
  } else if (remaining>1) {
    body.insertBefore(element(body,'p',t('planSerial',{time:hours(plan.hours)})),extra);
  }
  const warn = text => {
    const row = element(body,'p',text);
    row.className = 'plan-warning';
    extra.before(row);
  };
  if (check) {
    const pair = check.targets[0].tickets.join(' + ');
    const {followUp,hours:checkHours} = check.forecast;
    const baseSpecForecast = actions.find(a=>a.id==='implement-spec').forecast;
    warn(pair+' · '+t('planConflict',{from:baseSpecForecast.reviewRisk,to:followUp.reviewRisk}));
    if (followUp.deadlineRisk > 0) {
      warn(t('planDeadlineRiskWarn',{
        risk:followUp.deadlineRisk,
        worst:hours(checkHours+followUp.hours+followUp.rework),
        left:hours(S.hoursLeft),
      }));
    }
    const expected = checkHours + followUp.hours + followUp.reviewRisk * followUp.rework / 100;
    element(extra,'p',t('graphRisk'));
    element(extra,'p',followUp.nextK<=145 ? t('contractAverage',{expected,worst:checkHours+followUp.hours+followUp.rework}) : t('forecastTornadoWarn'));
    if (!checking) element(extra,'p',t('projectContracts')+' · '+forecast('subagent').text);
  }
  const preview = forecast(id);
  if (preview.lossWarning) warn(preview.lossWarning);
  if (cost.requirements.length || cost.inputs.length) warn(preview.text);
  const rework = cost.conditionalRework ?? cost.rework;
  if (rework) {
    if (cost.deadlineRisk > 0) {
      warn(t('planDeadlineRiskWarn',{
        risk:cost.deadlineRisk,
        worst:hours(cost.hours+rework),
        left:hours(S.hoursLeft),
      }));
    } else {
      const message = t('planRework',{time:hours(cost.hours+rework),left:hours(cost.hoursAfter-rework)});
      warn((cost.reviewRisk ? t('planReviewSafeDeadline',{risk:cost.reviewRisk})+' · ' : '')+message);
    }
  }
  for (const cmd of ['implement','implement-spec']) {
    const offer = actions.find(a=>a.id===cmd);
    if (!offer) continue;
    const possible = offer.forecast.conditionalRework ?? offer.forecast.rework;
    if (cmd!==id) element(extra,'p','/'+cmd+' · '+forecast(cmd).text);
    if (cmd==='implement-spec' && check && possible)
      element(extra,'p',t('contractImmediate',{success:offer.hours,failure:offer.hours+possible}));
  }
  for (const node of graph.nodes.filter(n=>n.source)) {
    const record=S.project.materials.find(x=>x.id===node.source);
    element(extra,'p',node.id+' · '+(record ? t(record.detailKey,record.params)+' v'+record.version : t('relMissing')));
  }
  element(extra,'p',t('graphRun'));
  if (automatic) element(extra,'p',t('graphFresh'));
  renderBudget(price,t,S.contextK,cost);
  function select(target) {
    if (sharedState) sharedState.buildTarget = target;
    if (automatic) {
      for (const code of extra.querySelectorAll('code')) code.remove();
      for (const job of schedule(graph,true,target).jobs) {
        element(extra,'code',job.start+'–'+job.end+' · '+job.directory+' ← '+job.base);
      }
    }
    for (const choice of flow.querySelectorAll('button')) choice.setAttribute('aria-pressed',String(choice.id==='build-'+target));
    submit.textContent = automatic ? t('graphTitle') : t('graphNext')+' · '+target;
    submit.onclick = ()=>confirm(target);
  }
  if (checking) submit.textContent = t('projectContracts');
  else select(initialTarget);
}

export function integrationResult(view, stage, t, escape) {
  const pr = view.project?.materials.findLast(item=>item.stage===stage && ['PR','branch'].includes(item.name) && item.jobs);
  if (!pr) return '';
  const jobs = pr.jobs.map(job=>'<li>'+escape(jobLine(job,t))+'</li>').join('');
  const lines = view.project.scenes.find(scene=>scene.stage===stage && ['cart-order','receipt-fixed','receipt-saved','receipt-zeros'].includes(scene.id))?.lines || [];
  return '<section class="graph-result"><strong>'+escape(t('graphAccepted'))+'</strong><ol>'+jobs+
    '</ol><p>✓ '+escape(pr.detail)+' · /code-review · '+escape(pr.label)+'</p>'+
    lines.map(line=>'<p><strong>'+escape(line.speaker)+'</strong> — '+escape(line.text)+'</p>').join('')+'</section>';
}

export function jobLine(job,t) {
  return job.start+'–'+job.end+' · '+job.ticket+' · '+(job.fresh ? '0k · '+job.directory : t('graphCurrent'))+
    ' · '+job.base+' → '+job.destination+' · ✓ /tdd'+(job.unlocked.length ? ' · '+t('graphReady')+' → '+job.unlocked.join(' + ') : '');
}

function refundTerms({S,t,title,body,options,submit,confirm,forecast,sharedState}) {
  title.textContent = t('amountQuestion');
  const source = S.mission.sources[0];
  const read = S.stack.find(b=>matchesSource(b,source));
  if (read) {
    element(body,'strong',t(source.findingKey));
  } else {
    element(body,'strong',t('projectArchive')+' · '+source.tokensK+'k');
    element(body,'p',t('archiveDirect')+' · '+forecast('grill').text);
    const alternative = forecast('subagent');
    if (alternative) element(body,'p',t('projectHelper')+' · '+alternative.text);
  }
  let choice = options.some((o) => o.target === sharedState?.refundChoice)
    ? sharedState.refundChoice
    : options[0].target;
  for (const option of options) {
    const label = element(body,'label');
    const input = element(label,'input',null,'amount-'+option.target);
    input.type = 'radio';
    input.name = 'convertAt';
    input.checked = choice===option.target;
    input.onchange = ()=>{
      choice = option.target;
      if (sharedState) sharedState.refundChoice = option.target;
    };
    label.append(t(option.key));
  }
  submit.textContent = t('amountAgree');
  submit.onclick = ()=>confirm(choice);
}

export function guestConsole(parent,access,t,attempt,churn) {
  const box = element(parent,'details');
  box.className = 'guest-console';
  const heading = element(box,'summary');
  heading.className = 'guest-heading';
  const portrait = element(heading,'img');
  portrait.src = 'assets/characters/denis-cocky.webp';
  portrait.alt = t('speaker_denis');
  const intro = element(heading,'div');
  element(intro,'b','AUTH-42 · '+t('authOpen'));
  element(intro,'span',t(churn ? 'authTryReport' : 'authTry'));
  const cta = element(heading,'em',t('authOpenCta'));
  cta.className = 'guest-cta';

  box.ontoggle = () => {
    if (box.open) box.scrollIntoView({block:'nearest'});
  };
  const roles = element(box,'div');
  roles.className = 'guest-roles';
  roles.setAttribute('role','group');
  roles.setAttribute('aria-label',t('authHome'));
  element(roles,'span',t('authHome'));
  const projects = {A:'staff',B:'guest',C:'outsider'};
  const discounts = {A:20,B:20};
  for (const role of ['guest','staff','admin']) {
    const choice = button(roles,null,t('auth_'+role),()=>{
      projects.A = role;
      refresh();
    });
    choice.dataset.role = role;
  }

  const table = element(box,'table');
  table.setAttribute('aria-label',t('authProject'));
  const head = element(element(table,'thead'),'tr');
  element(head,'th',t('authProject')).scope = 'col';
  const columns = Object.keys(projects);
  const names = {};
  for (const project of columns) {
    const col = element(head,'th');
    col.scope = 'col';
    element(col,'b',project);
    names[project] = element(col,'span');
  }
  const body = element(table,'tbody');
  const cells = [];
  for (const op of Object.keys(access.rights.admin)) {
    const row = element(body,'tr');
    element(row,'th',t('authAction_'+op)).scope = 'row';
    for (const project of columns) {
      const cell = button(element(row,'td'),null,'',()=>tryAction(cell,project,op));
      cell.dataset.project = project;
      cell.dataset.op = op;
      // Locks are playable too. The mark describes the permission, not button availability.
      cell.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 12 5 5L20 6"/><g><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></g></svg>';
      cells.push(cell);
    }
  }
  const output = element(box,'output');

  function refresh() {
    for (const btn of roles.querySelectorAll('button')) {
      btn.setAttribute('aria-pressed',String(btn.dataset.role===projects.A));
    }
    for (const project of columns) names[project].textContent = t('auth_'+projects[project]);
    for (const cell of cells) {
      const {project,op} = cell.dataset;
      const role = projects[project];
      const allowed = access.rights[role][op];
      cell.dataset.access = allowed ? 'allowed' : 'denied';
      cell.removeAttribute('aria-current');
      cell.setAttribute('aria-label',[project,t('auth_'+role),t('authAction_'+op),t(allowed?'authAllowed':'authDenied')].join(' · '));
    }
    output.dataset.access = 'idle';
    output.textContent = t('authPick');
  }

  function tryAction(cell,project,op) {
    const role = projects[project];
    const allowed = access.rights[role][op];
    for (const other of cells) other.removeAttribute('aria-current');
    cell.setAttribute('aria-current','true');
    output.dataset.access = cell.dataset.access;
    output.replaceChildren();
    element(output,'strong',project+' · '+t('auth_'+role)+' · '+t('authAction_'+op));
    if (!allowed) {
      const reason = role==='outsider' ? 'authNoProject' : {
        launch:'auth_experiments',discount:'auth_coupons',customers:'authNoCustomers',
      }[op];
      element(output,'span',t('authDenied')+'. '+t(reason));
      if (role==='guest' && op==='discount' && attempt()) {
        const lines = element(output,'div');
        lines.className = 'result-dialogue';
        for (const key of ['auth99','authWhy','authInterest']) element(lines,'p',t(key));
      }
    } else {
      if (op==='discount') discounts[project] = 99;
      const value = ['discount','settings'].includes(op) ? 'SAVE200 · '+discounts[project]+'%' :
        op==='report' ? t('authDemo') : op==='launch' ? t('authLaunch') : t('authCustomers');
      element(output,'span',t('authAllowed')+' · '+value);
      if (op==='report' && churn) {
        const details = element(output,'details');
        if (churn.rotated) {
          element(details,'summary',t(churn.titleKey));
          element(details,'p',t(churn.detailKey));
        } else {
          element(details,'summary',t('churnNumbers',churn));
          element(details,'p',t(churn.disputed ? 'churnNewFormula' : 'churnFormula'));
        }
      }
    }
    output.scrollIntoView({block:'nearest'});
  }
  refresh();
  return box;
}

function routeTile(lane,node,t,choose) {
  const tile = element(lane,'li');
  tile.dataset.state = node.state;
  tile.dataset.node = node.id || 'fog';
  const mark = {answered:'✓',open:'?',blocked:'⊘',fog:'☁'}[node.state];
  if (node.action) {
    const pick = button(tile,'route-'+node.id,'',()=>choose(node.action,true));
    element(pick,'small',mark+' '+t('bill_open'));
    element(pick,'span',node.title);
  } else if (node.answer) {
    const info = element(tile,'details');
    element(info,'summary',mark+' '+node.title);
    element(info,'p',node.answer);
  } else {
    const hint=node.state==='fog' ? (node.requires.length===2?'routeBoth':'bill_fog') : 'bill_blocked';
    element(tile,'small',mark+' '+t(hint));
    element(tile,'span',node.title);
  }
}

function billingLanes(map,nodes,t,choose) {
  const root = element(map,'details');
  element(root,'summary','✓ '+t('billQ_audit'));
  element(root,'p',t('billAudit'));
  // Group descendants by the first question after the audit.
  const lanes = new Map();
  for (const node of nodes) {
    if (node.id==='audit' || node.state==='deferred') continue;
    const parent = node.requires[0];
    const lane = parent==='audit' ? element(map,'ol') : lanes.get(parent);
    if (node.id) lanes.set(node.id,lane);
    routeTile(lane,node,t,choose);
  }
  const later = element(map,'details');
  element(later,'summary','↗ '+t('bill_deferred'));
  for (const node of nodes.filter(x=>x.state==='deferred')) element(later,'p',node.title);
}

// The final decision joins two branches. Prior work is evidence, never
// an extra prerequisite when the player starts directly at RELEASE-100.
function releaseLanes(map,nodes,t,choose) {
  const inputs=element(map,'ol');
  inputs.className='route-inputs';
  const forks=element(map,'ol');
  forks.className='route-forks';
  const join=element(map,'ol');
  join.className='route-join';
  for (const node of nodes) {
    const lane=node.requires.length===0 ? inputs : node.requires.length===1 ? forks : join;
    routeTile(lane,node,t,choose);
  }
}

// Keep one native dialog while each paid answer still goes through G.step.
// A file click opens the graph without selecting or charging for a move.
export function openWayfinderMap(S,t,step,forecast,legalActions,onSwitchLocale) {
  if (document.querySelector('dialog#workshop[open]')) return;
  const {dialog,title,body,cancelBtn,localeBtn} = makeWorkshop(t,'wayfinder','wayfinder',onSwitchLocale);
  const price = element(dialog,'p');
  const submit = button(dialog,'workshop-submit','',null);
  const sharedState = { wayfinder: { selectedAction: null, last: null, selectedTarget: null } };
  const refresh = wayfinderMap({S,t,step,forecast,legalActions,dialog,title,body,price,submit,sharedState});
  dialog._refreshLocale = () => {
    if (!dialog.open) return;
    const focusId = document.activeElement && dialog.contains(document.activeElement) ? document.activeElement.id : '';
    const snap = captureBodyUiState(body);
    cancelBtn.textContent = t('workshopCancel');
    syncWorkshopLocaleBtn(localeBtn, t);
    refresh();
    restoreBodyUiState(body, snap);
    if (focusId) {
      const targetFocus = dialog.querySelector(`#${CSS.escape(focusId)}`);
      if (targetFocus && !targetFocus.disabled && !targetFocus.hidden) targetFocus.focus({ preventScroll: true });
    }
  };
  dialog.showModal();
}

// Only the current preview is local. Reopening uses the saved question graph.
function wayfinderMap({S,id,dialog,title,body,price,submit,t,step,forecast,legalActions,sharedState}) {
  const wfState = sharedState?.wayfinder || { selectedAction: id || null, last: null, selectedTarget: null };
  dialog.classList.add('migration');
  body.id = 'route-board';
  const map = element(body,'section',null,'migration-map');
  const release = S.mission.release;
  if (release) map.className='release-map';
  const panel = element(body,'section',null,'route-choice');
  panel.tabIndex = -1;
  const close = dialog.querySelector('#workshop-cancel');
  let actions;
  function draw(selected,last,{silentFocus = false} = {}) {
    actions = legalActions();
    wfState.last = last ?? null;
    const m = S.mission;
    const nodes = release ? releaseMapView(S,t).nodes : billingView(m,t).nodes;
    const mapped = release?.map || m.billing?.map;
    const done = nodes.filter(x=>x.state==='answered').length;
    const open = nodes.filter(x=>x.action);
    title.textContent = (release?'RELEASE-100':'BILLING-70')+' · /wayfinder';
    const progress=m.wayfound ? t('routeComplete') : t('routeProgress',{done,n:open.length});
    element(title,'small',mapped ? progress : t('billQ_audit'));
    close.textContent = t(mapped ? 'closeBtn' : 'workshopCancel');
    map.replaceChildren();
    if (!mapped) {
      const intro = element(map,'article');
      element(intro,'strong',t('billBrief'));
      element(intro,'p',t('billSource'));
    } else {
      if (release) {
        releaseLanes(map,nodes,t,choose);
        if (release.scope && actions.some(a=>a.id==='wayfinder_pick_audience')) {
          button(map,'route-revise',t('routeRevise'),()=>choose('wayfinder_pick_audience',true));
        }
      } else billingLanes(map,nodes,t,choose);
      if (S.contextK && actions.some(a=>a.id==='clear')) {
        button(map,'route-clear','/clear · '+S.contextK+'k → 0k',()=>choose('clear',true));
      }
    }
    if (!selected && m.wayfound && actions.some(a=>a.id==='to-spec')) selected='to-spec';
    if (selected && actions.some(a=>a.id===selected)) choose(selected,false);
    else {
      wfState.selectedAction = null;
      wfState.selectedTarget = null;
      panel.replaceChildren();
      if (last && last!=='audience') {
        element(panel,'strong',last==='clear'?t('billRestore'):nodes.find(node=>node.id===last)?.answer);
        if (last==='scope' && m.billing.history==='recent') {
          const aside = element(panel,'aside');
          aside.className = 'billing-roll';
          for (const key of ['billFive','billRoll','billBack']) element(aside,'p',t(key));
        }
      }
      if (release && m.wayfound) {
        element(panel,'strong',t('relPlanning'));
        element(panel,'p',t('relScope_'+release.scope));
      } else {
        if (release && !last) element(panel,'strong',t('relPlanning'));
        if (!release || (!last && open.length===2)) element(panel,'p',t(release?'routeExplore':'billExplore'));
        if (release && !last && S.project.pilot?.board==='limited') element(panel,'p',t('pitchApproved')).className='route-board-note';
      }
      price.className='route-resources';
      price.textContent=t('planHours',{n:S.hoursLeft})+' · '+t('projectStack')+' '+S.contextK+'k';
      submit.hidden=true;
    }
    if (dialog.open && !silentFocus) {
      body.scrollTop=0;
      (map.querySelector('button') || panel).focus({preventScroll:true});
    }
  }

  function choose(action,focus) {
    const offer = actions.find(a=>a.id===action);
    if (!offer) return;
    if (wfState.selectedAction !== action) {
      wfState.selectedAction = action;
      wfState.selectedTarget = null;
    }
    const name = action.replace('wayfinder_pick_','');
    for (const btn of map.querySelectorAll('button')) btn.setAttribute('aria-pressed',String(btn.id==='route-'+name || (name==='audience' && btn.id==='route-revise')));
    panel.replaceChildren();
    submit.hidden=false;
    submit.disabled=false;
    const cost=offer.forecast;
    renderBudget(price,t,S.contextK,cost);
    const preview=forecast(action);
    const savedValid = Boolean(wfState.selectedTarget && offer.targets?.some(o=>o.target===wfState.selectedTarget));
    let target=savedValid ? wfState.selectedTarget : offer.targets?.[0]?.target;
    submit.textContent=t('routeConfirm');
    if (action==='wayfinder') {
      element(panel,'strong',t('billGoal'));
      submit.textContent=t('billQ_audit');
    } else if (action==='clear') {
      element(panel,'strong',t('billRestore'));
      element(panel,'p',preview.lossWarning);
      submit.textContent='/clear';
    } else if (release && action==='to-spec') {
      releaseSpec(panel,release,t);
      submit.textContent='/to-spec · SPEC.md';
    } else if (release) {
      element(panel,'strong',t('relQ_'+name));
      if (name==='audience') {
        element(panel,'p',t('relThreshold'));
        if (release.permissions.warning==='unconfirmed') element(panel,'p',t('relAnswer_draft')).className='plan-warning';
        const labels={demo:'routeScope_demo',pilot:'routeScope_pilot',expand:'routeScope_expand'};
        const chosenOpt = savedValid ? offer.targets.find(o=>o.target===wfState.selectedTarget) : null;
        for (const option of offer.targets) {
          const input=checkbox(panel,'rel-'+option.target,t(labels[option.target]),'radio');
          input.name='audience';
          input.checked = Boolean(chosenOpt && chosenOpt.target === option.target);
          input.onchange=()=>{
            target=option.target;
            wfState.selectedTarget=option.target;
            effect.textContent=t(option.key);
            submit.disabled=false;
          };
        }
        submit.disabled=!chosenOpt;
        const effect=element(panel,'p',chosenOpt ? t(chosenOpt.key) : '');
        const rules=element(panel,'details');
        element(rules,'summary',t('routeGate'));
        for (const key of ['relGate','relMonitor']) element(rules,'p',t(key));
      } else if (name==='visibility') {
        element(panel,'p',t('relVisibility'));
        const policy=S.project.access?.policy;
        element(panel,'b',t(!policy?'relMissing':policy==='local'?'relLocal':'relShared'));
      } else {
        element(panel,'p',t('relDenisExtra'));
        element(panel,'p',t('relConfirm'));
      }
    } else if (action==='to-spec') {
      element(panel,'strong',t('billReady'));
      element(panel,'p',t(S.mission.billing.answers.scope.answerKey));
      element(panel,'p',t('billDeferred'));
      submit.textContent='/to-spec · SPEC.md';
    } else {
      element(panel,'strong',t('billQ_'+name));
      if (name==='lag') {
        element(panel,'p',t('billLagQuestion'));
        submit.disabled=false;
        const answers=element(panel,'div');
        answers.className='workshop-choice-group';
        const lagResultKey = { instant: 'billA_instant', quarter: 'billA_quarter', daily: 'billA_daily' };
        const feedback=element(panel,'output',t(lagResultKey[target] || 'billA_quarter'));
        const refreshLagForecast = (choiceTarget) => {
          const tCost = campaignForecast(S, action, choiceTarget);
          renderBudget(price, t, S.contextK, tCost);
          for (const oldWarn of panel.querySelectorAll('.plan-warning')) oldWarn.remove();
          const tPrev = forecast(action, choiceTarget);
          if (tPrev && (tPrev.lossWarning || tPrev.zone === 'risk')) {
            element(panel, 'p', tPrev.lossWarning || t('zoneRisk')).className = 'plan-warning';
          }
        };
        for (const [key,choiceTarget,tradeoffKey,result] of [
          ['billInstant','instant','billInstantTradeoff','billA_instant'],
          ['billQuarter','quarter','billQuarterTradeoff','billA_quarter'],
          ['billDaily','daily','billDailyTradeoff','billA_daily'],
        ]) {
          const choice=button(answers,key,'',()=>{
            target=choiceTarget;
            wfState.selectedTarget=choiceTarget;
            for (const other of answers.children) other.setAttribute('aria-pressed',String(other===choice));
            feedback.textContent=t(result);
            refreshLagForecast(choiceTarget);
          });
          element(choice,'span',t(key));
          element(choice,'small',t(tradeoffKey)).className='choice-tradeoff';
          choice.setAttribute('aria-pressed',String(choiceTarget===target));
        }
        if (savedValid) refreshLagForecast(target);
      } else if (offer.targets.length>1) {
        if (name==='scope') element(panel,'p',t('billScope'));
        submit.disabled=!savedValid;
        for (const option of offer.targets) {
          const syncTradeoff = { poll: 'billSyncTradeoff_poll', stream: 'billSyncTradeoff_stream' };
          const scopeTradeoff = { recent: 'billScopeTradeoff_recent', archive: 'billScopeTradeoff_archive' };
          const tradeoffKey = name === 'sync' ? syncTradeoff[option.target] : (name === 'scope' ? scopeTradeoff[option.target] : null);
          const suffix = tradeoffKey ? ' · ' + t(tradeoffKey) : '';
          const input=checkbox(panel,'bill-'+option.target,t('billA_'+option.target)+suffix,'radio');
          input.name='billing';
          input.checked = Boolean(savedValid && option.target === target);
          input.onchange=()=>{target=option.target; wfState.selectedTarget=option.target; submit.disabled=false;};
        }
      } else {
        if (name==='isolation') element(panel,'p',t('billAccess'));
        element(panel,'p',t('billA_'+target));
      }
    }
    if (cost.inputs.length) element(panel,'small',t('billRead')+' · +'+cost.inputs[0].tokensK+'k');
    if (action!=='clear' && !panel.querySelector('.plan-warning') && (preview.lossWarning || preview.zone==='risk')) {
      element(panel,'p',preview.lossWarning || t('zoneRisk')).className='plan-warning';
    }
    if (focus) {
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:'nearest'});
    }
    submit.onclick=()=>{
      if (action==='to-spec') {
        dialog.close('commit');
        dialog.remove();
        step({id:action,target});
        return;
      }
      step({id:action,target});
      if (!S.ok || (!S.mission.billing && !S.mission.release) || !legalActions().length) return dialog.close('commit');
      wfState.selectedAction = null;
      wfState.selectedTarget = null;
      draw(null,action==='wayfinder'?'audit':name);
    };
  }
  draw(wfState.selectedAction || id, wfState.last, { silentFocus: true });
  return () => draw(wfState.selectedAction, wfState.last, { silentFocus: true });
}

function compareChurn(ui,cost) {
  const {S,t,body,submit,confirm,sharedState} = ui;
  const answer = S.project.materials.find(item=>item.id===S.mission.questionnaire.answer);
  const {base,cancelled,restored,newCustomers} = answer.example;
  const lost = cancelled-restored;
  const loc = activeLocale();
  const number = n => formatNumber(loc, n);
  element(body,'strong',t('churnQuestion'));
  element(body,'p',t('churnRule'));
  const facts = element(body,'dl');
  for (const [key,value] of [['churnStart',base],['churnCancelled',cancelled],['churnRestored',restored],['churnJoined',newCustomers]]) {
    const fact = element(facts,'div');
    element(fact,'dt',t(key));
    element(fact,'dd',number(value));
  }
  const choices = element(body,'div');
  choices.className = 'analytics-choices';
  const resultByKey = { gross: 'churnGross', cohort: 'churnCorrect', new: 'churnNew' };
  let selected = (sharedState && Object.hasOwn(resultByKey, sharedState.churnSelected))
    ? sharedState.churnSelected
    : 'cohort';
  const feedback = element(body,'output',t(resultByKey[selected]));
  feedback.dataset.error = String(selected !== 'cohort');
  facts.dataset.choice = selected;
  submit.disabled = false;
  submit.textContent = t('churnWrite');
  submit.onclick = () => confirm(selected);
  if (sharedState && Object.hasOwn(resultByKey, sharedState.churnSelected)) cardBudget(ui, selected);
  for (const [key,n,d,result,tradeoffKey] of [
    ['gross',cancelled,base,'churnGross','churnTradeoff_gross'],
    ['cohort',lost,base,'churnCorrect','churnTradeoff_cohort'],
    ['new',lost,base+newCustomers,'churnNew','churnTradeoff_new'],
  ]) {
    const option = button(choices,'churn-'+key,'',()=>{
      selected = key;
      if (sharedState) sharedState.churnSelected = key;
      for (const other of choices.children) other.setAttribute('aria-pressed',String(other===option));
      facts.dataset.choice = key;
      feedback.textContent = t(result);
      feedback.dataset.error = String(key!=='cohort');
      cardBudget(ui, selected);
    });
    option.setAttribute('aria-pressed',String(key===selected));
    const percent = (100*n/d).toLocaleString(document.documentElement.lang,{maximumFractionDigits:2});
    element(option,'b',(key==='new' ? '≈ ' : '')+percent+'%');
    element(option,'span',number(n)+' / '+number(d));
    element(option,'small',t(tradeoffKey)).className = 'choice-tradeoff';
  }
  const reference = element(body,'details');
  const input = cost.inputs.find(item=>item.materialId===answer.id);
  element(reference,'summary',input ? t('churnIncluded',{n:input.tokensK}) : t('surveyIrina'));
  element(reference,'p',t(answer.detailKey));
}

function releaseSpec(body,r,t) {
  element(body,'strong',t('relScope_'+r.scope));
  if (r.affected.length) element(body,'p',t('relRights'));
  const details=element(body,'details');
  element(details,'summary',t('routeSpec'));
  for (const key of ['relFacts','relSpec','relVisibility']) element(details,'p',t(key));
  if (r.scope!=='demo') element(details,'p',t('relMonitor'));
}

function releaseChoice({S,id,title,body,price,t,submit,confirm,options,forecast,sharedState}) {
  title.textContent='RELEASE-100 · '+t('relPlanning');
  const r=S.mission.release;
  if (id==='begin-demo') {
    title.textContent=t('relMeeting');
    const release=r.savedDemo?.release || r;
    demoRoute(body,release,t);
    for (const issue of release.candidate.blockers) element(body,'output',t('relBlock_'+issue));
    const details=element(body,'details');
    element(details,'summary',t('demoWhy'));
    releaseResult(details,release,S.project.materials,t);
    submit.textContent=t(r.savedDemo?'demoResume':'act_begin-demo_ru');
    return;
  }
  if (id==='wizard') {
    element(body,'strong',t('relGrantAsk'));
    element(body,'p',t('rel_8'));
    element(body,'output','payments:confirm · payments:refund');
    submit.textContent=t('relGrantAsk');
    return;
  }
  const relState = sharedState?.release || { selected: options?.[0]?.target || 'full-flow', trialStep: 'confirm', previewKey: null };
  let selected = options?.some((o) => o.target === relState.selected)
    ? relState.selected
    : (options?.[0]?.target || 'full-flow');
  element(body,'p',t('relDenisExtra'));
  element(body,'strong',t('relConfirm'));
  submit.textContent=t('routeConfirm');
  submit.disabled=false;
  submit.onclick=()=>confirm(selected);
  element(body,'p',`WELCOME100 → SAVE200 · ${formatRub(activeLocale(), 900)} → ${formatRub(activeLocale(), 800)}`);
  const modeGroup=element(body,'div');
  modeGroup.className='workshop-choice-group';
  const defaultPreviewKey = selected === 'short-path' ? 'relShort' : 'relPaid';
  const output=element(body,'output',t(relState.previewKey || defaultPreviewKey));
  for (const [choiceTarget,labelKey,tradeoffKey,previewKey] of [
    ['full-flow','relProto_full','relProtoTradeoff_full','relPaid'],
    ['short-path','relProto_short','relProtoTradeoff_short','relShort'],
  ]) {
    const btn=button(modeGroup,'rel-proto-'+choiceTarget,'',()=>{
      selected=choiceTarget;
      relState.selected=choiceTarget;
      relState.previewKey=previewKey;
      for (const other of modeGroup.querySelectorAll('button')) other.setAttribute('aria-pressed',String(other===btn));
      output.textContent=t(previewKey);
      price.textContent=forecast(id,selected)?.text || '';
    });
    element(btn,'span',t(labelKey));
    element(btn,'small',t(tradeoffKey)).className='choice-tradeoff';
    btn.setAttribute('aria-pressed',String(choiceTarget===selected));
  }
  const control=element(body,'div');
  control.className='release-proto-controls';
  const steps=[['short','relShort'],['request','relPending'],['cancel','relCancelled'],
    ['retry','relPending'],['confirm','relPaid']];
  const activeTrialStep = relState.trialStep || 'confirm';
  for (const [action,result] of steps) {
    const el=button(control,'rel-'+action,t('relTrial_'+action),()=>{
      relState.trialStep=action;
      relState.previewKey=result;
      for (const other of control.children) other.setAttribute('aria-pressed',String(other===el));
      output.textContent=t(result);
    });
    el.setAttribute('aria-pressed',String(action===activeTrialStep));
  }
}

export function releaseResult(parent,r,materials,t) {
  const c=r.candidate;
  const box=element(parent,'section',null,'release-result');
  element(box,'h3',c.version || t('relFailed'));
  if (c.pr) {
    element(box,'strong',t('relBuilt'));
    const pr=materials.find(x=>x.id===c.pr);
    for (const job of pr.jobs) element(box,'p',jobLine(job,t));
    element(box,'p',pr.checks.join(' · '));
  }
  for (const issue of c.blockers) element(box,'p',t('relBlock_'+issue));
  element(box,'b',t('relSafe'));
  element(box,'p',c.safeScenes.map(scene=>t('relScene_'+scene)).join(' · ') || t('relNone'));
  if (c.debt) element(box,'p',t('relLocal'));
  if (c.launchScopes.length) {
    element(box,'p',t('relScope_'+c.scope));
    element(box,'p',t('relMonitor'));
  }
}

const demoLabels={
  'pilot-pay':'demoPilotPay','pilot-events':'demoPilotEvents',
  staff:'demoStaff',pilot:'demoPilot',expand:'demoExpand','launch-approved':'demoLaunch',
  'stop-warning':'demoStopWarning','stop-integration':'demoStopIntegration','sign-off':'demoSign',
  revise:'demoRevise',defer:'demoDefer',prepare:'demoReplan',postpone:'demoPostponeBtn',
  save:'couponReplace',invalid:'couponInvalid',pay:'demoPay',short:'demoShort',
  wait:'demoWait',cancel:'demoCancel',confirm:'demoConfirm',receipt:'demoReceipt',
  repeat:'demoRepeat',parallel:'demoParallel',partner:'demoPartner',
  settings:'authAction_settings',discount:'demoDiscount',foreign:'demoForeign',customers:'authAction_customers',
  launch:'authAction_launch',report:'demoReport',formula:'demoFormula',exit:'demoExit',
  'refund-check':'demoRefundCheck',refund:'demoRefund',buyer:'demoUpdated',decision:'demoDecision',
};

function demoRoute(body,r,t) {
  const path=element(body,'ol',null,'demo-route');
  path.setAttribute('aria-label',t('demoRoute'));
  for (const id of [...r.candidate.safeScenes,'decision']) {
    const done=r.demo?.completed.includes(id);
    const label=t(id==='decision'?'demoVerdict':'relScene_'+id);
    const node=element(path,'li',(done?'✓ ':'')+label);
    if (done) node.className='done';
    if (id===r.demo?.scene) node.setAttribute('aria-current','step');
  }
}

function demoWorkshop({S,t,title,body,options,submit,confirm,price,fresh}) {
  const d=S.mission.release.demo;
  body.closest('dialog').querySelector('#workshop-cancel').textContent=t('closeBtn');
  const o=d.order;
  const r=S.mission.release;
  const decision=d.scene==='decision';
  const confirming=r.recommendation && !r.decision;
  demoRoute(body,r,t);
  title.textContent=decision?t('demoPrompt'):t('relScene_'+d.scene)+' · '+d.version;
  if (decision) {
    const c=r.candidate;
    if (o?.refundKopecks && !confirming) element(body,'output',t('demoReceiptSummary',o));
    const hold=r.recommendation?.startsWith('stop-');
    if (r.decision) {
      title.textContent=t('demoHeld');
      const actionKey = S.hoursLeft <= 0 && !c.launchScopes.length ? 'demoPostponeAction' : r.decision.action;
      element(body,'output',t(actionKey));
    }
    element(body,'strong',c.pr?'PR · '+c.version:t('relFailed'));

    if (c.blockers.length) {
      for (const issue of c.blockers) element(body,'output',t('relBlock_'+issue));
      if (hold) {
        const plan=recovery[r.recommendation.slice(5)];
        for (const key of [plan.consequence,plan.action,plan.check]) element(body,'p',t(key));
      }
    } else if (c.launchScopes.length) {
      const scope=confirming?r.recommendation:c.scope;
      const label=t(scope==='expand'?'demoStampExpand':'demoStampPilot');
      element(body,'output',confirming ? label : label+' · '+t(scope==='expand'?'relAnswer_expand':'relAnswer_pilot'));
      if (confirming) element(body,'p',t('relMonitor'));
    } else element(body,'output',t('relIsolated'));
    if (c.debt) element(body,'p',t('demoDebt'));

  }
  price.textContent=t('demoFree');
  submit.hidden=true;
  const buyer=d.scene==='buyer';
  if (buyer || d.scene==='events') {
    element(body,'strong',t('demoBuyer')+' · '+o.id);
    const result=element(body,'output',null,'demo-order');
    basket(result,t,o.amount,o.coupon);
    const counts=element(result,'span',null,'demo-counts');
    for (const stat of t('demoCounts',o).split(' · ')) element(counts,'span',stat);
    if (o.eventId) element(result,'p',t('demoEvent',o));
    const status={
      cart:d.last==='invalid'?'couponError':'demoCart',cancelled:'demoCancelled',card:'demoCard',
      requires_action:o.doubleClick?'demoSame':'demoPending',succeeded:buyer?'demoPaid':d.serial && d.concurrent?'eventsDone':'demoProofEvent',
    };
    const replayed=d.last==='example' && o.status==='cart';
    element(body,'p',t(replayed ? (o.coupon?'demoSavedSwap':'demoSavedRemove') : status[o.status]));
  }
  if (d.role==='guest') {
    element(body,'strong',t('demoGuest'));
    const reply={settings:'demoSettings',discount:'demoNoDiscount',foreign:'demoNoForeign',
      launch:'demoNoLaunch',customers:'demoNoCustomers'};
    if (d.scene==='partner') {
      const message=element(body,'output',null,'demo-permission');
      const allowed=d.last==='settings';
      if (reply[d.last]) message.dataset.access=allowed?'allowed':'denied';
      message.textContent=reply[d.last]?(allowed?'✓ ':'× ')+t(reply[d.last]):t('guestGoal');
    }
    if (d.scene==='analytics') {
      const ch = S.project.churn;
      if (ch?.rotated) {
        element(body,'output',t(ch.titleKey));
        if (d.metric) {
          element(body,'strong',t('demoRotatedStage8Verified',{title:t(d.metric.titleKey)}));
          element(body,'p',t(d.metric.detailKey));
        }
      } else {
        element(body,'output',t('authAction_report')+' · '+ch.percent+'%');
        if (d.metric) {
          const {lost,base,percent,disputed}=d.metric;
          element(body,'strong',formatNumber(activeLocale(), lost)+' / '+formatNumber(activeLocale(), base)+' = '+percent+'%');
          element(body,'p',t(disputed ? 'churnNewFormula' : 'churnFormula'));
          element(body,'b',t('surveyIrina')+' · '+t(disputed ? 'churnNew' : 'demoIrina'));
        }
      }
    }
  }
  if (d.scene==='refund') {
    const staff=d.role==='staff';
    element(body,'strong',t(staff?'demoStaff':'demoBuyer')+' · '+o.id);
    element(body,'output',staff ? (o.refundKopecks?t('demoRefunded'):formatRub(activeLocale(), o.amount)) : t('demoBalance',o));
  }
  const controls=element(body,'div',null,'demo-controls');
  // Separate minimal pilot route from optional extra checks while preserving fixed order.
  const order={
    buyer:['pilot-pay','welcome','save','invalid','example','short','pay','confirm','wait','cancel'],
    events:['pilot-events','partner','staff','repeat','parallel'],
    partner:['report','settings','foreign','discount','launch','customers'],
  }[d.scene];
  const visible=order?[...options].sort((a,b)=>order.indexOf(a.target)-order.indexOf(b.target)):options;
  const primaryOpts=visible.filter(opt=>!opt.optional);
  const optionalOpts=visible.filter(opt=>opt.optional);
  const examples={basic:'demoExample_basic',remove:'demoExample_remove',invalid:'demoExample_invalid'};
  const renderDemoBtn=(container,{target},isPrimary)=>{
    const checked=(target==='repeat' && d.serial) || (target==='parallel' && d.concurrent);
    const label=target==='welcome'?'WELCOME100'
      : target==='example'?t(examples[o.example])
      : (target==='formula' && S.project.churn?.rotated) ? t('demoProofCheck')
      : t(demoLabels[target]);
    const btn=button(container,'demo-'+target,(checked?'✓ ':'')+label,()=>confirm(target));
    if (isPrimary && !decision) btn.dataset.demoPrimary='1';
  };
  if (primaryOpts.length && optionalOpts.length) {
    const primaryGroup=element(controls,'div');
    primaryGroup.className='demo-primary-controls';
    for (const opt of primaryOpts) renderDemoBtn(primaryGroup,opt,true);
    const optGroup=element(controls,'div');
    optGroup.className='demo-optional-controls';
    element(optGroup,'small',t('demoOptionalChecks'));
    const optRow=element(optGroup,'div');
    optRow.className='demo-optional-row';
    for (const opt of optionalOpts) renderDemoBtn(optRow,opt,false);
  } else {
    for (const opt of visible) renderDemoBtn(controls,opt,false);
  }
  if (fresh && d.reaction) {
    const scene=S.project.scenes.find(x=>x.id===d.reaction);
    const aside=element(body,'aside',null,'demo-reaction');
    if (d.reaction==='demo-chair') {
      const img=element(aside,'img');
      img.src='assets/characters/denis-respect.webp';
      img.alt='';
    }
    // Irina's finding already accompanies the metric, even on resume.
    for (const line of scene.lines) {
      if (line.key!=='demoIrina') element(aside,'p',t('speaker_'+line.author)+' · '+t(line.key));
    }
  }
  // Do not preselect the solver's recommendation or a release decision.
  if (options.length===1 && !decision) controls.firstElementChild.setAttribute('autofocus','');
  else {
    controls.tabIndex=-1;
    controls.setAttribute('autofocus','');
    controls.setAttribute('role','group');
    controls.setAttribute('aria-labelledby','workshop-title');
  }
  const proof=element(body,'details',null,'demo-proof');
  element(proof,'summary',t('demoWhy'));
  if (decision) {
    if (r.candidate.launchScopes.length && !r.candidate.launchScopes.includes('expand')) element(proof,'p',t('demoNoExpand'));
    if (o?.refundKopecks) element(proof,'p',t('demoBalance',o));
    if (S.project.billing) element(proof,'p',t('rel_7'));
    element(proof,'p',t('demoRemaining'));
    releaseResult(proof,r,S.project.materials,t);
    return;
  }
  const ids=r.candidate.proof?.[d.scene] || [];
  if (d.scene==='analytics' && S.project.billing) element(proof,'p',t('rel_7'));
  const needed=['buyer','events'].includes(d.scene)?2:1;
  const records=S.project.materials.filter(m=>ids.includes(m.id));
  if (records.length<needed) element(proof,'p',t('relMissing'));
  for (const m of records) {
    element(proof,'p',t('sc_'+m.task+'_title')+' · '+m.name+' v'+m.version+' · '+t(m.detailKey,m.params)+' · '+m.checks.join(' · '));
  }
}

// A choice belongs to the active card. Only committed actions enter history.
export function askActOne(action,t,confirm,S,forecast,previous,onSwitchLocale) {
  if (document.querySelector('dialog#workshop[open]')) return;
  const {dialog,title,body,trigger,cancelBtn,localeBtn}=makeWorkshop(t,action.id,action.id,onSwitchLocale);
  title.textContent={grill:'/grill-with-docs',triage:'/triage',diagnose:'/diagnosing-bugs'}[action.id];
  const price=element(dialog,'p');
  cardBudget({S,id:action.id,price,t,actions:[action],forecast});
  body.className='interview';
  dialog.addEventListener('keydown',event=>{
    if (event.isComposing || event.keyCode === 229) return;
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const digit = /^[1-9]$/.test(event.key)
      ? event.key
      : (/^Digit([1-9])$/.test(event.code) ? event.code.slice(5) : null);
    if (!digit) return;
    const answer=body.querySelector('[data-index="'+digit+'"]');
    if (answer) {
      event.preventDefault();
      answer.click();
    }
  });

  function prompt(portrait,key,line) {
    body.replaceChildren();
    const speaker=element(body,'aside');
    const img=element(speaker,'img');
    img.alt='';
    img.src='assets/characters/'+portrait+'.webp';
    const copy=element(speaker,'section');
    if (line && !previous) element(copy,'p',t(line));
    element(copy,'strong',t(key));
    if (line && previous) detail('againStory',line);
  }
  function detail(label,key) {
    const info=element(body,'details');
    element(info,'summary',t(label));
    element(info,'p',t(key));
  }
  function choice(label,target,click) {
    const row=body.querySelector('.answers') || element(body,'div');
    row.className='answers';
    const el=button(row,null,t(label),click);
    el.dataset.interview=target;
    el.dataset.index=row.childElementCount;
    el.setAttribute('aria-keyshortcuts',el.dataset.index);
    return el;
  }
  function submit(target) {
    dialog.close('commit');
    dialog.remove();
    confirm({id:action.id,target});
    if (
      !document.querySelector('dialog[open]')
      && !document.querySelector('#end:not([hidden]), #debrief-modal:not([hidden]), #scene-modal:not([hidden])')
      && (!document.activeElement || document.activeElement === document.body)
    ) {
      restoreWorkshopFocus(trigger, action.id);
    }
  }
  let renderCurrent = () => {};
  let triageFeedbackKey = '';
  if (action.id==='grill') {
    const renderGrillStart = () => {
      renderCurrent = renderGrillStart;
      prompt('lena-pitch','payAsk','payLine');
      for (const {labelKey,target} of action.targets) {
        choice(labelKey,target,()=>{
          if (target==='activation') return submit(target);
          const renderRefocus = (moveFocus = true) => {
            renderCurrent = () => renderRefocus(false);
            prompt('lena-skeptic','payRefocus');
            const btn = choice('payQ_activation','activation',()=>submit(target));
            if (moveFocus) btn.focus();
          };
          renderRefocus(true);
        });
      }
      detail('projectBriefLabel','projectBrief');
    };
    renderGrillStart();
  }
  if (action.id==='triage') {
    const reports=action.targets[0].target==='duplicates';
    const decide=(first,pending,moveFocus = true)=>{
      renderCurrent = () => decide(first, pending, false);
      if (!pending.length) {
        prompt('bot-smart','inboxQueue');
        const btn = choice('inbox_link','link',()=>submit(first));
        if (moveFocus) btn.focus();
        return;
      }
      const [group,...rest]=pending;
      prompt('bot-focus','inbox_'+group);
      const duplicates=group==='duplicates';
      const choices=duplicates?['split','merge','close']:['build','request','close'];
      const feedback=element(body,'p');
      feedback.setAttribute('role','status');
      if (triageFeedbackKey) feedback.textContent = t(triageFeedbackKey);
      for (const id of choices) {
        choice('inbox_'+id,id,()=>{
          if (id===choices[1]) {
            triageFeedbackKey = '';
            decide(first,rest,true);
          } else {
            triageFeedbackKey = duplicates ? 'inboxProof' : 'inboxMore';
            feedback.textContent = t(triageFeedbackKey);
          }
        });
      }
      detail('mailSample','inboxExamples');
      if (moveFocus) body.querySelector('button')?.focus();
    };
    const renderTriageStart = () => {
      renderCurrent = renderTriageStart;
      if (reports) prompt('denis-rush','inboxAsk','inboxBugs');
      else prompt('bot-focus',action.targets[0].target==='signup'?'findings.ana-events-triage':'findings.pay-refunds-triage');
      for (const {labelKey,target} of action.targets) {
        choice(labelKey,target,()=>reports?decide(target,[target,target==='duplicates'?'missing':'duplicates'],true):submit(target));
      }
      if (reports) {
        if (action.targets.some(item=>item.target===previous)) {
          button(body,'repeat-inbox',t('againInbox'),()=>submit(previous));
        }
        detail('mailSample','inboxExamples');
      }
    };
    renderTriageStart();
  }
  if (action.id==='diagnose') {
    const renderDiagnoseStart = () => {
      renderCurrent = renderDiagnoseStart;
      prompt('bot-strained','raceAsk',S.mission.scenarioId==='wh-flaky-bug'?'raceBrief':null);
      for (const {target,labelKey} of action.targets) choice(labelKey,target,()=>submit(target));
    };
    renderDiagnoseStart();
  }
  dialog._refreshLocale = () => {
    if (!dialog.open) return;
    const focusId = document.activeElement && dialog.contains(document.activeElement) ? document.activeElement.id : '';
    const snap = captureBodyUiState(body);
    cancelBtn.textContent = t('workshopCancel');
    syncWorkshopLocaleBtn(localeBtn, t);
    for (const warn of dialog.querySelectorAll('.plan-warning')) warn.remove();
    price.replaceChildren();
    cardBudget({S,id:action.id,price,t,actions:[action],forecast});
    renderCurrent();
    restoreBodyUiState(body, snap);
    if (focusId) {
      const targetFocus = dialog.querySelector(`#${CSS.escape(focusId)}`);
      if (targetFocus && !targetFocus.disabled && !targetFocus.hidden) targetFocus.focus({ preventScroll: true });
    }
  };
  dialog.showModal();
}

export function diagnosisTrace(parent, project, item, t) {
  if (item.reader) element(parent,'p',t('traceReader')+' · '+t(item.reader==='helper'?'projectHelper':'speaker_bot'));
  const steps = element(parent,'ol');
  steps.className = 'test-trace';
  const race = item.task==='wh-flaky-bug';
  const line = (kind, text) => {
    const row = element(steps,'li',text);
    row.className = kind;
  };
  if (race) line('failed',t('raceRed'));
  const tests = item.order.map(key=>t('race_'+key));
  const order = element(steps,'li',null);
  element(order,'strong',t('traceFirst')+' · '+tests[0]);
  element(order,'p',item.detail);
  const fix = project.materials.find(x=>x.source===item.id && x.name==='branch');
  const test = fix && project.materials.find(x=>x.source===fix.id && x.name==='regression.test');
  if (fix && race) line('fix',fix.detail);
  if (test) line('passed',test.detail);
  else if (item.limits.length) line('failed',item.limits.join(' · '));
  const more = element(parent,'details');
  element(more,'summary',t('traceOrder'));
  for (const [i, label] of tests.entries()) element(more,'p',(i+1)+'. '+label);
  if (race) {
    const scene = project.scenes.find(x=>x.id==='hooks-reproduction');
    for (const line of scene?.lines || []) element(more,'p',line.speaker+' — '+line.text);
  }
}
