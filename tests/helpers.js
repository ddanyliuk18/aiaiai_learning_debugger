// Test harness: builds the real workflow with the demo AI, in-memory storage and a fake clock.
import { DEFAULT_CONFIG } from '../src/config.js';
import { createStorage, memoryBackend } from '../src/core/storage.js';
import { emptyState } from '../src/domain/model.js';
import { createAIService } from '../src/ai/service.js';
import { createMockProvider } from '../src/ai/providers/mock.js';
import { createAnalytics } from '../src/analytics/events.js';
import { createWorkflow } from '../src/app/workflow.js';
import * as content from '../src/content/index.js';

export function makeClock(start = '2026-11-30T09:00:00.000Z') {
  let t = Date.parse(start);
  return {
    now: () => new Date(t).toISOString(),
    advance(ms) { t += ms; },
    advanceDays(d) { t += d * 86400000; },
  };
}

export function makeApp({ participantKind = 'study', participantId = 'T5-TEST1', config: overrides = {}, clock = makeClock() } = {}) {
  const config = structuredClone(DEFAULT_CONFIG);
  config.mockLatencyMs = [0, 0];
  Object.assign(config, overrides);
  const storage = createStorage(memoryBackend());
  const state = emptyState();
  let sessionId = 'ses-1';
  const analytics = createAnalytics({
    storage,
    now: clock.now,
    getContext: () => ({ participantId, participantKind, sessionId, appVersion: 'test', aiMode: 'mock' }),
  });
  const ai = createAIService({ provider: createMockProvider({ config, random: () => 0 }) });
  const wf = createWorkflow({
    state, save: () => {}, ai, analytics, config, content, now: clock.now,
    participant: () => ({ participantId, sessionId }),
  });
  wf.ensureExampleProject();
  return { wf, state, analytics, config, clock, setSession: (id) => { sessionId = id; }, storage };
}

/** Answers the current question of a diagnostic. `answers` maps questionId → payload. */
export async function runDiagnostic(wf, topicId, answers) {
  const diag = await wf.startDiagnostic(topicId);
  let guard = 0;
  while (diag.status === 'in_progress' && guard++ < 20) {
    const qid = diag.currentQuestionId;
    const payload = answers[qid];
    if (!payload) throw new Error(`No scripted answer for ${qid}`);
    await wf.answer(diag.id, payload);
  }
  return diag;
}

export const T1 = 'topic-l2-geo';
export const T2 = 'topic-l2-axioms';
