import { h, s } from '../h.js';
import { icon } from '../icons.js';
import { pixelText } from '../pixelfont.js';
import { button, linkButton, statusBadge, causeTag, certaintyMeter, sourceChip, companionBubble, errorPanel, loading, simBadge, liveBadge, reliabilityRater, formatDateTime } from '../components.js';
import { line } from '../../companion/companion.js';
import { companionSvg } from '../../companion/sprite.js';
import { GAP_STATUS, GAP_ORIGIN, EXPLANATION_STRATEGIES, GAP_STATUS_LABEL } from '../../domain/model.js';
import { reviewControls, evidenceList, hypothesisBlock } from './findings.js';
import { debugTrail } from './topic.js';

const ORIGIN_TEXT = {
  [GAP_ORIGIN.DIAGNOSTIC]: 'Flagged by the diagnostic',
  [GAP_ORIGIN.CHAT]: 'Suggested in the chat',
  [GAP_ORIGIN.STUDENT]: 'Raised by you',
};

export function gapScreen(ctx, gapId) {
  const { state, wf } = ctx;
  const gap = state.gaps[gapId];
  if (!gap) return h('section', { class: 'screen' }, h('h1', null, 'Case not found'), h('a', { href: '#/', class: 'btn btn-primary' }, 'Back to workspace'));
  state.ui.lastProjectId = gap.projectId;
  const project = state.projects[gap.projectId];
  const topic = state.topics[gap.topicIds[0]];
  const ui = ctx.ui.gap && ctx.ui.gap.id === gapId ? ctx.ui.gap : (ctx.ui.gap = { id: gapId, optionsOpen: false, practice: null, practiceChoice: null, practiceResult: null, formalChoice: null, formalText: '', explError: null, practiceError: null, celebrate: false });
  const exps = wf.explanationsFor(gapId);
  const current = exps[exps.length - 1] || null;
  const stage = gap.status === GAP_STATUS.SUSPECTED || gap.status === GAP_STATUS.REJECTED ? 'confirm'
    : gap.status === GAP_STATUS.CONFIRMED || gap.status === GAP_STATUS.INVESTIGATING ? 'fix' : 'verify';
  const doneSteps = { confirm: ['observe', 'investigate', 'hypothesize'], fix: ['observe', 'investigate', 'hypothesize', 'confirm'], verify: ['observe', 'investigate', 'hypothesize', 'confirm', 'fix'] }[stage];
  if (gap.status === GAP_STATUS.RESOLVED) doneSteps.push('verify');

  const header = h('header', { class: 'case-file-head' },
    h('div', { class: 'case-file-title' },
      pixelText('CASE FILE', { scale: 2, className: 'kicker' }),
      h('h1', null, wf.conceptName(gap.conceptId)),
      h('div', { class: 'row wrap' }, statusBadge(gap.status), causeTag(gap.cause), certaintyMeter(gap.certainty), h('span', { class: 'muted small' }, ORIGIN_TEXT[gap.origin] || ''))),
    gap.status === GAP_STATUS.RESOLVED ? h('div', { class: 'stamp', 'aria-hidden': 'true' }, pixelText('VERIFIED', { scale: 2 })) : null);

  const bug = h('section', { class: 'card the-bug', 'aria-labelledby': 'bug-h' },
    h('h2', { id: 'bug-h' }, 'The bug'),
    hypothesisBlock(ctx, gap),
    h('details', { class: 'evidence-wrap' }, h('summary', null, `Evidence (${gap.evidence.length} answer${gap.evidence.length === 1 ? '' : 's'})`), evidenceList(ctx, gap)),
    [GAP_STATUS.SUSPECTED, GAP_STATUS.REJECTED].includes(gap.status) ? reviewControls(ctx, gap) : null);

  const sections = [bug];
  if (![GAP_STATUS.SUSPECTED, GAP_STATUS.REJECTED].includes(gap.status)) {
    sections.push(explanationSection(ctx, gap, current, exps, ui));
    sections.push(verificationSection(ctx, gap, ui));
  }
  sections.push(historySection(ctx, gap, exps));

  return h('section', { class: 'screen case-file', dataset: { title: wf.conceptName(gap.conceptId) } },
    h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' },
      h('a', { href: '#/' }, 'Workspace'), h('span', { 'aria-hidden': 'true' }, '/'),
      h('a', { href: `#/project/${project.id}/cases` }, project.title), h('span', { 'aria-hidden': 'true' }, '/'),
      topic ? [h('a', { href: `#/topic/${topic.id}` }, topic.title), h('span', { 'aria-hidden': 'true' }, '/')] : null,
      h('span', { 'aria-current': 'page' }, 'Case file')),
    debugTrail(stage, doneSteps),
    header,
    sections);
}

