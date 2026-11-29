import { h } from '../h.js';
import { icon } from '../icons.js';
import { pixelText } from '../pixelfont.js';
import { linkButton, statusBadge, sectionHead, companionBubble } from '../components.js';
import { studyCorner } from '../../companion/scene.js';
import { line } from '../../companion/companion.js';
import { GAP_STATUS, TOPIC_STATUS } from '../../domain/model.js';

export function workspaceScreen(ctx) {
  const { wf, state } = ctx;
  const c = ctx.companion();
  const ov = wf.overview();
  const topicsDone = Object.values(state.topics).filter((t) => t.status === TOPIC_STATUS.COMPLETED).length;
  const firstTime = !Object.keys(state.diagnostics).length;
  const mood = ov.next?.kind === 'verify' ? 'curious' : ov.working.length ? 'reading' : 'idle';
  const talk = firstTime ? line('welcome', c.name) : ov.working.length ? line('workspaceGaps', c.name) : ov.next ? line('workspaceIdle', c.name, Object.keys(state.gaps).length) : line('workspaceClear', c.name);

  const sceneLabel = `${c.name}'s study corner. The corkboard shows ${ov.working.length} open case${ov.working.length === 1 ? '' : 's'} and ${ov.resolved.length} closed one${ov.resolved.length === 1 ? '' : 's'}; ${topicsDone} completed topic folder${topicsDone === 1 ? '' : 's'} on the desk.`;

  const corner = h('section', { class: 'card corner', 'aria-labelledby': 'corner-title' },
    h('h2', { id: 'corner-title', class: 'sr-only' }, 'Study corner'),
    h('div', { class: 'corner-scene' }, studyCorner({ companion: c, mood, openCases: ov.working.length, closedCases: ov.resolved.length, topicsDone, label: sceneLabel })),
    companionBubble(ctx, { mood, text: talk, size: 2, compact: true }),
    h('p', { class: 'corner-legend muted small' },
      h('span', { class: 'swatch sw-open', 'aria-hidden': 'true' }), 'open case ',
      h('span', { class: 'swatch sw-closed', 'aria-hidden': 'true' }), 'verified closed ',
      h('span', { class: 'swatch sw-folder', 'aria-hidden': 'true' }), 'completed topic'),
  );

  const gapLink = (g) => h('li', null, h('a', { href: `#/gap/${g.id}` }, wf.conceptName(g.conceptId)), ' ', statusBadge(g.status));
  const status = h('section', { class: 'card status-board', 'aria-labelledby': 'sb-title' },
    h('h2', { id: 'sb-title' }, 'Where you are'),
    h('dl', { class: 'sb' },
      h('div', { class: 'sb-row' }, h('dt', null, pixelText('NOW', { scale: 2 }), h('span', null, 'Currently learning')),
        h('dd', null, ov.current ? h('a', { href: `#/topic/${ov.current.id}` }, ov.current.title) : h('span', { class: 'muted' }, 'Nothing in progress.'))),
      h('div', { class: 'sb-row' }, h('dt', null, pixelText('STUCK', { scale: 2 }), h('span', null, 'Where you’re stuck')),
        h('dd', null, ov.working.length ? h('ul', { class: 'plain' }, ov.working.slice(0, 4).map(gapLink))
          : ov.suspected.length ? h('span', null, `${ov.suspected.length} suspected gap${ov.suspected.length > 1 ? 's' : ''} waiting for your review.`)
            : h('span', { class: 'muted' }, 'No open cases.'))),
      h('div', { class: 'sb-row' }, h('dt', null, pixelText('FIXED', { scale: 2 }), h('span', null, 'Verified understanding')),
        h('dd', null, ov.resolved.length ? h('ul', { class: 'plain' }, ov.resolved.slice(0, 4).map(gapLink)) : h('span', { class: 'muted' }, 'Nothing verified yet. Gaps close only after a team recheck.'))),
      h('div', { class: 'sb-row sb-next' }, h('dt', null, pixelText('NEXT', { scale: 2 }), h('span', null, 'Next step')),
        h('dd', null, ov.next ? linkButton(ov.next.label, ov.next.route, { variant: 'primary', iconName: 'arrow' }) : h('span', { class: 'muted' }, 'All caught up. Add a project or revisit a topic.'))),
    ),
  );

  const projects = Object.values(state.projects).sort((a, b) => (a.isExample === b.isExample ? (a.createdAt < b.createdAt ? 1 : -1) : a.isExample ? -1 : 1));
  const projectCards = h('div', { class: 'project-grid' },
    projects.map((p) => {
      const topics = Object.values(state.topics).filter((t) => t.projectId === p.id);
      const gaps = Object.values(state.gaps).filter((g) => g.projectId === p.id);
      const open = gaps.filter((g) => [GAP_STATUS.CONFIRMED, GAP_STATUS.INVESTIGATING, GAP_STATUS.READY].includes(g.status)).length;
      const mats = Object.values(state.materials).filter((m) => m.projectId === p.id).length;
      return h('article', { class: ['project-card', p.isExample && 'is-example'] },
        p.isExample ? h('span', { class: 'ribbon' }, 'Example project') : null,
        h('h3', null, h('a', { href: `#/project/${p.id}`, class: 'stretched' }, p.title)),
        h('p', { class: 'muted small' }, p.subject || 'No subject'),
        p.description ? h('p', { class: 'small' }, p.description) : null,
        h('ul', { class: 'meta-list' },
          h('li', null, icon('doc', { size: 12 }), `${mats} material${mats === 1 ? '' : 's'}`),
          h('li', null, icon('map', { size: 12 }), `${topics.length} topic${topics.length === 1 ? '' : 's'}`),
          h('li', null, icon('bug', { size: 12 }), `${open} open case${open === 1 ? '' : 's'}`)));
    }),
    h('a', { href: '#/project/new', class: 'project-card project-new' }, icon('plus', { size: 24 }), h('span', null, 'New project'), h('span', { class: 'muted small' }, 'Add your own course material')),
  );

  return h('section', { class: 'screen workspace', dataset: { title: 'Workspace' } },
    h('div', { class: 'ws-head' },
      h('div', null, pixelText('YOUR WORKSPACE', { scale: 2, className: 'kicker' }), h('h1', null, 'Find out why you’re stuck, not just what you got wrong.'))),
    firstTime ? h('div', { class: 'callout callout-start' },
      h('div', null, h('strong', null, 'New here? Start with the example project.'), h('p', null, 'Three questions on Lecture 2 of Probability Theory, a few follow-ups, then a diagnosis you can agree or disagree with. About 5–10 minutes.')),
      linkButton('Open the example', `#/project/${ctx.content.EXAMPLE_PROJECT_ID}`, { variant: 'primary', iconName: 'arrow' })) : null,
    h('div', { class: 'ws-grid' }, corner, status),
    sectionHead('Projects', { kicker: 'COURSES' }),
    projectCards,
  );
}
