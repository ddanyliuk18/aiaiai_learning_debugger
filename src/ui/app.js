// UI shell: header, router, focus management, toasts and the slide viewer dialog.

import { h } from './h.js';
import { icon } from './icons.js';
import { pixelText } from './pixelfont.js';
import { companionSvg } from '../companion/sprite.js';
import { button } from './components.js';
import { workspaceScreen } from './screens/workspace.js';
import { welcomeScreen } from './screens/welcome.js';
import { projectScreen, newProjectScreen } from './screens/project.js';
import { topicScreen } from './screens/topic.js';
import { diagnosticScreen } from './screens/diagnostic.js';
import { findingsScreen } from './screens/findings.js';
import { gapScreen } from './screens/gap.js';
import { summaryScreen } from './screens/summary.js';
import { companionScreen } from './screens/companionScreen.js';
import { settingsScreen } from './screens/settings.js';
import { researchScreen } from './screens/research.js';
import { switchAiMode } from '../config.js';
import { SESSION_LABEL } from './participantForm.js';

const ROUTES = [
  [/^#?\/?$/, 'workspace'],
  [/^#\/welcome$/, 'welcome'],
  [/^#\/project\/new$/, 'newProject'],
  [/^#\/project\/([\w-]+)(?:\/(map|materials|cases|chat))?$/, 'project'],
  [/^#\/topic\/([\w-]+)\/diagnostic$/, 'diagnostic'],
  [/^#\/topic\/([\w-]+)\/findings$/, 'findings'],
  [/^#\/topic\/([\w-]+)\/summary$/, 'summary'],
  [/^#\/topic\/([\w-]+)$/, 'topic'],
  [/^#\/gap\/([\w-]+)$/, 'gap'],
  [/^#\/companion$/, 'companion'],
  [/^#\/settings$/, 'settings'],
  [/^#\/research$/, 'research'],
];

const SCREENS = {
  workspace: workspaceScreen, welcome: welcomeScreen, newProject: newProjectScreen, project: projectScreen,
  topic: topicScreen, diagnostic: diagnosticScreen, findings: findingsScreen, gap: gapScreen, summary: summaryScreen,
  companion: companionScreen, settings: settingsScreen, research: researchScreen,
};

function match(hash) {
  for (const [re, name] of ROUTES) {
    const m = hash.match(re);
    if (m) return { name, params: m.slice(1) };
  }
  return { name: 'notFound', params: [] };
}

export function startApp(env) {
  const { root, wf, state, storage, config, content } = env;
  const ui = {}; // ephemeral per-screen UI state, keyed by screen
  let currentRoute = null;
  let lastHash = null;

  const main = h('main', { id: 'main', tabindex: '-1' });
  const toastRegion = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  const dialog = h('dialog', { class: 'dialog', 'aria-labelledby': 'dialog-title' });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  const header = h('header', { class: 'topbar' });
  const footer = h('footer', { class: 'footer' });

  const ctx = {
    ...env,
    ui,
    companion: env.getCompanion,
    participant: env.getParticipant,
    navigate(hash) { if (location.hash === hash) render(); else location.hash = hash; },
    rerender: () => render({ keepFocus: true }),
    toast(message, kind = 'info') {
      const t = h('div', { class: ['toast', `toast-${kind}`] }, message);
      toastRegion.appendChild(t);
      setTimeout(() => t.classList.add('out'), 3800);
      setTimeout(() => t.remove(), 4300);
    },
    openSlide(page, materialId) { openSlide(page, materialId); },
    openDialog(titleText, bodyNode, actions = []) {
      dialog.replaceChildren(
        h('div', { class: 'dialog-inner' },
          h('h2', { id: 'dialog-title' }, titleText), bodyNode,
          h('div', { class: 'row dialog-actions' }, ...actions, button('Close', { onClick: () => dialog.close(), variant: 'secondary' }))));
      dialog.showModal();
    },
    closeDialog() { dialog.close(); },
    /** Runs an async action: marks a busy key, re-renders, reports errors as toasts. */
    async run(key, fn, { onError } = {}) {
      ui.busy = ui.busy || {};
      if (ui.busy[key]) return undefined;
      ui.busy[key] = true;
      render({ keepFocus: true });
      try { return await fn(); } catch (err) {
        // Expected, user-facing errors are shown in the UI; only unexpected ones are logged as errors.
        if (err?.name === 'UserError' || err?.name === 'AIServiceError') console.info(`[${key}]`, err.code || err.name, err.message);
        else console.error(err);
        if (onError) onError(err); else ctx.toast(err.message || 'Something went wrong.', 'error');
        return undefined;
      } finally { ui.busy[key] = false; render({ keepFocus: true }); }
    },
    isBusy: (key) => !!ui.busy?.[key],
    aiLabel: env.ai.provider.label,
    simulated: env.ai.provider.simulated,
  };

  function openSlide(page, materialId) {
    if (materialId && materialId !== content.EXAMPLE_MATERIAL_ID) return openOwnPage(page, materialId);
    const sl = content.slides[page];
    const mat = content.exampleMaterial;
    const body = h('div', { class: 'slide-view' },
      h('div', { class: 'slide-card' },
        h('div', { class: 'slide-meta' }, pixelText(`SLIDE ${page}`, { scale: 2 }), h('span', { class: 'muted small' }, `${mat.fileName} · ${mat.author}`)),
        h('h3', null, sl ? sl.title : `Slide ${page}`),
        h('p', { class: 'reading' }, sl ? sl.summary : 'No summary is stored for this slide. Open the PDF to see it.')),
      h('p', { class: 'muted small' }, sl?.origin === 'prototype'
        ? 'Slide summary written by the team. Open your PDF to read the original slide.'
        : 'Paraphrase of the slide, prepared for this demo. Open your PDF to read the original slide.'));
    ctx.openDialog(`Lecture 2, slide ${page}`, body);
  }

  /** Shows the extracted text of a page/part of the student's own material. */
  function openOwnPage(page, materialId) {
    const m = state.materials[materialId];
    const unit = m?.unitLabel || 'Page';
    const p = m?.pages?.find((x) => x.page === page);
    const body = h('div', { class: 'slide-view' },
      h('div', { class: 'slide-card' },
        h('div', { class: 'slide-meta' }, pixelText(`${unit.toUpperCase()} ${page}`, { scale: 2 }), h('span', { class: 'muted small' }, m ? m.title : 'Removed material')),
        p ? h('p', { class: 'reading pre-wrap' }, p.text) : h('p', { class: 'muted' }, 'The text of this page is not stored in this browser.')),
      h('p', { class: 'muted small' }, m?.kind === 'pdf' ? 'Text extracted from your PDF in this browser. Formulas and layout may look different from the original: open your PDF to compare.' : 'Part of the text you pasted.'));
    ctx.openDialog(`${m ? m.title.slice(0, 60) : 'Material'}, ${unit.toLowerCase()} ${page}`, body);
  }

  function renderHeader() {
    const p = env.getParticipant();
    const c = env.getCompanion();
    const projectId = state.ui.lastProjectId;
    header.replaceChildren(...[
      h('a', { class: 'skip', href: '#main', on: { click: (e) => { e.preventDefault(); main.focus(); } } }, 'Skip to content'),
      h('div', { class: 'topbar-inner' },
        h('a', { href: '#/', class: 'brand', 'aria-label': 'AI Learning Debugger, workspace' },
          companionSvg({ palette: c.palette, wearable: c.wearable, mood: 'idle', size: 1.25 }),
          h('span', { class: 'brand-text' }, pixelText('LEARNING', { scale: 2 }), pixelText('DEBUGGER', { scale: 2, className: 'brand-accent' }))),
        h('nav', { class: 'mainnav', 'aria-label': 'Main' },
          navLink('#/', 'Workspace', 'home', ['workspace']),
          projectId && state.projects[projectId] ? navLink(`#/project/${projectId}`, 'Project', 'folder', ['project', 'topic', 'diagnostic', 'findings', 'gap', 'summary']) : null,
          navLink('#/companion', c.name, 'heart', ['companion']),
          navLink('#/settings', 'Settings', 'gear', ['settings'])),
        h('button', {
          type: 'button', class: ['mode-pill', ctx.simulated ? 'is-demo' : 'is-live'], id: 'mode-pill',
          'aria-haspopup': 'dialog', title: 'AI mode and session type: view or switch',
          on: { click: () => openModeDialog() },
        }, h('span', { class: 'dot', 'aria-hidden': 'true' }), h('span', null, ctx.simulated ? 'Demo · simulated AI' : 'Live AI'),
        p && p.kind !== 'demo' ? h('span', { class: ['session-tag', `is-${p.kind}`] }, { team: 'Internal testing', study: 'Research session', synthetic: 'Synthetic test' }[p.kind] || p.kind) : null,
        h('span', { class: 'switch-hint' }, 'Switch')),
      ),
      ctx.simulated || p?.code || currentRoute?.name === 'welcome' ? null : h('div', { class: 'live-banner', role: 'status' },
        h('span', null, h('strong', null, 'Live AI needs a participant code. '), 'Requests will be refused until you add the code the team gave you.'),
        h('a', { href: '#/settings', class: 'btn btn-secondary btn-small' }, 'Add my code'),
        button('Use demo mode', { variant: 'quiet', onClick: () => switchAiMode(storage, 'mock') })),
    ].filter(Boolean)); // DOM replaceChildren would print a null child as text
  }

  /** The header button: explains the current mode and session type, and switches the AI mode. */
  function openModeDialog() {
    const p = env.getParticipant();
    const live = !ctx.simulated;
    const sessionText = !p || p.kind === 'demo'
      ? 'You’re exploring without a participant code, so your activity is marked as demo data.'
      : p.kind === 'team'
        ? `${SESSION_LABEL.team} as ${p.participantId}. Your activity is labelled as team testing and never counts toward the research metrics.`
        : p.kind === 'synthetic'
          ? `${SESSION_LABEL.synthetic}. This is an automated test student; its activity is marked synthetic and excluded from every research metric.`
          : `${SESSION_LABEL.study} as ${p.participantId}. Your activity is recorded for the team’s research (no chat text, no material content).`;
    ctx.openDialog(live ? 'Live AI mode' : 'Demo mode', h('div', { class: 'reading' },
      h('p', null, live
        ? 'Live AI: diagnostics, explanations and chat answers are generated by a language model (OpenAI) through the project’s server. AI answers can be wrong, so check them against the cited pages. If the server fails, you’ll see an error; simulated answers are never substituted.'
        : 'You’re using a simulated AI. Diagnostics, explanations and chat answers come from content the team prepared from the example lecture, using fixed rules. Nothing is generated by a language model, and your own uploaded files are not analyzed.'),
      h('p', null, h('strong', null, 'Privacy: '), live
        ? 'the text you submit (answers, reasoning, chat messages and the text of material you add) is sent to OpenAI, an external AI provider, to produce responses. Don’t include personal information. Requests are sent with storage turned off; OpenAI may still keep them for a limited time for abuse monitoring.'
        : 'nothing leaves this browser. Live AI sends the text you submit to OpenAI, an external AI provider, and needs a participant code from the team.'),
      h('p', null, h('strong', null, 'Session: '), sessionText, ' ', h('a', { href: '#/settings', on: { click: () => dialog.close() } }, 'Change in Settings')),
      live && !p?.code ? h('p', { class: 'field-error' }, 'Live AI needs a participant code. Add it in Settings → Participation.') : null),
    [button(live ? 'Switch to demo mode' : 'Switch to live AI', { variant: 'primary', id: 'mode-switch', onClick: () => switchAiMode(storage, live ? 'mock' : 'live') })]);
  }

  function navLink(href, label, iconName, names) {
    const active = currentRoute && names.includes(currentRoute.name);
    return h('a', { href, class: ['navlink', active && 'is-active'], 'aria-current': active ? 'page' : null }, icon(iconName, { size: 14 }), h('span', null, label));
  }

  function renderFooter() {
    footer.replaceChildren(h('div', { class: 'footer-inner' },
      h('span', null, 'AI Learning Debugger · MVP for user testing · Team 5'),
      h('a', { href: '#/research' }, 'Research view'),
      h('a', { href: 'prototype2.html' }, 'Original prototype')));
  }

  function render({ keepFocus = false } = {}) {
    const hash = location.hash || '#/';
    const route = match(hash);
    // First visit: onboarding (but never block deep links into research/settings)
    if (!env.getParticipant() && !['welcome', 'research', 'settings'].includes(route.name)) {
      if (hash !== '#/welcome') { location.replace('#/welcome'); return; }
    }
    if (env.getParticipant()) env.touch();
    currentRoute = route;
    const focusKey = keepFocus ? document.activeElement?.dataset?.focus || document.activeElement?.id : null;
    const scrollY = window.scrollY;
    let node;
    try {
      const screen = SCREENS[route.name];
      node = screen ? screen(ctx, ...route.params) : notFound();
    } catch (err) {
      console.error(err);
      node = h('section', { class: 'screen' }, h('h1', { tabindex: '-1' }, 'This page couldn’t be shown'), h('p', null, 'Your progress is saved. Go back to the workspace and try again.'), h('a', { href: '#/', class: 'btn btn-primary' }, 'Back to workspace'));
    }
    renderHeader();
    main.replaceChildren(node);
    document.title = (node.dataset?.title ? node.dataset.title + ' · ' : '') + 'AI Learning Debugger';
    const routeChanged = hash !== lastHash;
    lastHash = hash;
    if (routeChanged && !keepFocus) {
      window.scrollTo(0, 0);
      const h1 = main.querySelector('h1');
      if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    } else {
      window.scrollTo(0, scrollY);
      if (focusKey) {
        const el = main.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`) || document.getElementById(focusKey);
        if (el) el.focus({ preventScroll: true });
      }
    }
  }

  function notFound() {
    return h('section', { class: 'screen' }, h('h1', null, 'Page not found'), h('p', null, 'This link doesn’t lead anywhere.'), h('a', { href: '#/', class: 'btn btn-primary' }, 'Back to workspace'));
  }

  root.replaceChildren(header, main, footer, toastRegion, dialog);
  renderFooter();
  window.addEventListener('hashchange', () => render());
  if (env.recovered) setTimeout(() => ctx.toast('Saved data could not be read, so the app started fresh.', 'error'), 300);
  render();

  // reduced motion preference stored in settings
  const prefs = storage.get('prefs') || {};
  document.documentElement.dataset.motion = prefs.reduceMotion ? 'reduce' : 'auto';
  if (prefs.theme) document.documentElement.dataset.theme = prefs.theme;
  void wf; void config;
}