// ---------- explanation ----------

function explanationSection(ctx, gap, current, exps, ui) {
  const { wf } = ctx;
  const c = ctx.companion();
  const busy = ctx.isBusy('explain');
  const load = (fn) => async () => {
    ui.explError = null; ui.optionsOpen = false;
    await ctx.run('explain', fn, { onError: (err) => { ui.explError = err; } });
  };

  let body;
  if (!current) {
    body = h('div', null,
      companionBubble(ctx, { mood: 'explaining', text: line('explaining', c.name), size: 3 }),
      ui.explError ? errorPanel(ui.explError, { onRetry: load(() => wf.explain(gap.id)) }) : null,
      busy ? loading('Choosing an explanation for this cause…') : h('div', { class: 'row' }, button('Explain it to me', { variant: 'primary', iconName: 'book', onClick: load(() => wf.explain(gap.id)) })));
  } else {
    const strategies = current.availableStrategies || [];
    const used = new Set(exps.map((e) => e.strategy));
    const feedbackDone = current.feedback.map((f) => f.kind);
    const fb = (kind) => async () => {
      if (kind === 'question') {
        await wf.explanationFeedback(current.id, 'question');
        ctx.ui.chatPrefill = `About “${wf.conceptName(gap.conceptId)}”: `;
        ctx.navigate(`#/project/${gap.projectId}/chat`);
        return;
      }
      if (kind === 'unclear') { await wf.explanationFeedback(current.id, 'unclear'); ui.optionsOpen = true; ctx.toast(line('unclear', c.name)); ctx.rerender(); return; }
      if (kind === 'understood') { await wf.explanationFeedback(current.id, 'understood'); ui.optionsOpen = false; ctx.toast('Noted. Now let’s check it.'); ctx.rerender(); requestAnimationFrame(() => document.getElementById('verify-h')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); return; }
      await load(() => wf.explanationFeedback(current.id, kind))();
    };
    body = h('div', null,
      h('article', { class: 'explanation', 'aria-labelledby': 'exp-title' },
        h('header', { class: 'exp-head' },
          h('span', { class: 'exp-strategy' }, icon(EXPLANATION_STRATEGIES[current.strategy]?.icon || 'steps', { size: 14 }), EXPLANATION_STRATEGIES[current.strategy]?.label),
          h('h3', { id: 'exp-title' }, current.title),
          current.simulated ? simBadge('Demo content, rule-selected') : liveBadge('Written by AI · check the cited pages')),
        current.focus ? h('p', { class: 'exp-focus' }, current.focus) : null,
        current.diagram ? diagram(current.diagram) : null,
        h('ol', { class: ['exp-blocks', current.strategy === 'steps' || current.strategy === 'prerequisite' ? 'numbered' : 'plain'] },
          current.blocks.map((b) => h('li', { class: ['exp-block', b.source.kind === 'external' && 'is-external'] }, h('p', { class: 'reading' }, b.text), sourceChip(b.source, ctx)))),
        current.furtherReading?.length ? h('p', { class: 'further muted small' }, 'Further reading (outside your slides): ', current.furtherReading.map((r, i) => [i ? ', ' : '', h('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer' }, r.label)])) : null),
      busy ? loading('Preparing a different angle…') : null,
      ui.explError ? errorPanel(ui.explError, { onRetry: () => { ui.explError = null; ctx.rerender(); } }) : null,
      h('div', { class: 'feedback' },
        h('p', { class: 'feedback-q', id: 'fb-q' }, 'How is this explanation working for you?'),
        h('div', { class: 'row wrap', role: 'group', 'aria-labelledby': 'fb-q' },
          button('I understand', { variant: 'choice', disabled: busy, ariaPressed: feedbackDone.includes('understood'), onClick: fb('understood') }),
          button('This is still unclear', { variant: 'choice', disabled: busy, ariaPressed: feedbackDone.includes('unclear'), onClick: fb('unclear') }),
          button('Explain differently', { variant: 'secondary', disabled: busy || current.exhausted, onClick: fb('different') }),
          button('Show an example', { variant: 'secondary', disabled: busy, onClick: fb('example') }),
          current.prerequisite ? button(`Explain the prerequisite`, { variant: 'secondary', disabled: busy, onClick: fb('prerequisite') }) : null,
          button('Let me ask a question', { variant: 'quiet', iconName: 'chat', disabled: busy, onClick: fb('question') })),
        ui.optionsOpen ? h('p', { class: 'muted small' }, 'Pick a different angle above, or ask about the exact step that’s unclear.') : null),
      strategies.length ? h('div', { class: 'strategies' },
        h('span', { class: 'muted small', id: 'strat-l' }, 'All angles for this concept:'),
        h('div', { class: 'chip-group', role: 'group', 'aria-labelledby': 'strat-l' }, strategies.map((st) => button(EXPLANATION_STRATEGIES[st]?.label || st, {
          variant: 'chip', iconName: EXPLANATION_STRATEGIES[st]?.icon, ariaPressed: st === current.strategy, disabled: busy || st === current.strategy,
          className: used.has(st) ? 'is-used' : '', onClick: load(() => wf.switchStrategy(gap.id, st)),
        })))) : null,
      reliabilityRater(ctx, { itemId: current.id, itemKind: 'explanation', gapId: gap.id, projectId: gap.projectId }));
  }
  return h('section', { class: 'card explain-section', 'aria-labelledby': 'fix-h' },
    h('h2', { id: 'fix-h' }, 'Fix: targeted explanation'),
    h('p', { class: 'muted small' }, 'Built around the suspected cause, from your material. Anything from outside your material is labelled.'),
    body);
}

