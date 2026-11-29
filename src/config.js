// Central configuration. Everything a researcher or engineer may want to change lives here.
// AI mode: the mode button in the header or Settings → AI mode (remembered in this browser).
// URL parameters, e.g. for links sent to testers:
//   ?ai=live            use the live backend (/api/ai) instead of the simulated demo AI
//                       (remembered in this browser; ?ai=mock switches back)
//   ?mockError=<op>     make the demo AI fail for one operation (e.g. generateExplanation)
//   ?synthetic=1        synthetic evaluation run (automated test students, see docs/SYNTHETIC_EVALUATION.md):
//                       every session is marked synthetic and excluded from all research metrics
//                       (remembered in this browser; ?synthetic=0 switches it off)

import { PARTICIPANT_CODE_PATTERN } from './domain/participantCode.js';

export const APP_VERSION = '0.3.0';

export const DEFAULT_CONFIG = Object.freeze({
  appVersion: APP_VERSION,
  // 'mock' = simulated demo AI (default, no key needed). 'live' = server-side backend.
  aiMode: 'mock',
  liveEndpoint: '/api/ai',
  liveTimeoutMs: 65000, // server-side model timeout is 45 s; the function may run up to 60 s
  // Live mode: how much source text one request may carry (characters). Material analysis sends
  // one material once; every later request sends only a few relevant passages.
  live: {
    analysisChars: 60000,
    pageChars: 3500,
    maxPdfPages: 150,
    planChars: 12000,
    answerChars: 5000,
    explainChars: 9000,
    chatChars: 8000,
  },
  // Synthetic evaluation run: participants become kind 'synthetic' (never counted as research data).
  synthetic: false,
  mockLatencyMs: [300, 700],
  mockErrorOperation: null,

  diagnostic: {
    // The prototype ran 5 core questions. No approved document sets another number,
    // so 5 is kept as the cap per topic diagnostic.
    maxCoreQuestions: 5,
    // At most one clarifying follow-up per core question keeps the diagnostic "short" (A2).
    maxFollowUpsPerCore: 1,
  },
  explanation: {
    // No approved length limit exists; keep explanations short (≤ 4 blocks).
    maxBlocks: 4,
  },
  practice: {
    enabled: true,
    // A2 scope cut: "generated quizzes and exercises" (interviewees #2, #7, #8 distrust them).
    // Practice therefore uses an authored bank. Turning this on needs team approval.
    allowAIGenerated: false,
  },
  formalRecheck: {
    maxItemsPerConcept: 2, // A3 Card #6: "1–2 questions prepared by the team"
    requireStudentConfirmation: true,
  },
  gamification: {
    // Outcome-linked cosmetic rewards stay OFF during formal MVP evaluation (bias risk).
    outcomeLinkedRewards: false,
  },
  session: { idleMinutes: 30 },
  uploads: {
    maxPdfBytes: 20 * 1024 * 1024,
    minTextChars: 200,
    maxTextChars: 60000,
  },
  research: {
    // Pseudonymous participant codes handed out by the team, e.g. "T5-K7Q2". Input is normalized
    // first (case, dashes, spaces, Cyrillic look-alikes): see domain/participantCode.js.
    participantCodePattern: PARTICIPANT_CODE_PATTERN,
  },
});

const DEV_KEY = 'devConfig';

export function loadConfig(storage, search = '') {
  const cfg = structuredClone(DEFAULT_CONFIG);
  const dev = storage?.get(DEV_KEY) || {};
  if (dev.aiMode === 'live' || dev.aiMode === 'mock') cfg.aiMode = dev.aiMode;
  if (typeof dev.mockErrorOperation === 'string' && dev.mockErrorOperation) cfg.mockErrorOperation = dev.mockErrorOperation;
  if (dev.synthetic === true) cfg.synthetic = true;

  const params = new URLSearchParams(search);
  const ai = params.get('ai');
  if (ai === 'live' || ai === 'mock') {
    cfg.aiMode = ai;
    if (storage && dev.aiMode !== ai) storage.set(DEV_KEY, { ...dev, aiMode: ai }); // remember the choice
  }
  const synthetic = params.get('synthetic');
  if (synthetic === '1' || synthetic === '0') {
    cfg.synthetic = synthetic === '1';
    if (storage) saveDevConfig(storage, { synthetic: cfg.synthetic });
  }
  const mockError = params.get('mockError');
  if (mockError && /^[a-zA-Z]{3,40}$/.test(mockError)) cfg.mockErrorOperation = mockError;
  return cfg;
}

export function saveDevConfig(storage, patch) {
  const dev = storage.get(DEV_KEY) || {};
  storage.set(DEV_KEY, { ...dev, ...patch });
}

/**
 * Switches between demo and live AI and reloads (the provider is chosen at start-up). A `?ai=`
 * parameter is removed from the address first, otherwise it would override the new choice.
 */
export function switchAiMode(storage, mode, loc = globalThis.location) {
  if (mode !== 'live' && mode !== 'mock') return;
  saveDevConfig(storage, { aiMode: mode });
  const url = new URL(loc.href);
  if (url.searchParams.has('ai')) { url.searchParams.delete('ai'); loc.replace(url.toString()); } else loc.reload();
}
