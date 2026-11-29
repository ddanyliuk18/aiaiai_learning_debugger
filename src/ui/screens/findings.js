import { h } from '../h.js';
import { icon } from '../icons.js';
import { pixelText } from '../pixelfont.js';
import { button, linkButton, statusBadge, causeTag, certaintyMeter, sourceChip, companionBubble, sectionHead } from '../components.js';
import { line } from '../../companion/companion.js';
import { CAUSES, GAP_STATUS, GAP_ORIGIN } from '../../domain/model.js';
import { latestDiagnosticForTopic } from '../../domain/diagnostic.js';
import { crumbs, debugTrail } from './topic.js';

export const REJECT_REASONS = {
  knew_it: 'I know this. It was a slip',
  unclear_question: 'The question was unclear',
  wrong_cause: 'That’s not why I got it wrong',
  other: 'Something else',
};

/** Shared review controls: "this is my gap" / "not my gap". Equal visual weight on purpose. */
export function reviewControls(ctx, gap, { onDone } = {}) {
  const ui = ctx.ui.review || (ctx.ui.review = {});
  const pendingReject = ui[gap.id] === 'rejecting';
  if (gap.status === GAP_STATUS.SUSPECTED && !pendingReject) {
    return h('div', { class: 'review' },
      h('p', { class: 'review-q', id: `rv-${gap.id}` }, 'Is this where you’re stuck?'),
      h('div', { class: 'row', role: 'group', 'aria-labelledby': `rv-${gap.id}` },
        button('Yes, this is my gap', { variant: 'choice', focusKey: `yes-${gap.id}`, onClick: () => { ctx.wf.reviewGap(gap.id, 'confirm'); ctx.toast('Saved as your gap.'); onDone?.(); ctx.rerender(); } }),
        button('No, that’s not it', { variant: 'choice', focusKey: `no-${gap.id}`, onClick: () => { ui[gap.id] = 'rejecting'; ctx.rerender(); } })),
      h('p', { class: 'muted small' }, 'Either answer is useful. Your judgement helps us improve the diagnosis.'));
  }
  if (gap.status === GAP_STATUS.SUSPECTED && pendingReject) {
    const reject = (reason) => { ctx.wf.reviewGap(gap.id, 'reject', reason); ui[gap.id] = null; ctx.toast(line('rejected', ctx.companion().name)); onDone?.(); ctx.rerender(); };
    return h('div', { class: 'review' },
      h('p', { class: 'review-q' }, 'Thanks. Want to say why? (optional)'),
      h('div', { class: 'chip-group' }, Object.entries(REJECT_REASONS).map(([k, label]) => button(label, { variant: 'chip', onClick: () => reject(k) }))),
      h('div', { class: 'row' }, button('Reject without a reason', { variant: 'secondary', focusKey: `rej-${gap.id}`, onClick: () => reject(null) }), button('Cancel', { variant: 'quiet', onClick: () => { ui[gap.id] = null; ctx.rerender(); } })));
  }
  if (gap.status === GAP_STATUS.REJECTED) {
    return h('div', { class: 'review is-rejected' },
      h('p', null, icon('cross', { size: 12 }), ' You rejected this hypothesis. It’s kept for the record but not treated as a gap.'),
      button('Changed my mind: it is my gap', { variant: 'quiet', onClick: () => { ctx.wf.reviewGap(gap.id, 'confirm', 'changed_mind'); ctx.rerender(); } }));
  }
  return h('div', { class: 'review is-done' }, statusBadge(gap.status), ' ', linkButton('Open case file', `#/gap/${gap.id}`, { variant: 'primary', iconName: 'folder' }),
    gap.status === GAP_STATUS.CONFIRMED ? button('Undo: not my gap', { variant: 'quiet', onClick: () => { ui[gap.id] = null; ctx.wf.reviewGap(gap.id, 'reject', 'changed_mind'); ctx.rerender(); } }) : null);
}