function diagram(kind) {
  if (kind === 'meeting-square') {
    // unit square 0..100; band |x−y| ≤ 25
    return h('figure', { class: 'diagram' },
      s('svg', { viewBox: '-14 -8 128 128', width: '220', height: '220', role: 'img', 'aria-label': 'Unit square of arrival times. A diagonal band where the times differ by at most a quarter hour is shaded as meeting; the two corner triangles are not meeting.' },
        s('rect', { x: 0, y: 0, width: 100, height: 100, class: 'dg-frame' }),
        s('polygon', { points: '25,100 100,100 100,25', class: 'dg-out', transform: 'translate(0 0)' }),
        s('polygon', { points: '0,75 0,0 75,0', class: 'dg-out' }),
        s('polygon', { points: '0,100 25,100 100,25 100,0 75,0 0,75', class: 'dg-in' }),
        s('line', { x1: 0, y1: 100, x2: 100, y2: 0, class: 'dg-diag' }),
        s('text', { x: 50, y: 114, class: 'dg-label', 'text-anchor': 'middle' }, 'her arrival x'),
        s('text', { x: -6, y: 50, class: 'dg-label', 'text-anchor': 'middle', transform: 'rotate(-90 -6 50)' }, 'his arrival y'),
        s('text', { x: 72, y: 80, class: 'dg-small', 'text-anchor': 'middle' }, 'no meeting'),
        s('text', { x: 50, y: 54, class: 'dg-small dg-strong', 'text-anchor': 'middle' }, 'meet')),
      h('figcaption', { class: 'muted small' }, 'Green band: |x − y| ≤ 1/4 (they meet). Corners: they don’t.'));
  }
  if (kind === 'number-line') {
    return h('figure', { class: 'diagram' },
      s('svg', { viewBox: '-6 0 212 56', width: '320', height: '86', role: 'img', 'aria-label': 'Number line from 0 to 1. The interval from 0.3 to 0.5 is shaded; a single point at 0.7 is marked.' },
        s('line', { x1: 0, y1: 30, x2: 200, y2: 30, class: 'dg-axis' }),
        s('rect', { x: 60, y: 24, width: 40, height: 12, class: 'dg-in' }),
        s('circle', { cx: 140, cy: 30, r: 3.5, class: 'dg-point' }),
        ...[0, 0.3, 0.5, 0.7, 1].map((v) => s('text', { x: v * 200, y: 52, class: 'dg-small', 'text-anchor': 'middle' }, String(v))),
        s('text', { x: 80, y: 18, class: 'dg-small dg-strong', 'text-anchor': 'middle' }, 'P = 0.2'),
        s('text', { x: 140, y: 18, class: 'dg-small', 'text-anchor': 'middle' }, 'P = 0')),
      h('figcaption', { class: 'muted small' }, 'An interval has length, so it has probability. A point has no length.'));
  }
  return null;
}

