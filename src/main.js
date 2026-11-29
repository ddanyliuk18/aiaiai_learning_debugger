// Bootstrap: wires storage, config, AI service, analytics, workflow and the UI shell.

import { loadConfig } from './config.js';
import { createStorage } from './core/storage.js';
import { emptyState } from './domain/model.js';
import { createAIService } from './ai/service.js';
import { createMockProvider } from './ai/providers/mock.js';
import { createRemoteProvider } from './ai/providers/remote.js';
import { createPracticeBank } from './ai/providers/practiceBank.js';
import { createAnalytics, loadParticipant, touchSession } from './analytics/events.js';
import { createWorkflow } from './app/workflow.js';
import { loadCompanion } from './companion/companion.js';
import * as content from './content/index.js';
import { startApp } from './ui/app.js';

const storage = createStorage();
const config = loadConfig(storage, location.search);
const now = () => new Date().toISOString();

// ----- state (validated, with recovery from corrupt data) -----
let state = storage.get('state');
let recovered = false;
if (!state || state.schemaVersion !== 1 || typeof state.projects !== 'object') {
  if (state) recovered = true;
  state = emptyState();
}
for (const [k, v] of Object.entries(emptyState())) if (!(k in state)) state[k] = v;

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => storage.set('state', state), 60);
}
window.addEventListener('pagehide', () => { clearTimeout(saveTimer); storage.set('state', state); });

// ----- participant & session -----
let participant = loadParticipant(storage);
let session = null;
const getParticipant = () => participant;
const setParticipant = (p) => { participant = p; };

const analytics = createAnalytics({
  storage,
  now,
  getContext: () => ({
    participantId: participant?.participantId || 'anonymous',
    participantKind: participant?.kind || 'demo',
    sessionId: session?.id || null,
    appVersion: config.appVersion,
    aiMode: config.aiMode,
  }),
});

function touch() {
  if (!participant) return null;
  session = touchSession(storage, {
    now: now(),
    idleMinutes: config.session.idleMinutes,
    onStart: (s) => { session = s; analytics.track('session_started', { index: s.index }); },
  });
  return session;
}

// ----- AI -----
// Live mode never falls back to the demo provider. Practice still comes from the authored bank.
const provider = config.aiMode === 'live'
  ? createRemoteProvider({ config, getParticipantCode: () => participant?.code || '', getParticipantKind: () => participant?.kind || null, local: createPracticeBank({ config, content }) })
  : createMockProvider({ config });
// pdf.js is loaded only when a PDF is actually added in live mode.
const extractPdf = (file, opts) => import('./materials/pdfText.js').then((m) => m.extractPdfPages(file, opts));
const ai = createAIService({ provider });

const wf = createWorkflow({
  state, save, ai, analytics, config, content, now, extractPdf,
  participant: () => ({ participantId: participant?.participantId || 'anonymous', sessionId: session?.id || null }),
});
wf.ensureExampleProject();

startApp({
  root: document.getElementById('app'),
  wf, state, storage, config, analytics, ai, content, now,
  getParticipant, setParticipant, touch,
  getSession: () => session,
  getCompanion: () => loadCompanion(storage),
  recovered,
});
