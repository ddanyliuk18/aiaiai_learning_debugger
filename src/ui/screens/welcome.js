import { h } from '../h.js';
import { pixelText } from '../pixelfont.js';
import { button, field } from '../components.js';
import { companionSvg, PALETTES } from '../../companion/sprite.js';
import { saveCompanion } from '../../companion/companion.js';
import { createParticipant } from '../../analytics/events.js';
import { participantFields, confirmParticipantCode } from '../participantForm.js';

const CHANNELS = { group_chat: 'Group chat', classmate: 'A classmate', teacher: 'Teacher or TA', social: 'Social media', other: 'Other', none: 'Prefer not to say' };

export function welcomeScreen(ctx) {
  const ui = ctx.ui.welcome || (ctx.ui.welcome = { step: 0, code: '', kind: null, channel: null, error: null, notice: null, checking: false, name: ctx.companion().name, palette: ctx.companion().palette });
  if (ctx.participant() && ui.step === 0) ui.step = 3; // already onboarded: nothing to do
  const steps = [intro, participation, meet];
  if (ui.step >= 3) {
    return h('section', { class: 'screen welcome narrow' }, h('h1', null, 'You’re all set'), h('a', { href: '#/', class: 'btn btn-primary' }, 'Go to your workspace'));
  }
  return h('section', { class: 'screen welcome narrow', dataset: { title: 'Welcome' } },
    h('ol', { class: 'stepper', 'aria-label': 'Getting started' }, ['Hello', 'Taking part', 'Your companion'].map((s, i) =>
      h('li', { class: [i === ui.step && 'is-current', i < ui.step && 'is-done'], 'aria-current': i === ui.step ? 'step' : null }, h('span', { class: 'n' }, String(i + 1)), s))),
    steps[ui.step](ctx, ui));
}

function intro(ctx, ui) {
  return h('div', { class: 'welcome-card card' },
    h('div', { class: 'welcome-hero' },
      companionSvg({ palette: ui.palette, mood: 'curious', size: 5, title: 'A small pixel moth with big eyes, curious' }),
      h('div', null,
        pixelText('AI LEARNING DEBUGGER', { scale: 2, className: 'kicker' }),
        h('h1', null, 'Let’s find the bug in your understanding.'),
        h('p', { class: 'lead' }, 'Most AI tools explain what you ask about. This one tries to work out why you’re stuck, and then checks whether the fix worked.'))),
    h('ol', { class: 'debug-steps' },
      h('li', null, h('strong', null, 'Observe.'), ' A short diagnostic. Wrong answers are clues, not grades.'),
      h('li', null, h('strong', null, 'Hypothesize.'), ' You see what we think the cause is, and the evidence for it. You decide if it’s right.'),
      h('li', null, h('strong', null, 'Fix.'), ' Explanations grounded in your slides, from a different angle whenever you need one.'),
      h('li', null, h('strong', null, 'Verify.'), ' A gap only counts as closed after a check written by the course team.')),
    h('p', { class: 'muted small' }, ctx.simulated
      ? 'This is an early research prototype built by Team 5 for testing with students. The AI is simulated in this version.'
      : 'This is an early research prototype built by Team 5. It uses a live AI model (OpenAI), which can make mistakes: check its answers against your material.'),
    h('div', { class: 'row end' }, button('Continue', { variant: 'primary', iconName: 'arrow', onClick: () => { ui.step = 1; ctx.rerender(); } })));
}

