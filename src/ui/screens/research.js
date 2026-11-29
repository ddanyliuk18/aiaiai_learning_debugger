// Researcher / developer view. Local-only: it reads events stored in THIS browser plus any
// participant exports and team-sheet CSVs the researcher loads. It is not an access-controlled
// dashboard and must not be used to host real participant data on shared devices.

import { h } from '../h.js';
import { button, sectionHead, formatDateTime, emptyState } from '../components.js';
import { computeMetrics, dataCompleteness, weeksInData } from '../../analytics/metrics.js';
import { eventsToCsv, participantsToCsv, metricsToCsv, downloadFile, parseManualCsv, MANUAL_CSV_TEMPLATE } from '../../analytics/export.js';
import { EVENT_CATALOG } from '../../analytics/events.js';

const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);

export function researchScreen(ctx) {
  const { analytics, storage, state, wf } = ctx;
  const ui = ctx.ui.research || (ctx.ui.research = { includeDemo: false, week: null, tab: 'metrics', importMsg: null, bankMsg: null });
  const manual = storage.get('manualResearch') || { participants: {} };
  const events = analytics.all();
  // Synthetic evaluation students never count, not even with demo activity included.
  ui.syntheticCount = events.filter((e) => e.participantKind === 'synthetic').length;
  const scoped = events.filter((e) => e.participantKind !== 'synthetic' && (ui.includeDemo || e.participantKind === 'study'));
  const weeks = weeksInData(scoped);
  if (!ui.week && weeks.length) ui.week = weeks[0].key;
  const week = weeks.find((w) => w.key === ui.week) || null;
  const m = computeMetrics({ events, manual, week, includeDemo: ui.includeDemo, now: ctx.now() });

  const readFile = (accept, onText) => {
    const input = h('input', { type: 'file', accept, class: 'sr-only', on: { change: async (e) => { const f = e.target.files?.[0]; if (f) onText(await f.text(), f.name); e.target.value = ''; } } });
    document.body.appendChild(input); input.click(); setTimeout(() => input.remove(), 60000);
  };

  const importExports = () => readFile('application/json,.json', (text, name) => {
    try {
      const data = JSON.parse(text);
      const list = data.kind === 'ald-participant-export' ? data.events : Array.isArray(data) ? data : data.events;
      if (!Array.isArray(list)) throw new Error('No events found.');
      const added = analytics.importEvents(list);
      ui.importMsg = `${name}: ${added} new event(s) imported${list.length - added ? `, ${list.length - added} already known or invalid` : ''}.`;
    } catch (err) { ui.importMsg = `${name}: could not import (${err.message}).`; }
    ctx.rerender();
  });
  const importManual = () => readFile('text/csv,.csv', (text, name) => {
    const r = parseManualCsv(text);
    if (!r.ok) ui.importMsg = `${name}: ${r.error}`;
    else { storage.set('manualResearch', { participants: { ...manual.participants, ...r.participants }, importedAt: ctx.now() }); ui.importMsg = `${name}: ${Object.keys(r.participants).length} participant row(s) loaded.`; }
    ctx.rerender();
  });
  const importBank = () => readFile('application/json,.json', (text, name) => {
    try {
      const r = wf.importFormalBank(JSON.parse(text));
      ui.bankMsg = r.ok ? `${name}: ${r.items.length} team item(s) loaded. The new bank replaces the previous one.` : `${name}: not loaded. ${r.errors.slice(0, 5).join(' ')}`;
    } catch (err) { ui.bankMsg = `${name}: invalid JSON (${err.message}).`; }
    ctx.rerender();
  });

  const head = h('header', null,
    h('h1', null, 'Research view'),
    h('div', { class: 'callout callout-warn' },
      h('p', null, h('strong', null, 'Local developer view. '), 'It shows data stored in this browser plus files you load. It has no access control, so don’t use it to keep real participant data on a shared device. A protected server-side dashboard is required for live research data (see docs/RESEARCH_AND_METRICS.md).')),
    h('div', { class: 'row wrap research-controls' },
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: ui.includeDemo, on: { change: (e) => { ui.includeDemo = e.target.checked; ui.week = null; ctx.rerender(); } } }), 'Include demo and internal-testing activity (not study data)'),
      weeks.length ? h('label', null, 'Week ', h('select', { on: { change: (e) => { ui.week = e.target.value; ctx.rerender(); } } }, weeks.map((w) => h('option', { value: w.key, selected: w.key === ui.week }, `${w.key} (from ${w.start.slice(0, 10)})`)))) : null),
    h('nav', { class: 'tabs', 'aria-label': 'Research sections' }, [['metrics', 'A3 metrics'], ['participants', 'Participants'], ['verification', 'Formal recheck'], ['data', 'Data & export']].map(([k, label]) =>
      h('button', { type: 'button', class: ['tab', ui.tab === k && 'is-active'], 'aria-pressed': String(ui.tab === k), on: { click: () => { ui.tab = k; ctx.rerender(); } } }, label))),
    ui.importMsg ? h('p', { class: 'callout', role: 'status' }, ui.importMsg) : null);

  let body;
  if (ui.tab === 'metrics') body = metricsTab(m, ui);
  else if (ui.tab === 'participants') body = participantsTab(m);
  else if (ui.tab === 'verification') body = verificationTab(ctx, ui, importBank);
  else body = dataTab(ctx, m, events, { importExports, importManual, manual });

  return h('section', { class: 'screen research', dataset: { title: 'Research view' } }, head, body);
}

