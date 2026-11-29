// Participant code + session type, shared by onboarding (welcome) and Settings → Participation.
// Codes are normalized (see domain/participantCode.js); in live mode they are confirmed with the
// server before they are saved, so a tester learns about a wrong code right away.

import { h } from './h.js';
import { field } from './components.js';
import { checkParticipantCode } from '../domain/participantCode.js';
import { describeAIError } from '../ai/service.js';

export const SESSION_LABEL = {
  team: 'Internal team testing',
  study: 'Formal research session',
  synthetic: 'Synthetic evaluation (automated)',
  demo: 'Exploring (demo data)',
};

/** Session types offered: a synthetic evaluation run (`?synthetic=1`) offers only 'synthetic'. */
export const offeredKinds = (ctx) => (ctx.config.synthetic ? ['synthetic'] : ['team', 'study']);

const SESSION_HINT = {
  team: 'You’re on the course team, trying the app. Your activity is kept apart and never counts toward the research metrics.',
  study: 'You’re a study participant. Your learning activity counts toward the team’s research (no chat text, no material content).',
  synthetic: 'An automated test student run by the team’s evaluation tool. Marked synthetic everywhere and never counted as research data.',
};

const ERRORS = {
  empty: 'Enter the code the team sent you, or continue without one.',
  non_latin: 'Codes use Latin letters only. Switch your keyboard to English and type the code again.',
  format: 'That doesn’t look like a participant code: codes are 3–40 Latin letters, digits and dashes, like T5-K7Q2. Check the code the team sent you.',
};

/** ui: { code, kind, error, notice, checking } */
export function participantFields(ctx, ui, { idPrefix = 'pcode', optional = true } = {}) {
  const kinds = offeredKinds(ctx);
  if (kinds.length === 1) ui.kind = kinds[0];
  const preview = h('p', { class: 'muted small', id: `${idPrefix}-read`, 'aria-live': 'polite' });
  const showPreview = (raw) => {
    const { code } = checkParticipantCode(raw);
    preview.textContent = code && code !== String(raw).trim() ? `We’ll read this as ${code}.` : '';
  };
  const input = h('input', {
    id: idPrefix, type: 'text', value: ui.code || '', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters',
    maxlength: '60', placeholder: 'e.g. T5-K7Q2', 'aria-invalid': ui.error ? 'true' : null,
    'aria-describedby': `${idPrefix}-hint ${idPrefix}-read` + (ui.error ? ` ${idPrefix}-err` : ''),
    on: { input: (e) => { ui.code = e.target.value; showPreview(e.target.value); } },
  });
  showPreview(ui.code || '');
  return [
    field(optional ? 'Participant code (optional)' : 'Participant code', input, { id: idPrefix, hint: 'From the team, e.g. T5-K7Q2. Upper or lower case both work. Without a code, your activity is marked as demo data.' }),
    preview,
    h('fieldset', { class: 'choices session-kind' },
      h('legend', null, 'With a code, this is…'),
      h('div', { class: 'kind-options' }, kinds.map((k) => h('label', { class: ['kind-option', ui.kind === k && 'is-checked'] },
        h('input', { type: 'radio', name: `${idPrefix}-kind`, value: k, checked: ui.kind === k, on: { change: () => { ui.kind = k; ui.error = null; ctx.rerender(); } } }),
        h('span', null, h('strong', null, SESSION_LABEL[k]), h('span', { class: 'muted small' }, SESSION_HINT[k])))))),
    ui.error ? h('p', { class: 'field-error', id: `${idPrefix}-err`, role: 'alert' }, ui.error) : null,
    ui.notice ? h('p', { class: 'muted small', role: 'status' }, ui.notice) : null,
  ];
}

/**
 * Validates the code and session type and, in live mode, asks the server whether the code is
 * accepted. Returns { code, kind, notice, warn } or null (with ui.error set).
 */
export async function confirmParticipantCode(ctx, ui) {
  const checked = checkParticipantCode(ui.code);
  ui.error = null;
  ui.notice = null;
  if (!checked.ok) { ui.error = ERRORS[checked.reason]; return null; }
  const kinds = offeredKinds(ctx);
  if (kinds.length === 1) ui.kind = kinds[0];
  if (!kinds.includes(ui.kind)) { ui.error = 'Choose whether this is internal team testing or a formal research session.'; return null; }
  ui.code = checked.code;
  let warn = false;
  if (ctx.ai.checkAccess) {
    try {
      const { model } = await ctx.ai.checkAccess(checked.code);
      ui.notice = `Code accepted for live AI${model ? ` (${model})` : ''}.`;
    } catch (err) {
      if (err.code === 'unauthorized') {
        ui.error = `The server doesn’t accept ${checked.code} for live AI. Check the code with the team, or continue without a code in demo mode.`;
        return null;
      }
      // Live AI is off, paused or unreachable: the code is still valid for the study, so keep it.
      ui.notice = `Code saved. Live AI can’t be confirmed right now (${describeAIError(err).title}).`;
      warn = true;
    }
  }
  return { code: checked.code, kind: ui.kind, notice: ui.notice, warn };
}