// ---------- verification ----------

function verificationSection(ctx, gap, ui) {
  const explained = ctx.wf.explanationsFor(gap.id).length > 0;
  return h('section', { class: 'card verify-section', 'aria-labelledby': 'verify-h' },
    h('h2', { id: 'verify-h' }, 'Verify'),
    !explained ? h('p', { class: 'muted' }, 'Open the explanation first. Checks come after it.')
      : h('div', { class: 'verify-grid' }, practicePanel(ctx, gap, ui), formalPanel(ctx, gap, ui)));
}

function practicePanel(ctx, gap, ui) {
  const { wf, config } = ctx;
  const c = ctx.companion();
  const busy = ctx.isBusy('practice');
  const loadTask = async () => {
    ui.practiceError = null; ui.practiceChoice = null; ui.practiceResult = null;
    const r = await ctx.run('practice', () => wf.nextPractice(gap.id), { onError: (err) => { ui.practiceError = err; } });
    if (r) { ui.practice = r; ctx.rerender(); }
  };
  const submit = async () => {
    const r = await ctx.run('practice', () => wf.submitPractice(gap.id, ui.practice.task, ui.practiceChoice), { onError: (err) => { ui.practiceError = err; } });
    if (r) { ui.practiceResult = r.evaluation; ctx.rerender(); }
  };
  const task = ui.practice?.task;
  let content;
  if (!config.practice.enabled) content = h('p', { class: 'muted' }, 'Practice is turned off for this study.');
  else if (!ui.practice) content = h('div', null, button('Try a practice question', { variant: 'secondary', busy, onClick: loadTask }));
  else if (!task) {
    content = h('p', { class: 'muted' }, {
      exhausted: 'You’ve tried every practice question for this concept.',
      none_authored: 'No practice questions exist for this concept yet. Practice questions are written by people, and AI-generated practice is turned off for this study.',
    }[ui.practice.reason] || 'No practice available.');
  }
  else {
    content = h('div', { class: 'practice' },
      h('p', { class: 'reading q-small' }, task.prompt),
      h('fieldset', { class: 'options compact' }, h('legend', { class: 'sr-only' }, 'Practice options'),
        task.options.map((o, i) => h('label', { class: ['option', ui.practiceChoice === o.id && 'is-checked', ui.practiceResult && ui.practiceResult.correctChoiceId === o.id && 'is-right'] },
          h('input', { type: 'radio', name: 'practice', value: o.id, checked: ui.practiceChoice === o.id, disabled: !!ui.practiceResult || busy, on: { change: () => { ui.practiceChoice = o.id; ctx.rerender(); } } }),
          h('span', { class: 'option-key', 'aria-hidden': 'true' }, String.fromCharCode(65 + i)), h('span', { class: 'option-text' }, o.text)))),
      ui.practiceResult
        ? h('div', { class: ['result', ui.practiceResult.correct ? 'is-good' : 'is-open'], role: 'status' },
          h('strong', null, ui.practiceResult.correct ? 'Correct.' : 'Not this time.'), ' ', ui.practiceResult.feedback,
          !ui.practiceResult.correct ? h('p', { class: 'small' }, line('practiceWrong', c.name)) : null,
          h('div', { class: 'row' }, button('Another practice question', { variant: 'secondary', busy, onClick: loadTask })))
        : button('Check my answer', { variant: 'primary', busy, disabled: !ui.practiceChoice, onClick: submit }));
  }
  return h('div', { class: 'track track-practice' },
    h('h3', null, icon('example', { size: 14 }), ' Practice'),
    h('p', { class: 'track-note' }, 'Formative. Doesn’t close the gap and isn’t counted as a formal check. Questions were drafted for this demo and haven’t been reviewed by the team.'),
    ui.practiceError ? errorPanel(ui.practiceError, { onRetry: loadTask }) : null,
    content);
}

