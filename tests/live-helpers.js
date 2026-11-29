// Test harness for live mode: the real /api/ai handler with a FAKE OpenAI client (no network,
// no credentials) and an in-memory quota store, wired to the real browser workflow through the
// real remote provider. Nothing here talks to OpenAI.
import { DEFAULT_CONFIG } from '../src/config.js';
import { createStorage, memoryBackend } from '../src/core/storage.js';
import { emptyState } from '../src/domain/model.js';
import { createAIService } from '../src/ai/service.js';
import { createRemoteProvider } from '../src/ai/providers/remote.js';
import { createPracticeBank } from '../src/ai/providers/practiceBank.js';
import { createAnalytics } from '../src/analytics/events.js';
import { createWorkflow } from '../src/app/workflow.js';
import * as content from '../src/content/index.js';
import { createHandler } from '../api/_lib/handler.js';
import { createMemoryStore } from '../api/_lib/quota.js';
import { makeClock } from './helpers.js';

export const CODE = 'T5-TEST1';

export const BASE_ENV = Object.freeze({
  AI_ENABLED: 'true',
  OPENAI_API_KEY: 'sk-test-not-a-real-key',
  OPENAI_MODEL: 'gpt-5.4-mini',
  PARTICIPANT_CODES: `${CODE},T5-OTHER`,
});

export function okResponse(data, usage = { input_tokens: 900, output_tokens: 300 }) {
  return { status: 'completed', output_text: JSON.stringify(data), usage: { ...usage, total_tokens: usage.input_tokens + usage.output_tokens } };
}

/**
 * Fake Responses API client. `script` maps the structured-output schema name (e.g.
 * 'learning_chat') to a function (params, callIndex) → raw model JSON, or → a full response
 * object when it has a `status` field, or throws to simulate a provider error.
 */
export function fakeModel(script = {}) {
  const calls = [];
  return {
    calls,
    async create(params) {
      calls.push(params);
      const name = params.text?.format?.name;
      const fn = script[name];
      if (!fn) throw new Error(`fake model: no script for ${name}`);
      const out = await fn(params, calls.length);
      return out && typeof out === 'object' && 'status' in out && 'output_text' in out ? out : okResponse(out);
    },
  };
}

export function makeServer({ env = {}, model = fakeModel(), store = createMemoryStore(), now } = {}) {
  const logs = [];
  const handler = createHandler({ env: { ...BASE_ENV, ...env }, modelClient: model, store, now, log: (e) => logs.push(e) });
  return { handler, model, store, logs };
}

/** Calls the handler like Vercel would and returns { status, body }. */
export async function call(handler, { operation, payload, code = CODE, method = 'POST', rawBody } = {}) {
  const req = { method, headers: code ? { 'x-participant-code': code } : {}, body: rawBody ?? { operation, payload } };
  let status = 200; let body = null;
  const res = {
    setHeader() { return this; },
    status(s) { status = s; return this; },
    json(b) { body = b; },
  };
  await handler(req, res);
  return { status, body };
}

/** fetch() replacement that routes the remote provider straight into the handler. */
export function fetchVia(handler) {
  return async (url, init) => {
    const parsed = JSON.parse(init.body);
    const { status, body } = await call(handler, { operation: parsed.operation, payload: parsed.payload, code: init.headers['X-Participant-Code'] });
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
}

export function makeLiveApp({ server = makeServer(), clock = makeClock(), participantId = CODE, extractPdf = null } = {}) {
  const config = structuredClone(DEFAULT_CONFIG);
  config.aiMode = 'live';
  const storage = createStorage(memoryBackend());
  const state = emptyState();
  const analytics = createAnalytics({ storage, now: clock.now, getContext: () => ({ participantId, participantKind: 'study', sessionId: 'ses-1', appVersion: 'test', aiMode: 'live' }) });
  const provider = createRemoteProvider({ config, getParticipantCode: () => participantId, fetchImpl: fetchVia(server.handler), local: createPracticeBank({ config, content }) });
  const ai = createAIService({ provider });
  const wf = createWorkflow({ state, save: () => {}, ai, analytics, config, content, now: clock.now, participant: () => ({ participantId, sessionId: 'ses-1' }), extractPdf });
  wf.ensureExampleProject();
  return { wf, state, analytics, config, server, clock };
}

/** A small pasted "lecture" used for custom-material tests. */
export const LECTURE_TEXT = [
  'Conditional probability. For events A and B with P(B) > 0, the conditional probability of A given B is P(A | B) = P(A ∩ B) / P(B). It restricts the sample space to B.',
  'Multiplication rule. Rearranging the definition gives P(A ∩ B) = P(A | B) · P(B). This is used to compute the probability that two events both happen.',
  'Independence. Events A and B are independent when P(A ∩ B) = P(A) · P(B). Equivalently P(A | B) = P(A): knowing B does not change the probability of A. Independent is not the same as disjoint.',
  'Bayes formula. P(A | B) = P(B | A) · P(A) / P(B). Example: a test for a rare disease with prevalence 1% and accuracy 99% still produces many false positives.',
].map((para) => `${para} ${'These notes continue with more detail on the same idea for revision. '.repeat(14)}`).join('\n\n');

/** Scripted model answers for the material analyzer, matching LECTURE_TEXT (one part per paragraph). */
export function analyzerScript({ extraConcept = null } = {}) {
  return () => ({
    language: 'en',
    concepts: [
      { key: 'conditional', name: 'Conditional probability', kind: 'definition', summary: 'Probability of A when we know B happened.', definition: 'P(A | B) = P(A ∩ B) / P(B) for P(B) > 0.', sourcePages: [1], examplePages: [], prerequisites: [], diagnosable: true },
      { key: 'multiplication', name: 'Multiplication rule', kind: 'property', summary: 'P(A ∩ B) = P(A | B) P(B).', definition: null, sourcePages: [2], examplePages: [], prerequisites: [{ key: 'conditional', basis: 'explicit' }], diagnosable: true },
      { key: 'independence', name: 'Independence', kind: 'definition', summary: 'Knowing B does not change the probability of A.', definition: 'P(A ∩ B) = P(A) · P(B).', sourcePages: [3], examplePages: [], prerequisites: [{ key: 'multiplication', basis: 'inferred' }], diagnosable: true },
      ...(extraConcept ? [extraConcept] : []),
    ],
    suggestedTopics: [{ title: 'Conditioning and independence', conceptKeys: ['conditional', 'multiplication', 'independence'] }],
    contentNotes: null,
  });
}