export function evidenceList(ctx, gap) {
  const diagQuestion = (qid) => {
    for (const d of Object.values(ctx.state.diagnostics)) {
      const a = d.asked.find((x) => x.question.id === qid);
      if (a) return a;
    }
    return null;
  };
  const answerOf = (aid) => {
    for (const d of Object.values(ctx.state.diagnostics)) { const a = d.answers.find((x) => x.id === aid); if (a) return a; }
    return null;
  };
  if (!gap.evidence.length) return h('p', { class: 'muted small' }, gap.origin === GAP_ORIGIN.CHAT ? 'Suggested in the chat after you said this was unclear. No test answers yet: treat it as a lead.' : 'No answer evidence.');
  return h('ol', { class: 'evidence' }, gap.evidence.map((e) => {
    const q = diagQuestion(e.questionId);
    const a = answerOf(e.answerId);
    return h('li', null,
      h('span', { class: 'ev-kind' }, q?.reason === 'follow_up' ? 'Follow-up' : 'Question'),
      h('p', { class: 'ev-q' }, q?.question.prompt || e.questionId),
      h('p', { class: 'ev-a' }, h('span', { class: 'prompt-sign' }, '>'), ' You ', e.observation, '.'),
      a?.reasoning ? h('p', { class: 'ev-r muted small' }, 'Your reasoning: “', a.reasoning, '”') : null);
  }));
}

export function hypothesisBlock(ctx, gap) {
  const { wf } = ctx;
  const symptom = gap.symptomConceptIds.filter((s) => s !== gap.conceptId);
  return h('div', { class: 'hypothesis' },
    h('p', { class: 'reading' }, gap.statement),
    symptom.length ? h('p', { class: 'root-note' }, icon('prereq', { size: 12 }), ' It showed up in ', h('strong', null, symptom.map((s) => wf.conceptName(s)).join(' and ')), ', but the root seems to be ', h('strong', null, wf.conceptName(gap.conceptId)), '.') : null,
    gap.alternativeHypotheses.length ? h('p', { class: 'muted small' }, 'Other answers also pointed to: ', gap.alternativeHypotheses.map((x) => CAUSES[x.cause]?.label.toLowerCase()).join(', '), '.') : null,
    h('div', { class: 'row wrap' }, causeTag(gap.cause), certaintyMeter(gap.certainty)),
    gap.sources.length ? h('div', { class: 'chips' }, h('span', { class: 'muted small' }, 'Where this is in your slides:'), gap.sources.map((s) => sourceChip(s, ctx))) : null);
}