function formalPanel(ctx, gap, ui) {
  const { wf } = ctx;
  const c = ctx.companion();
  const avail = wf.formalStatus(gap.id);
  let content;
  if (gap.status === GAP_STATUS.RESOLVED) {
    content = h('div', { class: ['resolved', ui.celebrate && 'is-celebrating'] },
      companionSvg({ palette: c.palette, wearable: c.wearable, mood: 'celebrating', size: 3, title: `${c.name} celebrating` }),
      h('div', null, h('p', null, h('strong', null, line('celebrate', c.name))), h('p', { class: 'small' }, `Closed ${formatDateTime(gap.resolvedAt)} after a team recheck and your confirmation.`)));
  } else if (avail.reason === 'awaiting_confirmation') {
    content = h('div', { class: 'confirm-close' },
      h('p', null, h('strong', null, 'You passed the team recheck.')),
      h('p', { id: 'cc-q' }, 'Do you feel this gap is closed now?'),
      h('div', { class: 'row', role: 'group', 'aria-labelledby': 'cc-q' },
        button('Yes, it’s closed', { variant: 'choice', onClick: () => { const r = wf.confirmResolution(gap.id, true); if (r.resolved) { ui.celebrate = true; ctx.toast(line('celebrate', c.name), 'good'); } ctx.rerender(); } }),
        button('Not yet', { variant: 'choice', onClick: () => { wf.confirmResolution(gap.id, false); ctx.toast('Okay, the case stays open. You can confirm later.'); ctx.rerender(); } })),
      gap.formalPassedAt && gap.status === GAP_STATUS.READY && ctx.state.formalAttempts && Object.values(ctx.state.formalAttempts).some((a) => a.gapId === gap.id && a.studentConfirmation === 'not_yet')
        ? h('p', { class: 'muted small' }, 'You said “not yet” earlier. Confirm whenever you feel ready.') : null);
  } else if (avail.available) {
    const item = avail.item;
    const submit = () => {
      const att = wf.submitFormal(gap.id, item.type === 'mcq' ? { choiceId: ui.formalChoice } : { text: ui.formalText.trim() });
      ui.formalChoice = null; ui.formalText = '';
      if (att.result === 'failed') ctx.toast(line('formalFailed', c.name));
      ctx.rerender();
    };
    content = h('div', { class: 'formal' },
      h('p', { class: 'small muted' }, `One attempt per question (question ${avail.used + 1} of ${avail.total}).`),
      h('p', { class: 'reading q-small' }, item.prompt),
      item.type === 'mcq'
        ? h('fieldset', { class: 'options compact' }, h('legend', { class: 'sr-only' }, 'Team recheck options'),
          item.options.map((o, i) => h('label', { class: ['option', ui.formalChoice === o.id && 'is-checked'] },
            h('input', { type: 'radio', name: 'formal', value: o.id, checked: ui.formalChoice === o.id, on: { change: () => { ui.formalChoice = o.id; ctx.rerender(); } } }),
            h('span', { class: 'option-key', 'aria-hidden': 'true' }, String.fromCharCode(65 + i)), h('span', { class: 'option-text' }, o.text))))
        : h('div', { class: 'field' }, h('label', { for: 'formal-text' }, 'Your answer'), h('textarea', { id: 'formal-text', rows: '3', value: ui.formalText, on: { input: (e) => { ui.formalText = e.target.value; } } }), h('p', { class: 'hint' }, 'A researcher will review this answer.')),
      button('Submit to the team recheck', { variant: 'primary', disabled: item.type === 'mcq' ? !ui.formalChoice : false, onClick: submit }));
  } else {
    const msg = {
      not_ready: 'Available once you’ve opened the explanation.',
      pending_review: 'Your answer is waiting for a researcher to review it.',
      no_team_item: 'The team hasn’t written a recheck question for this concept yet, so the gap can’t be formally closed. Your practice results are saved.',
      items_used: 'You’ve used the team’s recheck question for this concept. The case stays open. Read another explanation, and the team can add a fresh question.',
    }[avail.reason] || 'Not available right now.';
    content = h('p', { class: avail.reason === 'pending_review' ? '' : 'muted' }, msg);
  }
  const last = Object.values(ctx.state.formalAttempts).filter((a) => a.gapId === gap.id).sort((a, b) => (a.attemptedAt < b.attemptedAt ? 1 : -1))[0];
  return h('div', { class: 'track track-formal' },
    h('h3', null, icon('lock', { size: 14 }), ' Team recheck'),
    h('p', { class: 'track-note' }, 'Written by the course team, not by AI. Only this check can close a gap, together with your confirmation.'),
    last && last.result === 'failed' && gap.status !== GAP_STATUS.RESOLVED ? h('div', { class: 'result is-open', role: 'status' }, h('strong', null, 'Last recheck: not passed. '), 'The gap stays open. A different explanation might help.') : null,
    content);
}

