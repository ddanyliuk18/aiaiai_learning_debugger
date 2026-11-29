import { h } from '../h.js';
import { icon } from '../icons.js';
import { pixelText } from '../pixelfont.js';
import { button, linkButton, statusBadge, causeTag, companionBubble, errorPanel, sectionHead } from '../components.js';
import { line } from '../../companion/companion.js';
import { GAP_STATUS, TOPIC_STATUS } from '../../domain/model.js';

/** The visible debugging method, used on topic, diagnostic, findings and case screens. */
export function debugTrail(active, done = []) {
  const steps = [
    ['observe', 'Observe', 'Answer a few questions'],
    ['investigate', 'Investigate', 'Follow-ups narrow it down'],
    ['hypothesize', 'Hypothesize', 'See the suspected cause and evidence'],
    ['confirm', 'Confirm', 'You decide if it’s right'],
    ['fix', 'Fix', 'Targeted explanation'],
    ['verify', 'Verify', 'Practice and team recheck'],
  ];
  return h('ol', { class: 'trail', 'aria-label': 'Debugging steps' }, steps.map(([k, label, hint], i) =>
    h('li', { class: [k === active && 'is-current', done.includes(k) && 'is-done'], 'aria-current': k === active ? 'step' : null, title: hint },
      h('span', { class: 'trail-n', 'aria-hidden': 'true' }, done.includes(k) ? '✓' : String(i + 1)), h('span', { class: 'trail-label' }, label))));
}

export function crumbs(ctx, topic, extra = []) {
  const project = ctx.state.projects[topic.projectId];
  return h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' },
    h('a', { href: '#/' }, 'Workspace'), h('span', { 'aria-hidden': 'true' }, '/'),
    h('a', { href: `#/project/${project.id}` }, project.title), h('span', { 'aria-hidden': 'true' }, '/'),
    extra.length ? [h('a', { href: `#/topic/${topic.id}` }, topic.title), ...extra.flatMap((x, i) => [h('span', { 'aria-hidden': 'true' }, '/'), i === extra.length - 1 ? h('span', { 'aria-current': 'page' }, x) : x])]
      : h('span', { 'aria-current': 'page' }, topic.title));
}

