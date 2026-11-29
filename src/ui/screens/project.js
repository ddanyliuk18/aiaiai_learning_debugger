import { h } from '../h.js';
import { icon, STATUS_ICON } from '../icons.js';
import { pixelText } from '../pixelfont.js';
import { button, linkButton, statusBadge, causeTag, tabs, emptyState, field, sectionHead, simBadge } from '../components.js';
import { materialsTab } from './materials.js';
import { chatTab } from './chat.js';
import { GAP_STATUS, TOPIC_STATUS, ACTIVE_GAP_STATUSES } from '../../domain/model.js';
import { latestDiagnosticForTopic } from '../../domain/diagnostic.js';

export function projectScreen(ctx, projectId, tab = 'map') {
  const { state } = ctx;
  const project = state.projects[projectId];
  if (!project) return h('section', { class: 'screen' }, h('h1', null, 'Project not found'), h('a', { href: '#/', class: 'btn btn-primary' }, 'Back to workspace'));
  if (state.ui.lastProjectId !== projectId) { state.ui.lastProjectId = projectId; }
  const t = tab || 'map';
  const body = { map: mapTab, materials: materialsTab, cases: casesTab, chat: chatTab }[t](ctx, project);
  return h('section', { class: 'screen project', dataset: { title: project.title } },
    h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/' }, 'Workspace'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', { 'aria-current': 'page' }, project.title)),
    h('header', { class: 'project-head' },
      h('div', null,
        project.isExample ? h('span', { class: 'ribbon inline' }, 'Example project') : null,
        h('h1', null, project.title),
        h('p', { class: 'muted' }, project.subject || '')),
      !project.isExample ? button('Delete project', { variant: 'quiet', onClick: () => confirmDelete(ctx, project) }) : null),
    tabs([
      { key: 'map', label: 'Topics', href: `#/project/${projectId}`, icon: 'map' },
      { key: 'materials', label: 'Materials', href: `#/project/${projectId}/materials`, icon: 'doc' },
      { key: 'cases', label: 'Case files', href: `#/project/${projectId}/cases`, icon: 'folder' },
      { key: 'chat', label: 'Ask', href: `#/project/${projectId}/chat`, icon: 'chat' },
    ], t),
    h('div', { class: 'tab-body' }, body));
}

function confirmDelete(ctx, project) {
  ctx.openDialog('Delete this project?', h('p', null, `“${project.title}” and its topics, gaps and chat will be removed from this browser. Research events that were already recorded are kept.`), [
    button('Delete', { variant: 'danger', onClick: () => { ctx.wf.deleteProject(project.id); ctx.closeDialog(); ctx.navigate('#/'); } }),
  ]);
}

// ---------- topic map ----------

const TILE_LABEL = {
  unexplored: 'Not explored yet', solid: 'Looked solid', suspected: 'Suspected gap', confirmed: 'Confirmed gap',
  under_investigation: 'Under investigation', ready_for_verification: 'Ready to verify', resolved: 'Verified closed', rejected: 'Hypothesis rejected',
};
const TILE_ICON = { unexplored: 'cloud', solid: 'dot', ...STATUS_ICON };

function conceptState(ctx, topic, conceptId) {
  const gaps = Object.values(ctx.state.gaps).filter((g) => g.projectId === topic.projectId && g.conceptId === conceptId);
  const active = gaps.find((g) => ACTIVE_GAP_STATUSES.includes(g.status));
  if (active) return { state: active.status, gap: active };
  const resolved = gaps.find((g) => g.status === GAP_STATUS.RESOLVED);
  if (resolved) return { state: 'resolved', gap: resolved };
  const diag = latestDiagnosticForTopic(ctx.state, topic.id);
  if (diag?.notes?.some((n) => n.conceptId === conceptId && n.noteKind === 'solid')) return { state: 'solid' };
  const rejected = gaps.find((g) => g.status === GAP_STATUS.REJECTED);
  if (rejected) return { state: 'rejected', gap: rejected };
  return { state: 'unexplored' };
}

