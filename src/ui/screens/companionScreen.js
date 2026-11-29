import { h } from '../h.js';
import { pixelText } from '../pixelfont.js';
import { button, field } from '../components.js';
import { companionSvg, PALETTES, WEARABLES, MOODS } from '../../companion/sprite.js';
import { DECOR, saveCompanion } from '../../companion/companion.js';
import { studyCorner } from '../../companion/scene.js';
import { GAP_STATUS, TOPIC_STATUS } from '../../domain/model.js';

const MOOD_LABEL = { idle: 'Idle', curious: 'Curious', reading: 'Reading', thinking: 'Thinking', investigating: 'Investigating', explaining: 'Explaining', waiting: 'Waiting', celebrating: 'Celebrating', encouraging: 'Encouraging' };

export function companionScreen(ctx) {
  const prefs = ctx.companion();
  const ui = ctx.ui.comp || (ctx.ui.comp = { mood: 'idle' });
  const update = (patch) => { saveCompanion(ctx.storage, { ...ctx.companion(), ...patch }); ctx.rerender(); };
  const gaps = Object.values(ctx.state.gaps);
  const open = gaps.filter((g) => [GAP_STATUS.CONFIRMED, GAP_STATUS.INVESTIGATING, GAP_STATUS.READY].includes(g.status)).length;
  const closed = gaps.filter((g) => g.status === GAP_STATUS.RESOLVED).length;
  const done = Object.values(ctx.state.topics).filter((t) => t.status === TOPIC_STATUS.COMPLETED).length;

  const radioGroup = (legend, name, options, current, onPick, render) => h('fieldset', { class: 'choices' }, h('legend', null, legend),
    h('div', { class: 'chip-group' }, Object.entries(options).map(([k, label]) => h('label', { class: ['chip-radio', current === k && 'is-checked'] },
      h('input', { type: 'radio', name, value: k, checked: current === k, dataset: { focus: `${name}-${k}` }, on: { change: () => onPick(k) } }), render ? render(k, label) : label))));

  const nameInput = h('input', { id: 'comp-name', type: 'text', maxlength: '20', value: prefs.name, on: { change: (e) => update({ name: e.target.value }) } });

  return h('section', { class: 'screen companion-screen', dataset: { title: prefs.name } },
    pixelText('COMPANION', { scale: 2, className: 'kicker' }),
    h('h1', null, `${prefs.name}’s corner`),
    h('p', { class: 'muted' }, 'Everything here is cosmetic and available from the start. Nothing is unlocked by answers, ratings or time spent, so it can’t influence the study.'),
    h('div', { class: 'comp-grid' },
      h('div', { class: 'card comp-preview' },
        h('div', { class: 'comp-sprite' }, companionSvg({ palette: prefs.palette, wearable: prefs.wearable, mood: ui.mood, size: 6, title: `${prefs.name}, ${MOOD_LABEL[ui.mood].toLowerCase()}` })),
        h('label', { for: 'mood-pick', class: 'small' }, 'Preview a mood'),
        h('select', { id: 'mood-pick', on: { change: (e) => { ui.mood = e.target.value; ctx.rerender(); } } }, MOODS.map((m) => h('option', { value: m, selected: m === ui.mood }, MOOD_LABEL[m]))),
        h('div', { class: 'corner-scene small-scene' }, studyCorner({ companion: prefs, mood: 'idle', openCases: open, closedCases: closed, topicsDone: done, label: 'Preview of the study corner' }))),
      h('div', { class: 'card comp-form' },
        field('Name', nameInput, { id: 'comp-name', hint: 'Up to 20 characters.' }),
        h('fieldset', { class: 'choices' }, h('legend', null, 'Wing colour'),
          h('div', { class: 'swatches' }, Object.entries(PALETTES).map(([k, p]) => h('label', { class: ['swatch-radio', prefs.palette === k && 'is-checked'], title: p.label },
            h('input', { type: 'radio', name: 'palette', value: k, checked: prefs.palette === k, dataset: { focus: `pal-${k}` }, on: { change: () => update({ palette: k }) } }),
            h('span', { class: 'swatch-chip', style: { background: p.wing, 'border-color': p.dark } }), h('span', { class: 'swatch-name' }, p.label))))),
        radioGroup('Accessory', 'wearable', Object.fromEntries(Object.entries(WEARABLES).map(([k, v]) => [k, v.label])), prefs.wearable, (k) => update({ wearable: k })),
        ...Object.entries(DECOR).map(([key, d]) => radioGroup(d.label, `decor-${key}`, d.options, prefs.decor[key], (k) => update({ decor: { ...prefs.decor, [key]: k } }))),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: prefs.quiet, on: { change: (e) => update({ quiet: e.target.checked }) } }), 'Quiet mode: hide speech bubbles'),
        h('div', { class: 'row' }, button('Reset to default', { variant: 'quiet', onClick: () => { ctx.storage.remove('companion'); ctx.rerender(); } })))));
}
