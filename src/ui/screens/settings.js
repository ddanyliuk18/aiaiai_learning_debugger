import { h } from '../h.js';
import { button, field, sectionHead } from '../components.js';
import { buildParticipantExport, downloadFile } from '../../analytics/export.js';
import { saveDevConfig, switchAiMode } from '../../config.js';
import { OPERATIONS } from '../../ai/contracts.js';
import { updateParticipant } from '../../analytics/events.js';
import { participantFields, confirmParticipantCode, SESSION_LABEL } from '../participantForm.js';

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
  const pu = ctx.ui.settingsCode || (ctx.ui.settingsCode = { editing: false, code: '', kind: null, error: null, notice: null, checking: false });
  const startEdit = () => Object.assign(pu, { editing: true, code: p?.code || '', kind: p && p.kind !== 'demo' ? p.kind : null, error: null, notice: null });
  const saveCode = async () => {
    if (pu.checking) return;
    pu.checking = true; ctx.rerender();
    let chosen = null;
    try { chosen = await confirmParticipantCode(ctx, pu); } finally { pu.checking = false; }
    if (!chosen) { ctx.rerender(); document.getElementById('set-code')?.focus(); return; }
    ctx.setParticipant(updateParticipant(storage, ctx.participant(), { code: chosen.code, kind: chosen.kind, now: ctx.now() }));
    pu.editing = false;
    ctx.toast(chosen.notice || 'Participant code saved.', chosen.warn ? 'error' : 'success');
    ctx.rerender();
  };
  const removeCode = () => {
    ctx.setParticipant(updateParticipant(storage, ctx.participant(), { code: null, now: ctx.now() }));
    pu.editing = false;
    ctx.toast('Code removed. Your activity is now marked as demo data.');
    ctx.rerender();
  };
  const live = config.aiMode === 'live';

  const exportMine = () => {
    const data = buildParticipantExport({ participant: p, events: ctx.analytics.all(), state: ctx.state, appVersion: config.appVersion, now: ctx.now() });
    downloadFile(`learning-debugger-${p.participantId}-${ctx.now().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
  };
  const reset = () => ctx.openDialog('Reset all data in this browser?', h('div', null,
    h('p', null, 'This deletes your projects, case files, chat, companion settings, participant code and recorded events from this browser. It cannot be undone.'),
    p?.kind === 'study' || p?.kind === 'team' ? h('p', null, h('strong', null, p.kind === 'team' ? 'You’re testing for the team. ' : 'You’re a study participant. '), 'Download your data first if the team asked you to send it.') : null), [
    button('Delete everything', { variant: 'danger', onClick: () => { storage.clearAll(); location.hash = '#/welcome'; location.reload(); } }),
  ]);

  return h('section', { class: 'screen narrow settings', dataset: { title: 'Settings' } },
    h('h1', null, 'Settings'),
    h('section', { class: 'card' },
      sectionHead('Participation', { level: 2 }),
      p ? h('dl', { class: 'kv' },
        h('dt', null, 'Participant code'), h('dd', { id: 'set-current-code' }, p.code || 'None'),
        h('dt', null, 'Session type'), h('dd', { id: 'set-current-kind' }, SESSION_LABEL[p.kind] || SESSION_LABEL.demo,
          p.kind === 'team' ? h('span', { class: 'muted small' }, ' · not counted in research metrics') : null),
        h('dt', null, 'Data location'), h('dd', null, storage.isPersistent ? 'This browser only (localStorage)' : 'Memory only. Storage is blocked, so data is lost when you close the tab.')) : h('p', null, 'Not set up yet.'),
      p && pu.editing
        ? h('form', { class: 'code-form', novalidate: true, on: { submit: (e) => { e.preventDefault(); saveCode(); } } },
          ...participantFields(ctx, pu, { idPrefix: 'set-code', optional: false }),
          h('p', { class: 'muted small' }, 'Activity recorded before the change keeps the code and session type it was recorded with.'),
          h('div', { class: 'row' },
            button(pu.checking ? 'Checking…' : 'Save code', { variant: 'primary', type: 'submit', busy: pu.checking }),
            button('Cancel', { variant: 'quiet', disabled: pu.checking, onClick: () => { pu.editing = false; ctx.rerender(); } })))
        : null,
      h('p', { class: 'muted small' }, 'Your data lives in this browser. To share it with the research team, download it and send the file the way the team asked.'),
      h('div', { class: 'row' },
        p && !pu.editing ? button(p.code ? 'Change code or session type' : 'Add a participant code', { variant: p.code ? 'secondary' : 'primary', id: 'set-edit-code', onClick: () => { startEdit(); ctx.rerender(); } }) : null,
        p?.code && !pu.editing ? button('Remove code', { variant: 'quiet', onClick: removeCode }) : null,
        p ? button('Download my data (JSON)', { variant: 'secondary', iconName: 'doc', onClick: exportMine }) : null)),
    h('section', { class: 'card', id: 'ai-mode' },
      sectionHead('AI mode', { level: 2 }),
      h('fieldset', { class: 'choices' }, h('legend', { class: 'sr-only' }, 'AI mode'),
        h('div', { class: 'mode-options' }, [
          ['mock', 'Demo: simulated AI', 'Prepared content and fixed rules for the example lecture. Free, nothing leaves this browser.'],
          ['live', 'Live AI (OpenAI)', 'Real AI answers through the project’s server. Needs a participant code from the team. The text you submit is sent to OpenAI.'],
        ].map(([k, label, hint]) => h('label', { class: ['mode-option', config.aiMode === k && 'is-checked'] },
          h('input', { type: 'radio', name: 'ai-mode', value: k, checked: config.aiMode === k, on: { change: () => switchAiMode(storage, k) } }),
          h('span', null, h('strong', null, label), h('span', { class: 'muted small' }, hint)))))),
      live && !p?.code ? h('p', { class: 'field-error' }, 'Live AI needs a participant code: add it under Participation above.') : null,
      h('p', { class: 'muted small' }, 'Switching reloads the page. Your projects and progress stay. Live mode never falls back to simulated answers: if the server can’t answer, you’ll see an error.')),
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
      field('Simulate a failure', h('select', { id: 'dev-err', on: { change: (e) => { saveDevConfig(storage, { mockErrorOperation: e.target.value }); location.reload(); } } },
        h('option', { value: '', selected: !dev.mockErrorOperation }, 'No simulated failures'),
        Object.keys(OPERATIONS).map((op) => h('option', { value: op, selected: dev.mockErrorOperation === op }, op))), { id: 'dev-err', hint: 'Demo mode only: makes one AI operation fail, to test error states.' }),
      h('p', null, h('a', { href: '#/research' }, 'Open the research view'))));
}