function participation(ctx, ui) {
  const finish = async (withCode) => {
    if (ui.checking) return;
    let chosen = null;
    if (withCode) {
      ui.checking = true; ctx.rerender();
      try { chosen = await confirmParticipantCode(ctx, ui); } finally { ui.checking = false; }
      if (!chosen) { ctx.rerender(); document.getElementById('pcode')?.focus(); return; }
    }
    ui.error = null;
    const p = createParticipant(ctx.storage, { code: chosen?.code || null, kind: chosen?.kind, channel: ui.channel, now: ctx.now() });
    ctx.setParticipant(p);
    ctx.touch();
    ctx.analytics.track('student_access_granted', { channel: ui.channel || 'unknown', source: 'first_app_entry', withCode: withCode }, { dedupeKey: 'access' });
    if (chosen?.notice) ctx.toast(chosen.notice, chosen.warn ? 'error' : 'success');
    ui.step = 2;
    ctx.rerender();
  };
  return h('form', { class: 'card welcome-card', novalidate: true, on: { submit: (e) => { e.preventDefault(); finish(true); } } },
    h('h1', null, 'Are you taking part in the study?'),
    ctx.config.synthetic ? h('p', { class: 'synthetic-note', role: 'note' }, h('strong', null, 'Synthetic evaluation run. '), 'This browser is used by an automated test student. Everything it does is marked synthetic and excluded from the research metrics.') : null,
    h('p', null, 'If the team gave you a participant code, enter it so your sessions can be linked across days and devices. No account, no email.'),
    ...participantFields(ctx, ui, { idPrefix: 'pcode' }),
    h('fieldset', { class: 'choices' },
      h('legend', null, 'How did you hear about us? (optional)'),
      h('div', { class: 'chip-group' }, Object.entries(CHANNELS).map(([k, label]) => h('label', { class: ['chip-radio', ui.channel === k && 'is-checked'] },
        h('input', { type: 'radio', name: 'channel', value: k, checked: ui.channel === k, on: { change: () => { ui.channel = k; ctx.rerender(); } } }), label)))),
    h('details', { class: 'privacy' },
      h('summary', null, 'What gets recorded?'),
      h('ul', null,
        h('li', null, 'Learning events: which questions you answered, which gaps you confirmed or rejected, which checks you passed.'),
        h('li', null, 'Your answers to the optional feedback form.'),
        h('li', null, 'Not recorded for research: the text of your chat messages, your written reasoning, or the content of material you upload.'),
        h('li', null, 'Internal team testing is labelled as such and kept out of the research metrics.'),
        ctx.simulated ? null : h('li', null, h('strong', null, 'Live AI: '), 'to answer you, the text you submit (answers, reasoning, chat messages and the text of material you add) is sent to OpenAI, an external AI provider. Don’t include personal information. Live AI needs a participant code from the team.'),
        h('li', null, 'Everything is stored in this browser. You can download or delete it in Settings.'))),
    h('div', { class: 'row end' },
      button('Continue without a code', { variant: 'secondary', disabled: ui.checking, onClick: () => finish(false) }),
      button(ui.checking ? 'Checking your code…' : 'Continue with my code', { variant: 'primary', type: 'submit', busy: ui.checking })));
}

function meet(ctx, ui) {
  const name = h('input', { id: 'cname', type: 'text', maxlength: '20', value: ui.name, on: { input: (e) => { ui.name = e.target.value; } } });
  const done = () => {
    const c = ctx.companion();
    saveCompanion(ctx.storage, { ...c, name: ui.name, palette: ui.palette });
    ui.step = 3;
    ctx.navigate('#/');
  };
  return h('div', { class: 'card welcome-card' },
    h('div', { class: 'welcome-hero' },
      companionSvg({ palette: ui.palette, mood: 'celebrating', size: 5, title: 'Your companion, happy to meet you' }),
      h('div', null,
        h('h1', null, 'Meet your study companion'),
        h('p', null, 'A small debug moth. In 1947, engineers found a real moth stuck in the Harvard Mark II computer and taped it into their logbook as the “first actual case of bug being found”. This one helps you find bugs in understanding.'),
        h('p', { class: 'muted small' }, 'Optional. You can change all of this later.'))),
    field('Name', name, { id: 'cname' }),
    h('fieldset', { class: 'choices' }, h('legend', null, 'Wing colour'),
      h('div', { class: 'swatches' }, Object.entries(PALETTES).map(([k, p]) => h('label', { class: ['swatch-radio', ui.palette === k && 'is-checked'], title: p.label },
        h('input', { type: 'radio', name: 'palette', value: k, checked: ui.palette === k, on: { change: () => { ui.palette = k; ui.name = name.value; ctx.rerender(); } } }),
        h('span', { class: 'swatch-chip', style: { background: p.wing, 'border-color': p.dark } }), h('span', { class: 'sr-only' }, p.label))))),
    h('div', { class: 'row end' },
      button('Skip', { variant: 'quiet', onClick: () => { ui.step = 3; ctx.navigate('#/'); } }),
      button('Start learning', { variant: 'primary', iconName: 'arrow', onClick: done })));
}