function metricsTab(m, ui) {
  const synthNote = ui.syntheticCount ? h('p', { class: 'muted small', id: 'synthetic-excluded' }, `${ui.syntheticCount} event(s) from synthetic evaluation students are excluded from every metric.`) : null;
  if (!m.scope.participantCount) {
    return h('div', null, synthNote, emptyState({ title: 'No study data yet', body: ui.includeDemo ? 'No activity recorded at all.' : 'No study participants have activity in this browser. Load participant exports in “Data & export”, or include demo and internal-testing activity to check the calculations.', iconName: 'chart' }));
  }
  return h('div', null,
    synthNote,
    h('p', { class: 'muted small' }, `${m.scope.participantCount} participant(s) in scope${m.scope.includeDemo ? ', including demo and internal-testing activity' : ''}. Targets are goals from Team5_A3.pdf, not results. With five students, one person moves a rate by 20 points.`),
    h('div', { class: 'metric-grid' }, m.cards.map((c) => h('article', { class: ['metric', `ms-${c.status}`] },
      h('header', null, h('span', { class: 'metric-n' }, `#${c.card}`), h('h3', null, c.name)),
      h('div', { class: 'metric-values' },
        h('div', null, h('span', { class: 'label' }, 'Measured'), h('strong', { class: 'value' }, c.status === 'measured' ? (c.target?.kind === 'count' ? (Number.isInteger(c.value) ? String(c.value) : c.value.toFixed(2)) : pct(c.value)) : c.status === 'manual_missing' ? 'manual' : c.status === 'insufficient_data' ? 'no data' : '—'),
          c.denominator != null && c.status === 'measured' ? h('span', { class: 'muted small' }, ` ${c.numerator} / ${c.denominator}`) : null),
        h('div', null, h('span', { class: 'label' }, 'Target'), h('span', null, c.target?.label))),
      c.breakdown ? h('p', { class: 'small' }, Object.entries(c.breakdown).map(([k, v]) => `${k}: ${v}`).join(' · ') || '—') : null,
      h('p', { class: 'muted small' }, 'Source: ', c.source),
      c.notes.length ? h('ul', { class: 'notes small' }, c.notes.map((n) => h('li', null, n))) : null))));
}