// ---------- history ----------

function historySection(ctx, gap, exps) {
  const items = [
    ...gap.history.map((x) => ({ at: x.at, text: x.from ? `${GAP_STATUS_LABEL[x.from]} → ${GAP_STATUS_LABEL[x.to]}` : `Opened as ${GAP_STATUS_LABEL[x.to].toLowerCase()}`, kind: 'status' })),
    ...exps.map((e) => ({ at: e.createdAt, text: `Explanation #${e.attempt}: ${EXPLANATION_STRATEGIES[e.strategy]?.label.toLowerCase()}${e.feedback.length ? ` · you said: ${e.feedback.map((f) => f.kind).join(', ')}` : ''}`, kind: 'exp' })),
    ...Object.values(ctx.state.practiceAttempts).filter((p) => p.gapId === gap.id).map((p) => ({ at: p.attemptedAt, text: `Practice: ${p.correct ? 'correct' : 'not correct'}`, kind: 'practice' })),
    ...Object.values(ctx.state.formalAttempts).filter((f) => f.gapId === gap.id).map((f) => ({ at: f.attemptedAt, text: `Team recheck ${f.itemId}: ${f.result.replace('_', ' ')}`, kind: 'formal' })),
  ].sort((a, b) => (a.at < b.at ? -1 : 1));
  return h('details', { class: 'card history' },
    h('summary', null, h('h2', null, 'Case history')),
    h('ol', { class: 'console-list' }, items.map((i) => h('li', { class: `hk-${i.kind}` }, h('time', { datetime: i.at }, formatDateTime(i.at)), ' ', i.text))));
}
