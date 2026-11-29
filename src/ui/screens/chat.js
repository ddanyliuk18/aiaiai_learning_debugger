import { h } from '../h.js';
import { icon } from '../icons.js';
import { button, sourceChip, reliabilityRater, companionBubble, simBadge, loading } from '../components.js';
import { companionSvg } from '../../companion/sprite.js';
import { line } from '../../companion/companion.js';

export function chatTab(ctx, project) {
  const { state, wf, content } = ctx;
  const ui = ctx.ui.chat || (ctx.ui.chat = { draft: '', builder: false, page: content.questionBuilder.pages[0], aspect: content.questionBuilder.aspects[0] });
  if (ctx.ui.chatPrefill) { ui.draft = ctx.ui.chatPrefill; ctx.ui.chatPrefill = null; }
  const messages = state.chats[project.id] || [];
  const c = ctx.companion();
  const busy = ctx.isBusy('chat');

  async function send(text) {
    const msg = (text ?? ui.draft).trim();
    if (!msg) return;
    ui.draft = '';
    await ctx.run('chat', () => wf.sendChat(project.id, msg), { onError: () => {} });
    requestAnimationFrame(() => document.getElementById('chat-input')?.focus());
  }

  function action(a) {
    switch (a.type) {
      case 'open_gap':
      case 'recommend_verification':
        return button(a.label, { variant: 'secondary', iconName: 'folder', onClick: () => ctx.navigate(`#/gap/${a.gapId}`) });
      case 'start_topic':
        return button(a.label, { variant: 'secondary', iconName: 'lens', onClick: () => ctx.navigate(`#/topic/${a.topicId}`) });
      case 'propose_gap':
        return button(a.label, { variant: 'secondary', iconName: 'bug', onClick: () => { const g = wf.proposeGapFromChat(project.id, a); if (g) { ctx.toast('Added as a suspected gap. Review it in its case file.'); ctx.navigate(`#/gap/${g.id}`); } } });
      case 'clarify':
        return h('div', { class: 'clarify' }, h('span', { class: 'muted small' }, a.label), h('div', { class: 'chip-group' }, (a.options || []).map((o) => button(o, { variant: 'chip', onClick: () => send(`I’m stuck on: ${o}`) }))));
      case 'open_builder':
        return button(a.label, { variant: 'quiet', iconName: 'question', onClick: () => { ui.builder = true; ctx.rerender(); } });
      default: return null;
    }
  }

  const log = h('ol', { class: 'chat-log', 'aria-live': 'polite', 'aria-label': 'Conversation' },
    h('li', { class: 'msg msg-companion' }, companionBubble(ctx, { mood: 'curious', text: project.isExample ? line('chat', c.name) : 'In demo mode I can only answer from the example lecture. Your own material isn’t analyzed yet.', size: 2, compact: true })),
    messages.map((m) => {
      if (m.role === 'student') return h('li', { class: 'msg msg-student' }, h('p', null, m.text));
      if (m.role === 'system') return h('li', { class: 'msg msg-system', role: 'alert' }, h('p', null, 'This message couldn’t be answered: ', m.text), button('Send again', { variant: 'quiet', onClick: () => { const orig = messages.find((x) => x.id === m.retryOf); if (orig) send(orig.text); } }));
      return h('li', { class: 'msg msg-companion' },
        h('div', { class: 'msg-avatar' }, companionSvg({ palette: c.palette, wearable: c.wearable, mood: 'explaining', size: 1.5 })),
        h('div', { class: 'msg-body' },
          h('p', { class: 'reading' }, m.text),
          m.externalNote ? h('p', { class: 'src src-external block' }, icon('external', { size: 10 }), m.externalNote) : null,
          h('div', { class: 'chips' },
            m.sources?.length ? m.sources.map((s) => sourceChip(s, ctx)) : (m.grounded ? null : h('span', { class: 'src src-external' }, 'Not answered from your slides')),
            m.simulated ? simBadge() : null),
          m.actions?.length ? h('div', { class: 'msg-actions' }, m.actions.map(action)) : null,
          m.grounded && m.sources?.length ? reliabilityRater(ctx, { itemId: m.id, itemKind: 'chat', projectId: project.id }) : null));
    }),
    busy ? h('li', { class: 'msg msg-companion' }, loading(`${c.name} is looking through the slides…`)) : null);

  const builder = ui.builder ? h('div', { class: 'card builder' },
    h('h3', null, 'Not sure how to ask? Build it step by step'),
    h('div', { class: 'row wrap' },
      h('label', { for: 'qb-page' }, 'On slide'),
      h('select', { id: 'qb-page', on: { change: (e) => { ui.page = Number(e.target.value); } } }, content.questionBuilder.pages.map((p) => h('option', { value: String(p), selected: p === ui.page }, String(p)))),
      h('label', { for: 'qb-aspect' }, 'I don’t understand'),
      h('select', { id: 'qb-aspect', on: { change: (e) => { ui.aspect = e.target.value; } } }, content.questionBuilder.aspects.map((a) => h('option', { value: a, selected: a === ui.aspect }, a))),
      button('Use this', { variant: 'secondary', onClick: () => { ui.draft = `On slide ${ui.page}, I don’t understand ${ui.aspect}: `; ui.builder = false; ctx.rerender(); requestAnimationFrame(() => { const el = document.getElementById('chat-input'); el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }); } }),
      button('Close', { variant: 'quiet', onClick: () => { ui.builder = false; ctx.rerender(); } }))) : null;

  const input = h('textarea', {
    id: 'chat-input', rows: '2', maxlength: '2000', value: ui.draft, placeholder: project.isExample ? 'Ask about the lecture, e.g. “why is the probability of a point 0?”' : 'Ask a question…', 'aria-label': 'Your message',
    on: {
      input: (e) => { ui.draft = e.target.value; },
      keydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } },
    },
  });

  return h('div', { class: 'chat' },
    h('p', { class: 'muted small' }, 'Answers come only from your slides, with slide numbers so you can check them. If the slides don’t cover something, the companion says so.'),
    log, builder,
    h('form', { class: 'composer', on: { submit: (e) => { e.preventDefault(); send(); } } },
      input,
      h('div', { class: 'composer-actions' },
        button('Help me phrase it', { variant: 'quiet', iconName: 'question', onClick: () => { ui.builder = !ui.builder; ctx.rerender(); } }),
        button('Send', { type: 'submit', variant: 'primary', busy, iconName: 'arrow' }))),
    h('p', { class: 'muted small' }, 'Enter to send, Shift+Enter for a new line. Chat text stays in this browser and is not part of the research data.'));
}