export function findingsScreen(ctx, topicId) {
  const { state, wf } = ctx;
  const topic = state.topics[topicId];
  if (!topic) return h('section', { class: 'screen' }, h('h1', null, 'Topic not found'));
  state.ui.lastProjectId = topic.projectId;
  const diag = latestDiagnosticForTopic(state, topicId);
  if (!diag || diag.status !== 'completed') {
    return h('section', { class: 'screen narrow' }, crumbs(ctx, topic, ['Diagnosis']), h('h1', null, 'No diagnosis yet'), h('p', null, 'Finish the diagnostic first.'), linkButton('Go to the topic', `#/topic/${topicId}`, { variant: 'primary' }));
  }
  const c = ctx.companion();
  const gaps = Object.values(state.gaps).filter((g) => g.diagnosticId === diag.id || (diag.mergedGapIds || []).includes(g.id));
  const unreviewed = gaps.filter((g) => g.status === GAP_STATUS.SUSPECTED);
  const solid = (diag.notes || []).filter((n) => n.noteKind === 'solid');
  const guessOk = (diag.notes || []).filter((n) => n.noteKind === 'guess_ok');
  const answered = diag.answers.filter((a) => !a.skipped).length;
  const skipped = diag.answers.filter((a) => a.skipped).length;
  const followUps = diag.asked.filter((a) => a.reason === 'follow_up').length;

  const gapCard = (g, i) => h('article', { class: ['case-card', `st-${g.status}`], 'aria-labelledby': `gt-${g.id}` },
    h('header', { class: 'case-head' },
      pixelText(`CASE ${i + 1}`, { scale: 2, className: 'kicker' }),
      h('h2', { id: `gt-${g.id}` }, wf.conceptName(g.conceptId)),
      statusBadge(g.status)),
    h('div', { class: 'case-cols' },
      h('section', { class: 'case-col' }, h('h3', null, icon('bug', { size: 12 }), ' What happened'), evidenceList(ctx, g)),
      h('section', { class: 'case-col' }, h('h3', null, icon('lens', { size: 12 }), ' Why we think it happened'), hypothesisBlock(ctx, g))),
    reviewControls(ctx, g));

  const firstConfirmed = gaps.find((g) => [GAP_STATUS.CONFIRMED, GAP_STATUS.INVESTIGATING, GAP_STATUS.READY].includes(g.status));

  return h('section', { class: 'screen findings', dataset: { title: 'Diagnosis' } },
    crumbs(ctx, topic, ['Diagnosis']),
    debugTrail(unreviewed.length ? 'confirm' : 'fix', unreviewed.length ? ['observe', 'investigate', 'hypothesize'] : ['observe', 'investigate', 'hypothesize', 'confirm']),
    h('header', { class: 'findings-head' },
      pixelText('DIAGNOSIS REPORT', { scale: 2, className: 'kicker' }),
      h('h1', null, gaps.length ? `${gaps.length} possible gap${gaps.length > 1 ? 's' : ''} found` : 'No gaps found this time'),
      h('p', { class: 'muted' }, `${answered} answer${answered === 1 ? '' : 's'} · ${followUps} follow-up${followUps === 1 ? '' : 's'}${skipped ? ` · ${skipped} skipped (never counted as gaps)` : ''}`)),
    companionBubble(ctx, { mood: gaps.length ? 'explaining' : 'idle', text: gaps.length ? line('findings', c.name) : line('noGaps', c.name), size: 3 }),
    gaps.length ? h('div', { class: 'legend-inline muted small' }, h('strong', null, 'How to read this: '), '“What happened” is what you answered. “Why we think it happened” is our guess at the cause. A wrong answer is a symptom, not proof.') : null,
    gaps.map(gapCard),
    diag.slips.length ? h('section', { class: 'card slips' },
      sectionHead('Probably slips, not gaps', { level: 2 }),
      h('ul', { class: 'plain' }, diag.slips.map((s) => h('li', { class: 'slip' },
        h('p', null, h('strong', null, wf.conceptName(s.conceptId)), ': ', s.note),
        s.overridden ? h('p', { class: 'muted small' }, 'You chose to look into this. It has its own case file.')
          : button('Look into it anyway', { variant: 'quiet', onClick: () => { const g = wf.raiseSlip(diag.id, s.id); if (g) ctx.navigate(`#/gap/${g.id}`); } }))))) : null,
    solid.length || guessOk.length ? h('section', { class: 'card solid' },
      sectionHead('Looked solid', { level: 2 }),
      h('ul', { class: 'plain' },
        solid.map((n) => h('li', null, icon('check', { size: 12 }), ' ', wf.conceptName(n.conceptId), h('span', { class: 'muted small' }, ` · ${n.note}`))),
        guessOk.map((n) => h('li', null, icon('check', { size: 12 }), ' ', wf.conceptName(n.conceptId), h('span', { class: 'muted small' }, ` · ${n.note}`)))),
      h('p', { class: 'muted small' }, 'A correct answer is a good sign, not a guarantee. You can always ask about these in the chat.')) : null,
    h('div', { class: 'row end sticky-actions' },
      linkButton('Topic overview', `#/topic/${topicId}`, { variant: 'secondary' }),
      firstConfirmed ? linkButton(`Start fixing: ${wf.conceptName(firstConfirmed.conceptId)}`, `#/gap/${firstConfirmed.id}`, { variant: 'primary', iconName: 'arrow' }) : null));
}
