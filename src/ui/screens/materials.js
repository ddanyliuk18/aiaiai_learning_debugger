import { h } from '../h.js';
import { icon } from '../icons.js';
import { button, field, loading, sectionHead, simBadge, liveBadge, sourceChip, formatDate } from '../components.js';

export function materialsTab(ctx, project) {
  const { state, wf, config } = ctx;
  const live = !ctx.simulated;
  const mats = Object.values(state.materials).filter((m) => m.projectId === project.id);
  const ui = ctx.ui.materials || (ctx.ui.materials = { pdfError: null, textError: null, textTitle: '', text: '', keepCopy: false, showConcepts: {} });

  const list = mats.length ? h('ul', { class: 'material-list' }, mats.map((m) => materialCard(ctx, m, ui))) : h('p', { class: 'muted' }, 'No material yet.');

  const fileInput = h('input', {
    id: 'pdf-input', type: 'file', accept: 'application/pdf,.pdf', class: 'sr-only',
    on: { change: (e) => { const f = e.target.files?.[0]; if (f) uploadPdf(f); e.target.value = ''; } },
  });
  async function uploadPdf(file) {
    ui.pdfError = null;
    await ctx.run('pdf', () => wf.addPdf(project.id, file), { onError: (err) => { ui.pdfError = err.message; } });
  }
  const drop = h('label', {
    for: 'pdf-input', class: ['dropzone', ctx.isBusy('pdf') && 'is-busy'],
    on: {
      dragover: (e) => { e.preventDefault(); e.currentTarget.classList.add('is-over'); },
      dragleave: (e) => e.currentTarget.classList.remove('is-over'),
      drop: (e) => { e.preventDefault(); e.currentTarget.classList.remove('is-over'); const f = e.dataTransfer.files?.[0]; if (f) uploadPdf(f); },
    },
  }, icon('upload', { size: 24 }), h('span', null, h('strong', null, 'Choose a PDF'), ' or drop it here'), h('span', { class: 'muted small' }, `Lecture slides or notes · up to ${config.uploads.maxPdfBytes / 1048576} MB`));

  const pdfPanel = h('section', { class: 'card add-material' },
    h('h2', null, 'Upload a PDF'),
    fileInput, ctx.isBusy('pdf') ? loading(live ? 'Reading the PDF and analyzing it. This can take up to a minute…' : 'Checking the file…') : drop,
    ui.pdfError ? h('p', { class: 'field-error', role: 'alert' }, ui.pdfError) : null,
    h('p', { class: 'muted small' }, live
      ? 'The text is extracted in your browser; the file itself isn’t uploaded or stored. The extracted text is kept in this browser and sent to the AI provider (OpenAI) for analysis. PDFs that are only scanned images can’t be read yet.'
      : 'The file itself isn’t stored. Only its name and size are kept in this browser.'));

  const counter = h('span', { class: 'muted small', 'aria-live': 'polite' }, `${ui.text.length.toLocaleString()} / ${config.uploads.maxTextChars.toLocaleString()} characters`);
  const textPanel = h('form', {
    class: 'card add-material',
    on: { submit: async (e) => { e.preventDefault(); ui.textError = null; const r = await ctx.run('text', () => wf.addText(project.id, { title: ui.textTitle, text: ui.text, keepCopy: ui.keepCopy }), { onError: (err) => { ui.textError = err.message; } }); if (r) { ui.text = ''; ui.textTitle = ''; ctx.rerender(); } } },
  },
  h('h2', null, 'Paste text'),
  field('Title', h('input', { id: 'txt-title', type: 'text', maxlength: '160', value: ui.textTitle, placeholder: 'e.g. My notes on Lecture 3', on: { input: (e) => { ui.textTitle = e.target.value; } } }), { id: 'txt-title' }),
  field('Text', h('textarea', { id: 'txt-body', rows: '6', value: ui.text, maxlength: String(config.uploads.maxTextChars), on: { input: (e) => { ui.text = e.target.value; counter.textContent = `${e.target.value.length.toLocaleString()} / ${config.uploads.maxTextChars.toLocaleString()} characters`; } } }), { id: 'txt-body' }),
  counter,
  live
    ? h('p', { class: 'muted small' }, 'The text is kept in this browser (so answers can point to the part they come from) and sent to the AI provider (OpenAI) for analysis.')
    : h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: ui.keepCopy, on: { change: (e) => { ui.keepCopy = e.target.checked; } } }), 'Keep a copy of the text in this browser'),
  ui.textError ? h('p', { class: 'field-error', role: 'alert' }, ui.textError) : null,
  h('div', { class: 'row' }, button('Add text', { type: 'submit', variant: 'primary', busy: ctx.isBusy('text') })));

  return h('div', { class: 'materials' },
    sectionHead('Your material', { level: 2 }),
    list,
    project.isExample ? null : h('div', { class: 'add-grid' }, pdfPanel, textPanel));
}

