import { h } from '../h.js';
import { pixelText } from '../pixelfont.js';
import { button, linkButton, companionBubble, errorPanel, loading, progressBar } from '../components.js';
import { line } from '../../companion/companion.js';
import { latestDiagnosticForTopic, progress, currentQuestion } from '../../domain/diagnostic.js';
import { crumbs, debugTrail } from './topic.js';

const CONFIDENCE = [['sure', 'Sure'], ['unsure', 'Not sure'], ['guess', 'Guessing']];

export function diagnosticScreen(ctx, topicId) {
  const { state, wf } = ctx;
  const topic = state.topics[topicId];
  if (!topic) return h('section', { class: 'screen' }, h('h1', null, 'Topic not found'));
  state.ui.lastProjectId = topic.projectId;
  const diag = latestDiagnosticForTopic(state, topicId);
  if (!diag) {
    return h('section', { class: 'screen narrow' }, crumbs(ctx, topic, ['Diagnostic']), h('h1', null, 'No investigation yet'), linkButton('Go to the topic', `#/topic/${topicId}`, { variant: 'primary' }));
  }
  const c = ctx.companion();
  const ui = ctx.ui.diag && ctx.ui.diag.diagId === diag.id ? ctx.ui.diag : (ctx.ui.diag = { diagId: diag.id, choice: null, confidence: null, reasoning: '', text: '', error: null, qid: null });
  const entry = currentQuestion(diag);
  if (entry && ui.qid !== entry.question.id) Object.assign(ui, { qid: entry.question.id, choice: null, confidence: null, reasoning: '', text: '', error: null });

  if (diag.status === 'completed') {
    return h('section', { class: 'screen narrow' }, crumbs(ctx, topic, ['Diagnostic']),
      h('h1', null, 'Investigation complete'), h('p', null, 'All questions are answered.'),
      linkButton('See the diagnosis', `#/topic/${topicId}/findings`, { variant: 'primary', iconName: 'arrow' }));
  }

  const analyze = async () => {
    ui.error = null;
    const r = await ctx.run('submit', () => wf.retryAnalysis(diag.id), { onError: (err) => { ui.error = err; } });
    if (r?.done) ctx.navigate(`#/topic/${topicId}/findings`);
  };

  if (diag.status === 'analyzing' || !entry) {
    return h('section', { class: 'screen narrow diagnostic' }, crumbs(ctx, topic, ['Diagnostic']),
      debugTrail('hypothesize', ['observe', 'investigate']),
      h('h1', null, 'Analyzing your answers'),
      companionBubble(ctx, { mood: 'thinking', text: line('analyzing', c.name), size: 3 }),
      ctx.isBusy('submit') ? loading('Looking for the root cause…') : null,
      ui.error ? errorPanel(ui.error, { onRetry: analyze }) : (!ctx.isBusy('submit') ? h('div', { class: 'row' }, button('Analyze my answers', { variant: 'primary', onClick: analyze })) : null));
  }

  const q = entry.question;
  const prog = progress(diag);
  const isFollowUp = entry.reason === 'follow_up';
  const busy = ctx.isBusy('submit');

  async function submit(payload) {
    ui.error = null;
    const r = await ctx.run('submit', () => wf.answer(diag.id, payload), { onError: (err) => { ui.error = err; } });
    if (r?.done) ctx.navigate(`#/topic/${topicId}/findings`);
  }

  const canSubmit = q.kind === 'mcq' ? !!ui.choice : ui.text.trim().length >= 2;
  const answerControl = q.kind === 'mcq'
    ? h('fieldset', { class: 'options' },
      h('legend', { class: 'sr-only' }, 'Answer options'),
      q.options.map((o, i) => h('label', { class: ['option', ui.choice === o.id && 'is-checked'] },
        h('input', { type: 'radio', name: `q-${q.id}`, value: o.id, checked: ui.choice === o.id, disabled: busy, dataset: { focus: `opt-${i}` }, on: { change: () => { ui.choice = o.id; ctx.rerender(); } } }),
        h('span', { class: 'option-key', 'aria-hidden': 'true' }, String.fromCharCode(65 + i)),
        h('span', { class: 'option-text' }, o.text))))
    : h('div', { class: 'field' },
      h('label', { for: 'open-answer' }, 'Your answer'),
      h('textarea', { id: 'open-answer', rows: '3', maxlength: '600', value: ui.text, placeholder: q.placeholder || '', disabled: busy, on: { input: (e) => { ui.text = e.target.value; const btn = document.querySelector('[data-focus="submit-answer"]'); if (btn) btn.disabled = e.target.value.trim().length < 2; } } }),
      ctx.simulated ? h('p', { class: 'hint' }, 'Demo mode checks written answers with a simple keyword rubric. A live AI would read your reasoning properly.') : null);

  const confidence = !isFollowUp && q.kind === 'mcq' ? h('fieldset', { class: 'confidence' },
    h('legend', null, 'How sure are you? (optional)'),
    h('div', { class: 'seg' }, CONFIDENCE.map(([k, label]) => h('label', { class: ['seg-item', ui.confidence === k && 'is-checked'] },
      h('input', { type: 'radio', name: 'confidence', value: k, checked: ui.confidence === k, disabled: busy, dataset: { focus: `conf-${k}` }, on: { change: () => { ui.confidence = k; ctx.rerender(); } } }), label)))) : null;

  const reasoning = !isFollowUp ? h('details', { class: 'reasoning', open: ui.reasoning ? true : null },
    h('summary', null, 'Add your reasoning (optional)'),
    h('label', { for: 'reasoning', class: 'sr-only' }, 'Your reasoning'),
    h('textarea', { id: 'reasoning', rows: '2', maxlength: '600', value: ui.reasoning, placeholder: 'One sentence on how you got there', on: { input: (e) => { ui.reasoning = e.target.value; } } }),
    h('p', { class: 'hint' }, ctx.simulated
      ? 'Kept as evidence in your case file. It stays in this browser and is not sent to the research data.'
      : 'Kept as evidence in your case file and sent to the AI provider to interpret your answer. It is not part of the research data.')) : null;

  const log = h('div', { class: 'console', 'aria-label': 'Investigation log' },
    h('div', { class: 'console-head' }, pixelText('LOG', { scale: 2 })),
    h('ol', null,
      diag.answers.map((a) => {
        const askedQ = diag.asked.find((x) => x.question.id === a.questionId);
        const tag = askedQ?.reason === 'follow_up' ? 'follow-up' : 'question';
        const what = a.skipped ? 'skipped' : a.dontKnow ? '“I don’t know”' : 'answered' + (a.confidence && a.confidence !== 'unspecified' ? ` · ${a.confidence === 'unsure' ? 'not sure' : a.confidence === 'guess' ? 'guessing' : 'sure'}` : '');
        return h('li', null, h('span', { class: 'prompt-sign' }, '>'), ` ${tag} ${what}`);
      }),
      h('li', { class: 'is-live' }, h('span', { class: 'prompt-sign' }, '>'), isFollowUp ? ' follow-up asked' : ` question ${prog.coreIndex} of ${prog.coreTotal}`, h('span', { class: 'caret', 'aria-hidden': 'true' }, '_'))));

  return h('section', { class: 'screen diagnostic', dataset: { title: 'Diagnostic' } },
    crumbs(ctx, topic, ['Diagnostic']),
    debugTrail(isFollowUp ? 'investigate' : 'observe', isFollowUp ? ['observe'] : []),
    h('div', { class: 'diag-grid' },
      h('aside', { class: 'diag-side' },
        companionBubble(ctx, { mood: isFollowUp ? 'curious' : busy ? 'thinking' : 'investigating', text: isFollowUp ? line('followUp', c.name) : line('diagnostic', c.name, prog.coreIndex), size: 3 }),
        log),
      h('div', { class: 'card question-card' },
        h('div', { class: 'q-meta' },
          pixelText(isFollowUp ? 'FOLLOW-UP' : `QUESTION ${prog.coreIndex} / ${prog.coreTotal}`, { scale: 2, className: 'kicker' }),
          progressBar(prog.fraction, `${Math.round(prog.fraction * 100)}% of the core questions answered`)),
        isFollowUp && entry.whyAsked ? h('p', { class: 'why' }, h('strong', null, 'Why I’m asking: '), entry.whyAsked) : null,
        h('h1', { class: 'q-prompt reading' }, q.prompt),
        answerControl,
        confidence,
        reasoning,
        ui.error ? errorPanel(ui.error, { onRetry: () => ctx.rerender() }) : null,
        h('div', { class: 'q-actions' },
          button(busy ? 'Saving…' : 'Submit answer', {
            variant: 'primary', busy, disabled: !canSubmit, focusKey: 'submit-answer',
            onClick: () => submit(q.kind === 'mcq' ? { choiceId: ui.choice, confidence: ui.confidence, reasoning: ui.reasoning } : { text: ui.text.trim() }),
          }),
          button('I don’t know', { variant: 'secondary', disabled: busy, onClick: () => submit({ dontKnow: true, reasoning: ui.reasoning }) }),
          button('Skip', { variant: 'quiet', disabled: busy, onClick: () => submit({ skipped: true }) })),
        h('p', { class: 'muted small' }, '“I don’t know” helps find what’s missing. “Skip” leaves the question unanswered; skipped questions are never counted as gaps.'),
        h('p', { class: 'muted small' }, 'Need a break? Your answers are saved. ', h('a', { href: `#/topic/${topicId}` }, 'Leave for now')))));
}