function topicAction(ctx, topic) {
  const diag = latestDiagnosticForTopic(ctx.state, topic.id);
  if (topic.status === TOPIC_STATUS.UNEXPLORED) return linkButton('Start investigating', `#/topic/${topic.id}`, { variant: 'primary', iconName: 'lens' });
  if (diag && diag.status !== 'completed') return linkButton('Resume the diagnostic', `#/topic/${topic.id}/diagnostic`, { variant: 'primary', iconName: 'arrow' });
  if (topic.status === TOPIC_STATUS.COMPLETED) return linkButton('Open topic', `#/topic/${topic.id}`, { variant: 'secondary' });
  return linkButton('Continue', `#/topic/${topic.id}`, { variant: 'primary', iconName: 'arrow' });
}

const TOPIC_STATUS_LABEL = { unexplored: 'Unexplored', diagnosing: 'Diagnostic in progress', investigating: 'Investigating', completed: 'Completed' };

function mapTab(ctx, project) {
  const { state, wf } = ctx;
  const topics = Object.values(state.topics).filter((t) => t.projectId === project.id);
  const ui = ctx.ui.addTopic || (ctx.ui.addTopic = { title: '', error: null });

  const list = topics.length ? h('ol', { class: 'topic-map' }, topics.map((t, i) => {
    const conceptIds = t.conceptIds || [];
    return h('li', { class: ['topic-room', `ts-${t.status}`] },
      h('div', { class: 'room-head' },
        pixelText(`TOPIC ${i + 1}`, { scale: 2, className: 'kicker' }),
        h('span', { class: ['topic-status', `ts-${t.status}`] }, TOPIC_STATUS_LABEL[t.status])),
      h('h2', null, h('a', { href: `#/topic/${t.id}` }, t.title)),
      t.slideRange ? h('p', { class: 'muted small' }, `Slides ${t.slideRange}`) : null,
      t.blurb ? h('p', { class: t.origin === 'ai_suggested' ? 'muted small' : null }, t.blurb) : null,
      conceptIds.length ? h('ul', { class: 'tiles', 'aria-label': `Concepts in ${t.title}` }, conceptIds.map((cid) => {
        const st = conceptState(ctx, t, cid);
        const inner = [h('span', { class: 'tile-icon' }, icon(TILE_ICON[st.state] || 'dot', { size: 12 })), h('span', { class: 'tile-name' }, wf.conceptName(cid)), h('span', { class: 'sr-only' }, `: ${TILE_LABEL[st.state]}`)];
        return h('li', { class: ['tile', `tile-${st.state}`], title: TILE_LABEL[st.state] }, st.gap ? h('a', { href: `#/gap/${st.gap.id}` }, inner) : h('span', null, inner));
      })) : h('p', { class: 'muted small' }, ctx.simulated ? 'No concepts extracted for this topic.' : 'Concepts are chosen from your analyzed material when the diagnostic starts.'),
      h('div', { class: 'row' }, topicAction(ctx, t)));
  })) : emptyState({ title: 'No topics yet', body: project.isExample ? null : ctx.simulated ? 'Add a topic you’re studying. In demo mode, diagnostics only exist for the example lecture.' : 'Add material first (Materials tab). The AI suggests topics from it, or add your own below.' });

  const legend = h('details', { class: 'legend' }, h('summary', null, 'What do the tiles mean?'),
    h('ul', { class: 'tiles legend-tiles' }, Object.entries(TILE_LABEL).map(([k, label]) => h('li', { class: ['tile', `tile-${k}`] }, h('span', null, h('span', { class: 'tile-icon' }, icon(TILE_ICON[k] || 'dot', { size: 12 })), h('span', { class: 'tile-name' }, label))))),
    h('p', { class: 'muted small' }, 'Tiles reflect what actually happened in your diagnostics and checks. They aren’t scores.'));

  const addTopic = !project.isExample ? h('form', { class: 'card add-topic', on: { submit: (e) => { e.preventDefault(); try { wf.addTopic(project.id, ui.title); ui.title = ''; ui.error = null; ctx.toast('Topic added.'); } catch (err) { ui.error = err.message; } ctx.rerender(); } } },
    h('h2', null, 'Add a topic'),
    field('Topic name', h('input', { id: 'topic-title', type: 'text', value: ui.title, maxlength: '100', on: { input: (e) => { ui.title = e.target.value; } } }), { id: 'topic-title', hint: 'For example “Bayes’ theorem” or “Lecture 3: conditional probability”.' }),
    ui.error ? h('p', { class: 'field-error', role: 'alert' }, ui.error) : null,
    h('div', { class: 'row' }, button('Add topic', { type: 'submit', variant: 'primary', iconName: 'plus' }))) : null;

  return h('div', null,
    project.isExample ? h('div', { class: 'callout' },
      ctx.simulated
        ? h('div', null, h('strong', null, 'How the example works. '), 'The lecture was prepared by the team. Concepts, slide references and diagnostic questions were written by people, and the “AI” is simulated with fixed rules. ', simBadge())
        : h('div', null, h('strong', null, 'How the example works (live AI). '), 'Concepts, slide references and the core diagnostic questions were written by the team. Follow-up questions, the diagnosis, explanations and chat answers are generated by the AI from the team’s slide summaries.')) : null,
    list, legend, addTopic);
}