function participantsTab(m) {
  if (!m.participants.length) return emptyState({ title: 'No participants', body: 'Nothing recorded yet in this scope.' });
  return h('div', null,
    sectionHead('Data completeness', { level: 2 }),
    h('ul', { class: 'completeness' }, dataCompleteness(m.participants).map((d) => h('li', null, h('span', null, d.label), h('strong', null, `${d.count} / ${d.total}`)))),
    sectionHead('Participants', { level: 2 }),
    h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', null, h('tr', null, ['Participant', 'Kind', 'Access', 'Channel', 'Sessions', 'Diagnostics', 'Topics done', 'Flagged', 'Confirmed', 'Rejected', 'Formally closed', 'Practice', 'Forms', 'Last seen'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', null, m.participants.map((p) => h('tr', null,
        h('th', { scope: 'row' }, p.id), h('td', null, p.kind), h('td', null, formatDateTime(p.accessAt)), h('td', null, p.channel || '—'),
        ...['sessions', 'diagnosticsCompleted', 'topicsCompleted', 'gapsFlagged', 'gapsConfirmed', 'gapsRejected', 'formallyClosed', 'practiceAttempts', 'surveys'].map((k) => h('td', null, String(p.summary[k]))),
        h('td', null, formatDateTime(p.summary.lastSeen))))))));
}

function verificationTab(ctx, ui, importBank) {
  const { state, wf, content } = ctx;
  const bank = state.formalBank;
  const diagnosable = Object.entries(content.concepts).filter(([, c]) => c.diagnosable);
  const pending = Object.values(state.formalAttempts).filter((a) => a.result === 'pending_review');
  const template = {
    _instructions: 'Replace the placeholder items with questions written by the team. Keep the existing items you still want: an import replaces the whole bank. Valid conceptIds: ' + diagnosable.map(([id]) => id).join(', '),
    items: [
      { id: 'FR-REPLACE-1', conceptIds: ['interval-prob'], type: 'mcq', prompt: 'REPLACE WITH A TEAM-WRITTEN QUESTION', options: [{ id: 'a', text: 'option A' }, { id: 'b', text: 'option B' }, { id: 'c', text: 'option C' }], correct: 'a', authoredBy: 'team', source: 'team sheet' },
      { id: 'FR-REPLACE-2', conceptIds: ['algebra-closure'], type: 'open', prompt: 'REPLACE WITH A TEAM-WRITTEN OPEN QUESTION', rubric: 'What a correct answer must contain (for the reviewing researcher).', authoredBy: 'team', source: 'team sheet' },
    ],
  };
  return h('div', null,
    h('p', null, 'Formal recheck items count toward Card #6. They must be written by the team (not AI-generated). Each item is single-use per participant.'),
    sectionHead('Coverage', { level: 2 }),
    h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Root concept'), h('th', { scope: 'col' }, 'Team items'), h('th', { scope: 'col' }, 'Mapping'))),
      h('tbody', null, diagnosable.map(([id, c]) => {
        const items = bank.items.filter((i) => i.conceptIds.includes(id));
        return h('tr', null, h('th', { scope: 'row' }, c.name), h('td', null, items.length ? items.map((i) => i.id).join(', ') : h('span', { class: 'warn-text' }, 'none: cannot be formally closed')), h('td', null, items.map((i) => i.mappingStatus).join(', ') || '—'));
      })))),
    h('p', { class: 'muted small' }, `Bank version: ${bank.version || '—'}${bank.importedAt ? ` · imported ${formatDateTime(bank.importedAt)}` : ' · from prototype2.html'}`),
    h('div', { class: 'row wrap' },
      button('Import team bank (JSON)', { variant: 'secondary', iconName: 'upload', onClick: importBank }),
      button('Download template', { variant: 'quiet', onClick: () => downloadFile('formal-recheck-template.json', JSON.stringify(template, null, 2), 'application/json') }),
      button('Download current bank', { variant: 'quiet', onClick: () => downloadFile('formal-recheck-bank.json', JSON.stringify({ items: bank.items }, null, 2), 'application/json') })),
    ui.bankMsg ? h('p', { class: 'callout', role: 'status' }, ui.bankMsg) : null,
    sectionHead('Waiting for researcher review', { level: 2 }),
    pending.length ? h('ul', { class: 'plain' }, pending.map((a) => {
      const item = bank.items.find((i) => i.id === a.itemId);
      return h('li', { class: 'card review-item' },
        h('p', null, h('strong', null, a.itemId), ` · ${wf.conceptName(a.conceptId)} · ${formatDateTime(a.attemptedAt)}`),
        h('p', null, 'Question: ', item?.prompt || '—'), h('p', null, 'Rubric: ', item?.rubric || '—'),
        h('blockquote', null, a.text || '(no text)'),
        h('div', { class: 'row' }, button('Approve: passed', { variant: 'primary', onClick: () => { wf.reviewFormal(a.id, true); ctx.rerender(); } }), button('Not passed', { variant: 'secondary', onClick: () => { wf.reviewFormal(a.id, false); ctx.rerender(); } })));
    })) : h('p', { class: 'muted' }, 'Nothing to review.'),
    h('p', { class: 'muted small' }, 'In this local view you can only review answers given in this browser. In the live system, reviews happen on the protected server.'));
}