export function topicScreen(ctx, topicId) {
  const { state, wf } = ctx;
  const topic = state.topics[topicId];
  if (!topic) return h('section', { class: 'screen' }, h('h1', null, 'Topic not found'), h('a', { href: '#/', class: 'btn btn-primary' }, 'Back to workspace'));
  state.ui.lastProjectId = topic.projectId;
  const p = wf.topicProgress(topicId);
  const c = ctx.companion();
  const ui = ctx.ui.topic || (ctx.ui.topic = {});
  const diag = p.diagnostic;

  const start = async () => {
    ui.error = null;
    const d = await ctx.run('start', () => wf.startDiagnostic(topicId), { onError: (err) => { ui.error = err; } });
    if (d) ctx.navigate(`#/topic/${topicId}/diagnostic`);
  };

  let stage; let done = [];
  if (!diag) stage = 'observe';
  else if (diag.status !== 'completed') stage = 'observe';
  else if (p.unreviewed.length) { stage = 'confirm'; done = ['observe', 'investigate', 'hypothesize']; } else if (p.working.length) { stage = 'fix'; done = ['observe', 'investigate', 'hypothesize', 'confirm']; } else { stage = 'verify'; done = ['observe', 'investigate', 'hypothesize', 'confirm', 'fix']; }
  if (topic.status === TOPIC_STATUS.COMPLETED) done = ['observe', 'investigate', 'hypothesize', 'confirm', 'fix', 'verify'];

  let main;
  if (!diag) {
    main = h('div', { class: 'card topic-start' },
      companionBubble(ctx, { mood: 'investigating', text: line('diagnosticIntro', c.name), size: 3 }),
      h('h2', null, 'How this investigation works'),
      h('ul', { class: 'bullets' },
        h('li', null, `${topic.coreQuestionIds?.length || 'A few'} short questions, plus at most one follow-up each when an answer could mean several things.`),
        h('li', null, '“I don’t know” is a real answer. It helps find what’s missing. “Skip” leaves a question unanswered, and skipped questions never count as gaps.'),
        h('li', null, 'Afterwards you’ll see what we think is going on, with the evidence, and you decide whether it’s right.')),
      ui.error ? errorPanel(ui.error, { onRetry: start }) : null,
      h('div', { class: 'row' }, button('Start the investigation', { variant: 'primary', iconName: 'lens', busy: ctx.isBusy('start'), onClick: start })),
      topic.custom ? h('p', { class: 'muted small' }, ctx.simulated
        ? 'This is your own topic. In demo mode there are no questions for it yet. You’ll see a clear message if that’s the case.'
        : 'The AI writes these questions from your material. Your answers, and any reasoning you add, are sent to the AI provider (OpenAI) to interpret them.') : null);
  } else if (diag.status !== 'completed') {
    main = h('div', { class: 'card' }, h('h2', null, 'Investigation in progress'), h('p', null, `${diag.answers.length} answer${diag.answers.length === 1 ? '' : 's'} so far. Your answers are saved, so you can continue any time.`),
      linkButton('Resume', `#/topic/${topicId}/diagnostic`, { variant: 'primary', iconName: 'arrow' }));
  } else {
    const gapRow = (g) => h('li', { class: 'case-row' },
      h('a', { href: g.status === GAP_STATUS.SUSPECTED ? `#/topic/${topicId}/findings` : `#/gap/${g.id}`, class: 'case-link' },
        h('span', { class: 'case-name' }, wf.conceptName(g.conceptId)),
        h('span', { class: 'case-meta' }, statusBadge(g.status), causeTag(g.cause))));
    const relevant = p.gaps.filter((g) => g.status !== GAP_STATUS.REJECTED);
    main = h('div', { class: 'topic-body' },
      h('section', { class: 'card' },
        sectionHead('Cases from this topic', { level: 2, actions: [linkButton('Diagnosis report', `#/topic/${topicId}/findings`, { variant: 'secondary', iconName: 'doc' })] }),
        relevant.length ? h('ul', { class: 'case-list' }, relevant.map(gapRow)) : h('p', { class: 'muted' }, 'No open gaps from this topic.'),
        p.rejected.length ? h('p', { class: 'muted small' }, `${p.rejected.length} rejected hypothesis${p.rejected.length > 1 ? 'es' : ''} kept for the record.`) : null),
      wrapUpPanel(ctx, topic, p));
  }

  return h('section', { class: 'screen topic', dataset: { title: topic.title } },
    crumbs(ctx, topic),
    h('header', { class: 'topic-head' },
      pixelText('TOPIC', { scale: 2, className: 'kicker' }),
      h('h1', null, topic.title),
      topic.slideRange ? h('p', { class: 'muted' }, `Lecture 2 · slides ${topic.slideRange}`) : null,
      topic.origin === 'ai_suggested' ? h('p', { class: 'muted small' }, topic.blurb) : null),
    debugTrail(stage, done),
    main);
}

function wrapUpPanel(ctx, topic, p) {
  const { wf } = ctx;
  if (topic.status === TOPIC_STATUS.COMPLETED) {
    return h('section', { class: 'card wrap-up is-done' },
      h('h2', null, icon('check', { size: 16 }), ' Topic completed'),
      h('p', null, 'You can still work on any open case. Their status keeps updating.'),
      h('div', { class: 'row' },
        linkButton('Session summary', `#/topic/${topic.id}/summary`, { variant: 'secondary' }),
        button('Run the diagnostic again', { variant: 'quiet', onClick: async () => { wf.reopen(topic.id); const d = await ctx.run('start', () => wf.startDiagnostic(topic.id)); if (d) ctx.navigate(`#/topic/${topic.id}/diagnostic`); } })));
  }
  return h('section', { class: 'card wrap-up' },
    h('h2', null, 'Wrap up this topic'),
    h('p', { class: 'muted small' }, 'A topic is complete when every suspected gap has been reviewed and every confirmed gap has had an explanation and at least one check. Passing the check isn’t required: open cases stay open.'),
    p.missing.length ? h('ul', { class: 'checklist' }, p.missing.map((m) => h('li', null, icon('dot', { size: 10 }), m.gapIds?.length === 1 ? h('a', { href: `#/gap/${m.gapIds[0]}` }, m.label) : m.kind === 'review' ? h('a', { href: `#/topic/${topic.id}/findings` }, m.label) : m.label)))
      : h('p', null, icon('check', { size: 14 }), ' Everything needed is done.'),
    h('div', { class: 'row' }, button('Wrap up topic', {
      variant: 'primary', disabled: !p.canWrapUp,
      onClick: () => { const r = wf.wrapUpTopic(topic.id); if (r.ok) ctx.navigate(`#/topic/${topic.id}/summary`); else ctx.toast('Not quite yet. See the list above.'); },
    })),
    !p.canWrapUp ? h('p', { class: 'muted small' }, 'Need a break? Everything is saved. Come back any time.') : null);
}
