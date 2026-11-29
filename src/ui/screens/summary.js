import { h } from '../h.js';
import { icon } from '../icons.js';
import { pixelText } from '../pixelfont.js';
import { button, linkButton, statusBadge, companionBubble } from '../components.js';
import { GAP_STATUS, TOPIC_STATUS } from '../../domain/model.js';
import { isTutorFlagged } from '../../domain/gaps.js';
import { endSession } from '../../analytics/events.js';
import { crumbs } from './topic.js';

const HELPED = { first: 'Yes, the first explanation was enough', after_more: 'Yes, after more clarification', not_yet: 'Not yet', no_explanation: 'I didn’t get to an explanation' };
const DIFF = { yes: 'Yes', no: 'No', unsure: 'Not sure' };

export function summaryScreen(ctx, topicId) {
  const { state, wf } = ctx;
  const topic = state.topics[topicId];
  if (!topic) return h('section', { class: 'screen' }, h('h1', null, 'Topic not found'));
  const p = wf.topicProgress(topicId);
  const flagged = p.gaps.filter(isTutorFlagged);
  const ui = ctx.ui.survey && ctx.ui.survey.topicId === topicId ? ctx.ui.survey : (ctx.ui.survey = { topicId, relevant: new Set(), rating: null, diff: null, diffDetail: '', helped: null, submitted: false, error: null });
  const alreadySubmitted = Object.values(state.surveys).some((s) => s.topicId === topicId && s.sessionId === ctx.getSession()?.id);
  const c = ctx.companion();
  const next = Object.values(state.topics).find((t) => t.projectId === topic.projectId && t.status === TOPIC_STATUS.UNEXPLORED && !t.custom);

  const summary = h('section', { class: 'card summary' },
    h('h2', null, 'What you investigated'),
    h('dl', { class: 'stats' },
      stat('Questions answered', p.diagnostic ? p.diagnostic.answers.filter((a) => !a.skipped).length : 0),
      stat('Gaps you confirmed', p.gaps.filter((g) => g.status !== GAP_STATUS.REJECTED && g.status !== GAP_STATUS.SUSPECTED).length),
      stat('Hypotheses you rejected', p.rejected.length),
      stat('Verified closed', p.resolved.length)),
    p.working.length ? h('div', null, h('h3', null, 'Still open'), h('ul', { class: 'plain' }, p.working.map((g) => h('li', null, h('a', { href: `#/gap/${g.id}` }, wf.conceptName(g.conceptId)), ' ', statusBadge(g.status))))) : null,
    p.resolved.length ? h('div', null, h('h3', null, 'Understood and verified'), h('ul', { class: 'plain' }, p.resolved.map((g) => h('li', null, icon('check', { size: 12 }), ' ', wf.conceptName(g.conceptId))))) : null);

  const submit = (e) => {
    e.preventDefault();
    wf.submitSurvey({
      topicId, projectId: topic.projectId, flaggedGapIds: flagged.map((g) => g.id), relevantGapIds: [...ui.relevant],
      diagnosisRating: ui.rating, differentiation: ui.diff, differentiationDetail: ui.diffDetail, explanationHelped: ui.helped,
    });
    ui.submitted = true;
    ctx.rerender();
  };

  const form = ui.submitted || alreadySubmitted
    ? h('section', { class: 'card research-form is-done', role: 'status' }, h('h2', null, 'Thank you'), h('p', null, 'Your answers were saved for the team.'))
    : h('form', { class: 'card research-form', on: { submit }, 'aria-labelledby': 'rf-h' },
      h('h2', { id: 'rf-h' }, 'Research questions for the team'),
      h('p', { class: 'muted small' }, 'Optional and anonymous to the companion: nothing here changes your progress. Honest answers, including negative ones, help the team most.'),
      flagged.length ? h('fieldset', { class: 'q' },
        h('legend', null, 'Which of the identified gaps were genuinely relevant to you?'),
        flagged.map((g) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: ui.relevant.has(g.id), on: { change: (e) => { if (e.target.checked) ui.relevant.add(g.id); else ui.relevant.delete(g.id); } } }), wf.conceptName(g.conceptId))),
        h('p', { class: 'hint' }, 'Leave all unchecked if none were.')) : null,
      h('fieldset', { class: 'q' },
        h('legend', null, 'How accurately does this diagnosis describe where you were stuck?'),
        h('div', { class: 'scale' },
          h('span', { class: 'muted small', 'aria-hidden': 'true' }, 'Not at all'),
          [1, 2, 3, 4, 5].map((n) => h('label', { class: ['scale-item', ui.rating === n && 'is-checked'] }, h('input', { type: 'radio', name: 'rating', value: String(n), checked: ui.rating === n, on: { change: () => { ui.rating = n; ctx.rerender(); } } }), h('span', null, String(n)), h('span', { class: 'sr-only' }, n === 1 ? ' (not at all accurate)' : n === 5 ? ' (very accurate)' : ''))),
          h('span', { class: 'muted small', 'aria-hidden': 'true' }, 'Very accurately'))),
      h('fieldset', { class: 'q' },
        h('legend', null, 'Did the product show you something another AI tool did not?'),
        h('div', { class: 'chip-group' }, Object.entries(DIFF).map(([k, label]) => h('label', { class: ['chip-radio', ui.diff === k && 'is-checked'] }, h('input', { type: 'radio', name: 'diff', value: k, checked: ui.diff === k, on: { change: () => { ui.diff = k; ctx.rerender(); } } }), label))),
        ui.diff === 'yes' ? h('div', { class: 'field' }, h('label', { for: 'diff-detail' }, 'What specifically?'), h('textarea', { id: 'diff-detail', rows: '2', maxlength: '1000', value: ui.diffDetail, on: { input: (e) => { ui.diffDetail = e.target.value; } } })) : null),
      h('fieldset', { class: 'q' },
        h('legend', null, 'Did the targeted explanation help you understand the concept?'),
        h('div', { class: 'stack' }, Object.entries(HELPED).map(([k, label]) => h('label', { class: 'check' }, h('input', { type: 'radio', name: 'helped', value: k, checked: ui.helped === k, on: { change: () => { ui.helped = k; } } }), label)))),
      h('div', { class: 'row' }, button('Send answers', { type: 'submit', variant: 'primary' })));

  return h('section', { class: 'screen summary-screen narrow', dataset: { title: 'Session summary' } },
    crumbs(ctx, topic, ['Summary']),
    pixelText('SESSION SUMMARY', { scale: 2, className: 'kicker' }),
    h('h1', null, topic.status === TOPIC_STATUS.COMPLETED ? `“${topic.title}” wrapped up` : topic.title),
    companionBubble(ctx, { mood: 'reading', text: p.working.length ? 'Some cases are still open. That’s normal. They’ll be here when you come back.' : 'Nice and tidy. Nothing left open in this topic.', size: 3 }),
    summary,
    form,
    h('div', { class: 'row end' },
      button('End session', { variant: 'quiet', onClick: () => { const s = endSession(ctx.storage, { now: ctx.now() }); if (s) ctx.analytics.track('session_completed', { topicId, reason: 'student_ended' }); ctx.toast('Session ended. See you next time.'); ctx.navigate('#/'); } }),
      next ? linkButton(`Next topic: ${next.title}`, `#/topic/${next.id}`, { variant: 'secondary', iconName: 'arrow' }) : null,
      linkButton('Back to workspace', '#/', { variant: 'primary' })),
    h('p', { class: 'muted small' }, `${c.name} won’t see your answers to the research questions.`));
}

function stat(label, value) {
  return h('div', { class: 'stat' }, h('dt', null, label), h('dd', null, String(value)));
}