function dataTab(ctx, m, events, { importExports, importManual, manual }) {
  const stamp = ctx.now().slice(0, 10);
  return h('div', null,
    sectionHead('Load data', { level: 2 }),
    h('div', { class: 'row wrap' },
      button('Import participant exports (JSON)', { variant: 'secondary', iconName: 'upload', onClick: importExports }),
      button('Import team sheet (CSV)', { variant: 'secondary', iconName: 'upload', onClick: importManual }),
      button('CSV template', { variant: 'quiet', onClick: () => downloadFile('team-sheet-template.csv', MANUAL_CSV_TEMPLATE, 'text/csv') })),
    h('p', { class: 'muted small' }, `Team sheet rows loaded: ${Object.keys(manual.participants || {}).length}. Used for access dates (Card #14), channels (#9), invites (#11) and paid-pilot intent (#12).`),
    sectionHead('Export', { level: 2 }),
    h('div', { class: 'row wrap' },
      button('Events (CSV)', { variant: 'secondary', onClick: () => downloadFile(`events-${stamp}.csv`, eventsToCsv(events), 'text/csv') }),
      button('Events (JSON)', { variant: 'secondary', onClick: () => downloadFile(`events-${stamp}.json`, JSON.stringify(events, null, 2), 'application/json') }),
      button('Participants (CSV)', { variant: 'secondary', onClick: () => downloadFile(`participants-${stamp}.csv`, participantsToCsv(m.participants), 'text/csv') }),
      button('A3 metrics (CSV)', { variant: 'secondary', onClick: () => downloadFile(`a3-metrics-${stamp}.csv`, metricsToCsv(m.cards), 'text/csv') }),
      button('Survey answers (JSON)', { variant: 'secondary', onClick: () => downloadFile(`surveys-${stamp}.json`, JSON.stringify(Object.values(ctx.state.surveys), null, 2), 'application/json') })),
    sectionHead(`Event log (${events.length})`, { level: 2 }),
    h('details', null, h('summary', null, 'Event catalog'), h('dl', { class: 'kv small' }, Object.entries(EVENT_CATALOG).flatMap(([k, v]) => [h('dt', null, h('code', null, k)), h('dd', null, v)]))),
    events.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'table small' },
      h('thead', null, h('tr', null, ['Time', 'Event', 'Participant', 'Kind', 'Gap', 'Props'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', null, events.slice(-200).reverse().map((e) => h('tr', null,
        h('td', null, formatDateTime(e.ts)), h('td', null, h('code', null, e.name)), h('td', null, e.participantId), h('td', null, e.participantKind),
        h('td', null, e.gapId || '—'), h('td', null, h('code', { class: 'props' }, JSON.stringify(e.props)))))))) : h('p', { class: 'muted' }, 'No events yet.'),
    h('div', { class: 'row' }, button('Clear all events in this browser', { variant: 'danger', onClick: () => ctx.openDialog('Clear all events?', h('p', null, 'Recorded and imported events in this browser will be deleted. Export first if you need them.'), [button('Clear events', { variant: 'danger', onClick: () => { ctx.analytics.clear(); ctx.closeDialog(); ctx.rerender(); } })]) })));
}
