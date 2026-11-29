// Reusable UI pieces. All text goes through h(), so nothing is ever parsed as HTML.

import { h } from './h.js';
import { icon, STATUS_ICON } from './icons.js';
import { pixelText } from './pixelfont.js';
import { companionSvg } from '../companion/sprite.js';
import { GAP_STATUS_LABEL, CAUSES, CERTAINTY } from '../domain/model.js';
import { describeAIError } from '../ai/service.js';

export function button(label, { onClick, variant = 'secondary', iconName = null, disabled = false, busy = false, type = 'button', ariaLabel = null, className = '', ariaPressed = null, id = null, focusKey = null } = {}) {
  return h('button', {
    type, id, class: ['btn', `btn-${variant}`, busy && 'is-busy', className],
    dataset: { focus: focusKey || `b:${label}` },
    disabled: disabled || busy, 'aria-label': ariaLabel, 'aria-busy': busy ? 'true' : null,
    'aria-pressed': ariaPressed == null ? null : String(ariaPressed),
    on: onClick ? { click: onClick } : null,
  }, iconName ? icon(iconName, { size: 14 }) : null, h('span', null, label));
}

export function linkButton(label, href, { variant = 'secondary', iconName = null, className = '' } = {}) {
  return h('a', { href, class: ['btn', `btn-${variant}`, className] }, iconName ? icon(iconName, { size: 14 }) : null, h('span', null, label));
}

export function statusBadge(status) {
  return h('span', { class: ['badge', `st-${status}`] }, icon(STATUS_ICON[status] || 'dot', { size: 12 }), GAP_STATUS_LABEL[status] || status);
}

export function causeTag(cause) {
  const c = CAUSES[cause];
  if (!c) return null;
  return h('span', { class: ['tag', `cause-${cause}`], title: c.hint }, c.label);
}

export function certaintyMeter(level) {
  const c = CERTAINTY[level] || CERTAINTY.low;
  return h('span', { class: 'certainty', title: c.hint },
    h('span', { class: 'certainty-pips', 'aria-hidden': 'true' }, [1, 2, 3].map((i) => h('i', { class: i <= c.level ? 'on' : '' }))),
    h('span', null, `Certainty: ${c.label.toLowerCase()}`));
}

export function simBadge(text = 'Simulated demo AI') {
  return h('span', { class: 'sim-badge', title: 'Produced by the demo AI from team-prepared content, not by a live model.' }, icon('sparkle', { size: 10 }), text);
}

/** Source reference. Material refs open the slide viewer; external ones are labelled. */
export function sourceChip(ref, ctx) {
  if (!ref) return null;
  if (ref.kind === 'external') return h('span', { class: 'src src-external' }, icon('external', { size: 10 }), ref.label || 'Not from your slides');
  return h('button', {
    type: 'button', class: 'src src-slide', 'aria-label': `Open ${ref.label}`,
    on: { click: () => ctx.openSlide(ref.page) },
  }, icon('slide', { size: 10 }), ref.label);
}

export function pixelLabel(text, scale = 2, className = '') {
  return pixelText(text, { scale, className });
}

export function companionBubble(ctx, { mood = 'idle', text, size = 3, compact = false }) {
  const c = ctx.companion();
  const quiet = c.quiet;
  return h('div', { class: ['companion-row', compact && 'is-compact'] },
    h('div', { class: 'companion-avatar' }, companionSvg({ palette: c.palette, wearable: c.wearable, mood, size, title: `${c.name}, your study companion (${mood})` })),
    text && !quiet ? h('div', { class: 'bubble' }, h('span', { class: 'bubble-name' }, c.name), h('p', null, text)) : null,
  );
}

export function loading(text = 'Working…') {
  return h('div', { class: 'loading', role: 'status' }, h('span', { class: 'px-spinner', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('span', null, text));
}

export function errorPanel(err, { onRetry = null, extra = null } = {}) {
  const d = describeAIError(err);
  const msg = err?.name === 'UserError' ? { title: 'Check this', body: err.message, retryable: false } : d;
  return h('div', { class: 'panel-error', role: 'alert' },
    h('strong', null, msg.title), h('p', null, msg.body),
    h('div', { class: 'row' }, msg.retryable && onRetry ? button('Try again', { onClick: onRetry, variant: 'secondary' }) : null, extra));
}

export function emptyState({ title, body, action = null, iconName = 'cloud' }) {
  return h('div', { class: 'empty' }, icon(iconName, { size: 32, className: 'empty-icon' }), h('h3', null, title), body ? h('p', null, body) : null, action);
}

export function sectionHead(title, { kicker = null, actions = null, level = 2, id = null } = {}) {
  return h('div', { class: 'section-head' },
    h('div', null, kicker ? pixelLabel(kicker, 2, 'kicker') : null, h(`h${level}`, { id }, title)),
    actions ? h('div', { class: 'row' }, actions) : null);
}

export function progressBar(fraction, label) {
  const pct = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
  return h('div', { class: 'pbar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct), 'aria-label': label },
    h('i', { style: { width: pct + '%' } }));
}

/** Reliable / not reliable rating (A3 Card #4). Neutral wording; no rewards. */
export function reliabilityRater(ctx, { itemId, itemKind, gapId = null, projectId = null }) {
  const wrap = h('div', { class: 'rater' });
  const reasons = { no_source: 'No source given', mismatch: 'Doesn’t match my slides', wrong: 'Looks wrong', vague: 'Too vague', other: 'Other' };
  function render() {
    const r = ctx.state.ratings[itemId];
    // replaceChildren() would print null as text, so filter it out
    wrap.replaceChildren(...[
      h('span', { class: 'rater-q', id: `rq-${itemId}` }, 'Is this answer reliable?'),
      h('div', { class: 'row', role: 'group', 'aria-labelledby': `rq-${itemId}` },
        button('Reliable', { variant: 'chip', ariaPressed: r?.rating === 'reliable', onClick: () => { ctx.wf.rateReliability(itemId, { itemKind, rating: 'reliable', gapId, projectId }); render(); } }),
        button('Not reliable', { variant: 'chip', ariaPressed: r?.rating === 'not_reliable', onClick: () => { ctx.wf.rateReliability(itemId, { itemKind, rating: 'not_reliable', gapId, projectId }); render(); } }),
      ),
      r?.rating === 'not_reliable' ? h('div', { class: 'rater-reason' },
        h('span', { class: 'muted small' }, 'Optional: why?'),
        h('div', { class: 'row' }, Object.entries(reasons).map(([code, label]) => button(label, {
          variant: 'chip', ariaPressed: r.reasonCode === code,
          onClick: () => { ctx.wf.rateReliability(itemId, { itemKind, rating: 'not_reliable', reasonCode: code, gapId, projectId }); render(); },
        }))),
      ) : null,
      r ? h('span', { class: 'muted small', role: 'status' }, 'Thanks, noted.') : null,
    ].filter(Boolean));
  }
  render();
  return wrap;
}

export function tabs(items, active) {
  return h('nav', { class: 'tabs', 'aria-label': 'Project sections' },
    items.map((t) => h('a', { href: t.href, class: ['tab', t.key === active && 'is-active'], 'aria-current': t.key === active ? 'page' : null }, icon(t.icon, { size: 14 }), t.label)));
}

export function field(label, control, { hint = null, id } = {}) {
  return h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null);
}

export function formatDate(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); } catch { return iso; }
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return iso; }
}
