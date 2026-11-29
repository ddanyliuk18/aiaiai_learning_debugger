import { h } from '../h.js';
import { button, field, sectionHead } from '../components.js';
import { buildParticipantExport, downloadFile } from '../../analytics/export.js';
import { saveDevConfig } from '../../config.js';
import { OPERATIONS } from '../../ai/contracts.js';

export function settingsScreen(ctx) {
  const { storage, config } = ctx;
  const p = ctx.participant();
  const prefs = storage.get('prefs') || {};
  const setPref = (patch) => {
    const next = { ...(storage.get('prefs') || {}), ...patch };
    storage.set('prefs', next);
    document.documentElement.dataset.motion = next.reduceMotion ? 'reduce' : 'auto';
    if (next.theme && next.theme !== 'auto') document.documentElement.dataset.theme = next.theme; else delete document.documentElement.dataset.theme;
    ctx.rerender();
  };
  const dev = storage.get('devConfig') || {};

  const exportMine = () => {
    const data = buildParticipantExport({ participant: p, events: ctx.analytics.all(), state: ctx.state, appVersion: config.appVersion, now: ctx.now() });
    downloadFile(`learning-debugger-${p.participantId}-${ctx.now().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
  };
  const reset = () => ctx.openDialog('Reset all data in this browser?', h('div', null,
    h('p', null, 'This deletes your projects, case files, chat, companion settings, participant code and recorded events from this browser. It cannot be undone.'),
    p?.kind === 'study' ? h('p', null, h('strong', null, 'You’re a study participant. '), 'Download your data first if the team asked you to send it.') : null), [
    button('Delete everything', { variant: 'danger', onClick: () => { storage.clearAll(); location.hash = '#/welcome'; location.reload(); } }),
  ]);

  return h('section', { class: 'screen narrow settings', dataset: { title: 'Settings' } },
    h('h1', null, 'Settings'),
    h('section', { class: 'card' },
      sectionHead('Participation', { level: 2 }),
      p ? h('dl', { class: 'kv' },
        h('dt', null, 'Taking part as'), h('dd', null, p.kind === 'study' ? p.participantId : 'Exploring (demo data, no code)'),
        h('dt', null, 'Data location'), h('dd', null, storage.isPersistent ? 'This browser only (localStorage)' : 'Memory only. Storage is blocked, so data is lost when you close the tab.')) : h('p', null, 'Not set up yet.'),
      h('p', { class: 'muted small' }, 'Your data lives in this browser. To share it with the research team, download it and send the file the way the team asked.'),
      h('div', { class: 'row' }, p ? button('Download my data (JSON)', { variant: 'secondary', iconName: 'doc', onClick: exportMine }) : null)),
    h('section', { class: 'card' },
      sectionHead('Display', { level: 2 }),
      h('fieldset', { class: 'choices' }, h('legend', null, 'Theme'),
        h('div', { class: 'chip-group' }, [['auto', 'Match system'], ['light', 'Day'], ['dark', 'Night']].map(([k, label]) => h('label', { class: ['chip-radio', (prefs.theme || 'auto') === k && 'is-checked'] },
          h('input', { type: 'radio', name: 'theme', checked: (prefs.theme || 'auto') === k, on: { change: () => setPref({ theme: k }) } }), label)))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!prefs.reduceMotion, on: { change: (e) => setPref({ reduceMotion: e.target.checked }) } }), 'Reduce motion (your system setting is always respected too)')),
    h('section', { class: 'card' },
      sectionHead('Reset', { level: 2 }),
      h('p', null, 'Start over with a clean example project.'),
      button('Reset demo data…', { variant: 'danger', onClick: reset })),
    h('details', { class: 'card dev' },
      h('summary', null, h('h2', null, 'Developer options')),
      h('p', { class: 'muted small' }, 'For the team. Changes apply after reloading.'),
      field('AI mode', h('select', { id: 'dev-ai', on: { change: (e) => { saveDevConfig(storage, { aiMode: e.target.value }); location.reload(); } } },
        h('option', { value: 'mock', selected: config.aiMode === 'mock' }, 'Demo: simulated AI (no key needed)'),
        h('option', { value: 'live', selected: config.aiMode === 'live' }, 'Live: server endpoint /api/ai')), { id: 'dev-ai', hint: 'Live mode never falls back to simulated answers. If the server is not configured, you’ll see errors.' }),
      field('Simulate a failure', h('select', { id: 'dev-err', on: { change: (e) => { saveDevConfig(storage, { mockErrorOperation: e.target.value }); location.reload(); } } },
        h('option', { value: '', selected: !dev.mockErrorOperation }, 'No simulated failures'),
        Object.keys(OPERATIONS).map((op) => h('option', { value: op, selected: dev.mockErrorOperation === op }, op))), { id: 'dev-err', hint: 'Demo mode only: makes one AI operation fail, to test error states.' }),
      h('p', null, h('a', { href: '#/research' }, 'Open the research view'))));
}