// ---------- case files ----------

function casesTab(ctx, project) {
  const { state, wf } = ctx;
  const gaps = Object.values(state.gaps).filter((g) => g.projectId === project.id).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  if (!gaps.length) return emptyState({ title: 'No case files yet', body: 'Run a topic diagnostic. Every suspected gap gets a case file with its evidence, explanations and checks.', iconName: 'folder' });
  const groups = [
    ['Open cases', gaps.filter((g) => [GAP_STATUS.SUSPECTED, GAP_STATUS.CONFIRMED, GAP_STATUS.INVESTIGATING, GAP_STATUS.READY].includes(g.status))],
    ['Verified closed', gaps.filter((g) => g.status === GAP_STATUS.RESOLVED)],
  ];
  const rejected = gaps.filter((g) => g.status === GAP_STATUS.REJECTED);
  const row = (g) => h('li', { class: 'case-row' },
    h('a', { href: `#/gap/${g.id}`, class: 'case-link' },
      h('span', { class: 'case-name' }, wf.conceptName(g.conceptId)),
      h('span', { class: 'case-meta' }, statusBadge(g.status), causeTag(g.cause))));
  return h('div', { class: 'cases' },
    groups.map(([title, list]) => h('section', null, sectionHead(title, { level: 2 }), list.length ? h('ul', { class: 'case-list' }, list.map(row)) : h('p', { class: 'muted' }, 'None.'))),
    rejected.length ? h('details', { class: 'rejected-cases' }, h('summary', null, `Rejected hypotheses (${rejected.length}), kept for the record`), h('ul', { class: 'case-list' }, rejected.map(row))) : null);
}

// ---------- new project ----------

export function newProjectScreen(ctx) {
  const ui = ctx.ui.newProject || (ctx.ui.newProject = { title: '', subject: '', error: null });
  const submit = (e) => {
    e.preventDefault();
    try {
      const p = ctx.wf.createProject({ title: ui.title, subject: ui.subject });
      ctx.ui.newProject = null;
      ctx.navigate(`#/project/${p.id}/materials`);
    } catch (err) { ui.error = err.message; ctx.rerender(); }
  };
  return h('section', { class: 'screen narrow', dataset: { title: 'New project' } },
    h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/' }, 'Workspace'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', { 'aria-current': 'page' }, 'New project')),
    h('h1', null, 'New learning project'),
    h('p', null, 'One project per course. Each has its own materials, topics, case files and chat.'),
    ctx.simulated ? h('div', { class: 'callout callout-warn' }, h('p', null, h('strong', null, 'Demo mode: '), 'you can create projects and add material, but the simulated AI can’t analyze new material or run diagnostics on it. For the full journey, use the example project.'))
      : h('div', { class: 'callout' }, h('p', null, h('strong', null, 'Live AI: '), 'add a PDF or paste text, and the AI extracts its concepts and suggests topics. Gaps found in your own material can’t be formally closed yet, because the team writes the recheck questions only for the example lecture.')),
    h('form', { class: 'card form', on: { submit } },
      field('Project name', h('input', { id: 'np-title', type: 'text', required: true, maxlength: '80', value: ui.title, on: { input: (e) => { ui.title = e.target.value; } } }), { id: 'np-title', hint: 'e.g. “Linear Algebra, spring term”' }),
      field('Subject (optional)', h('input', { id: 'np-subject', type: 'text', maxlength: '80', value: ui.subject, on: { input: (e) => { ui.subject = e.target.value; } } }), { id: 'np-subject' }),
      ui.error ? h('p', { class: 'field-error', role: 'alert' }, ui.error) : null,
      h('div', { class: 'row end' }, linkButton('Cancel', '#/', { variant: 'quiet' }), button('Create project', { type: 'submit', variant: 'primary' }))));
}