function materialCard(ctx, m, ui) {
  const { wf } = ctx;
  const statusLine = {
    ready: m.analysis ? (m.analysis.status === 'prepared' ? 'Concepts prepared by the team' : 'Analyzed by AI') : 'Ready',
    processing: 'Processing…',
    not_analyzed: 'Received, not analyzed',
    error: 'Couldn’t be processed',
  }[m.status];
  const showing = ui.showConcepts[m.id];
  const facts = m.kind === 'example' ? `${m.fileName} · ${m.pageCount} slides · ${m.author} · ${m.course}`
    : m.kind === 'pdf' ? `PDF · ${(m.sizeBytes / 1048576).toFixed(1)} MB${m.pageCount ? ` · ${m.pageCount} pages` : ''}${m.truncated ? ' · only the first part was read' : ''} · added ${formatDate(m.addedAt)}`
      : `Text · ${m.wordCount?.toLocaleString()} words · added ${formatDate(m.addedAt)}${m.contentStored ? ' · copy kept in this browser' : ''}`;
  return h('li', { class: ['material', `mat-${m.status}`] },
    h('div', { class: 'material-head' },
      icon(m.kind === 'text' ? 'doc' : 'slide', { size: 20 }),
      h('div', { class: 'grow' }, h('h3', null, m.title), h('p', { class: 'muted small' }, facts)),
      h('span', { class: ['mat-status', `ms-${m.status}`] }, statusLine)),
    m.status === 'processing' ? loading('Processing…') : null,
    m.status === 'not_analyzed' ? h('div', { class: 'callout callout-warn' },
      h('p', null, h('strong', null, 'Not analyzed. '), m.error?.message || 'Analysis is not available.'),
      h('p', { class: 'small' }, 'We won’t pretend to have read it: no concepts, topics or slide references are shown for this material.')) : null,
    m.status === 'error' ? h('div', { class: 'panel-error', role: 'alert' }, h('p', null, m.error?.message || 'Processing failed.'),
      ['no_text', 'extraction_failed'].includes(m.error?.code) ? null : button('Try again', { busy: ctx.isBusy(`an-${m.id}`), onClick: () => ctx.run(`an-${m.id}`, () => wf.analyze(m)) })) : null,
    m.analysis?.warnings?.length ? h('ul', { class: 'callout callout-warn small' }, m.analysis.warnings.map((w) => h('li', null, w))) : null,
    m.kind === 'example' || m.analysis ? h('div', { class: 'row' },
      button(showing ? 'Hide extracted concepts' : 'Show extracted concepts', {
        variant: 'secondary', iconName: 'map', busy: ctx.isBusy(`an-${m.id}`), ariaPressed: !!showing,
        onClick: async () => { if (!m.analysis) await ctx.run(`an-${m.id}`, () => wf.analyze(m)); ui.showConcepts[m.id] = !showing; ctx.rerender(); },
      })) : null,
    m.kind !== 'example' ? h('div', { class: 'row' }, button('Remove', { variant: 'quiet', onClick: () => { wf.removeMaterial(m.id); ctx.rerender(); } })) : null,
    showing && m.analysis ? conceptTable(ctx, m) : null);
}

function conceptTable(ctx, m) {
  const concepts = m.analysis.concepts;
  const name = (id) => concepts.find((c) => c.id === id)?.name || id;
  const inferred = (c, id) => (c.inferredPrerequisites || []).includes(id);
  return h('div', { class: 'concepts' },
    h('p', { class: 'small' }, m.analysis.note, ' ', m.analysis.simulated ? simBadge('Prepared by the team, demo') : m.analysis.status === 'analyzed' ? liveBadge('Extracted by AI') : null),
    m.analysis.status === 'analyzed' ? h('p', { class: 'muted small' }, '“Builds on” links marked (inferred) are the AI’s guess, not stated in your material.') : null,
    h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('caption', { class: 'sr-only' }, 'Concepts extracted from the lecture'),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Concept'), h('th', { scope: 'col' }, 'Kind'), h('th', { scope: 'col' }, 'Where'), h('th', { scope: 'col' }, 'Builds on'))),
      h('tbody', null, concepts.map((c) => h('tr', null,
        h('th', { scope: 'row' }, c.name, h('div', { class: 'muted small' }, c.summary), c.definition ? h('div', { class: 'small' }, h('em', null, 'In your material: '), c.definition) : null),
        h('td', null, c.kind),
        h('td', null, h('div', { class: 'chips' }, c.sources.map((s) => sourceChip(s, ctx)))),
        h('td', null, c.prerequisites.length ? c.prerequisites.map((id) => `${name(id)}${inferred(c, id) ? ' (inferred)' : ''}`).join(', ') : '—')))))));
}
