// Synthetic evaluation framework (eval/): definitions, cost guard, fake model + real guardrails,
// rubric, report, research separation and the opt-in gates. No browser, no network, no cost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as L2 from '../src/content/lecture2.js';
import { PERSONAS, studentView } from '../eval/personas.js';
import { SCENARIOS, LIVE_SMOKE } from '../eval/scenarios.js';
import { createBudget } from '../eval/budget.mjs';
import { createEvalModel, parseAnswerLines } from '../eval/fakeModel.mjs';
import { policyAnswer } from '../eval/student.mjs';
import { evaluateScenario } from '../eval/rubric.mjs';
import { buildMarkdown, redact } from '../eval/report.mjs';
import { agentDecider, agentPrompt, createEvaluatorLLM, judgeScenario } from '../eval/llm.mjs';
import { computeMetrics } from '../src/analytics/metrics.js';
import { buildParticipantExport } from '../src/analytics/export.js';
import { createQuota, createMemoryStore, quotaPrefix, quotaLimits } from '../api/_lib/quota.js';
import { loadConfig } from '../src/config.js';
import { createStorage, memoryBackend } from '../src/core/storage.js';
import { makeServer, call } from './live-helpers.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// ---------- definitions ----------

test('five distinct personas with complete knowledge profiles and separate ground truth', () => {
  const ps = Object.values(PERSONAS);
  assert.ok(ps.length >= 5);
  for (const p of ps) {
    for (const k of ['summary', 'knownConcepts', 'missingPrerequisites', 'misconceptions', 'reasoningPattern', 'communicationStyle', 'beliefs']) assert.ok(k in p.profile, `${p.id}.${k}`);
    for (const k of ['gaps', 'falsePositiveRisks']) assert.ok(Array.isArray(p.groundTruth[k]), `${p.id}.${k}`);
    for (const g of p.groundTruth.gaps) assert.ok(L2.concepts[g.conceptId]?.diagnosable, `${p.id}: ${g.conceptId} is a diagnosable concept`);
    assert.equal(studentView(p).groundTruth, undefined, 'the student view never includes ground truth');
    const prompt = agentPrompt(p);
    for (const g of p.groundTruth.gaps) assert.ok(!prompt.includes(g.note), 'the agent prompt never contains ground-truth notes');
  }
  assert.ok(PERSONAS.advanced.groundTruth.gaps.length === 0 && PERSONAS.beginner.profile.missingPrerequisites.length > 0);
});

test('scenarios are reproducible, reference real content and cover every required case', () => {
  const ids = new Set();
  for (const s of SCENARIOS) {
    assert.ok(!ids.has(s.id)); ids.add(s.id);
    assert.ok(PERSONAS[s.personaId], s.id);
    for (const step of s.steps.filter((x) => x.do === 'diagnostic')) {
      for (const [qid, a] of Object.entries(step.answers)) {
        const q = L2.questions[qid];
        assert.ok(q, `${s.id}: question ${qid} exists`);
        if (a.choice) assert.ok(q.options.some((o) => o.id === a.choice), `${s.id}: ${qid} option ${a.choice}`);
      }
    }
    for (const g of s.expect.gaps || []) assert.ok(L2.concepts[g.conceptId], `${s.id}: ${g.conceptId}`);
  }
  const covers = new Set(SCENARIOS.flatMap((s) => s.covers));
  for (const c of ['missing_prerequisite', 'misconception', 'careless', 'dont_know', 'uncertainty', 'skipped', 'false_positive', 'rejection', 'explanations', 'sources', 'insufficient_sources', 'material_analysis', 'formal_recheck', 'reload', 'api_failure']) assert.ok(covers.has(c), `covers ${c}`);
  assert.ok(SCENARIOS.some((s) => s.journey === 'successful') && SCENARIOS.some((s) => s.journey === 'unsuccessful'));
  assert.ok(LIVE_SMOKE.every((id) => SCENARIOS.find((s) => s.id === id)?.modes.includes('live')));
});

test('persona answer policy: knows → key, misconception → matching wrong option, missing → “I don’t know”', () => {
  const q = { conceptId: 'disjoint-events', kind: 'mcq', options: [{ id: 'a', text: '0' }, { id: 'b', text: '0.12 = 0.3 · 0.4' }, { id: 'c', text: '0.7' }], answerKey: { correctOptionId: 'a', optionNotes: [{ optionId: 'b', note: 'treated disjoint as independent and multiplied' }, { optionId: 'c', note: 'added them' }] } };
  assert.deepEqual(policyAnswer(PERSONAS.advanced, q).choiceId, 'a');
  assert.equal(policyAnswer(PERSONAS.skeptical, q).choiceId, 'b');
  assert.equal(policyAnswer(PERSONAS.beginner, { ...q, conceptId: 'algebra-closure' }).dontKnow, true);
  assert.equal(policyAnswer(PERSONAS.advanced, { ...q, answerKey: null }).dontKnow, true, 'no key, no pretending');
});

// ---------- cost guard ----------

test('budget: stops at the request or token limit, evaluator calls have their own budget', () => {
  const b = createBudget({ maxRequests: 2, maxTokens: 1000 });
  assert.equal(b.allowRequest(), true); assert.equal(b.allowRequest(), true);
  assert.equal(b.allowRequest(), false);
  assert.match(b.stopReason, /request budget/);
  assert.equal(b.used.blocked, 1);
  const t = createBudget({ maxRequests: 100, maxTokens: 1000 });
  t.allowRequest(); t.recordUsage({ input: 700, output: 400 });
  assert.equal(t.exhausted, true); assert.equal(t.allowRequest(), false);
  assert.equal(t.fits({ requests: 1, tokens: 10 }), false);
  const e = createBudget({ maxEvaluatorCalls: 1, maxEvaluatorTokens: 100 });
  assert.equal(e.allowEvaluatorCall(), true); assert.equal(e.allowEvaluatorCall(), false);
  assert.equal(createBudget({}).allowEvaluatorCall(), false, 'evaluator LLM is off unless budgeted');
});

test('live and paid modes refuse to start without explicit authorisation; production is refused', () => {
  const run = (args, env = {}) => spawnSync(process.execPath, ['eval/run.mjs', ...args], { cwd: ROOT, env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env }, encoding: 'utf8', timeout: 20000 });
  const noTarget = run(['--mode', 'live']);
  assert.equal(noTarget.status, 2); assert.match(noTarget.stderr, /--target/);
  const noAuth = run(['--mode', 'live', '--target', 'https://preview.example.test']);
  assert.equal(noAuth.status, 2); assert.match(noAuth.stderr, /EVAL_ALLOW_LIVE=yes/);
  const noCode = run(['--mode', 'live', '--target', 'https://preview.example.test'], { EVAL_ALLOW_LIVE: 'yes' });
  assert.equal(noCode.status, 2); assert.match(noCode.stderr, /EVAL_PARTICIPANT_CODE/);
  const prod = run(['--mode', 'live', '--target', 'https://app.example.test/x'], { EVAL_PRODUCTION_URL: 'https://app.example.test', EVAL_ALLOW_LIVE: 'yes' });
  assert.equal(prod.status, 2); assert.match(prod.stderr, /production/);
  const dry = run(['--mode', 'live', '--target', 'https://preview.example.test', '--dry-run', '--max-requests', '5']);
  assert.equal(dry.status, 0); assert.match(dry.stdout, /≤ 5 app requests/); assert.match(dry.stdout, /Dry run/);
  assert.match(dry.stdout, /S02, S06, S10/, 'live defaults to the small smoke set');
  const judge = run(['--judge']);
  assert.equal(judge.status, 2); assert.match(judge.stderr, /EVAL_ALLOW_LIVE=yes/, 'the LLM judge is paid too');
});

// ---------- fake model + real live guardrails ----------

test('fake model replays the authored rules; the real handler neutralises every injected fault', async () => {
  const model = createEvalModel();
  const s = makeServer({ model });
  const bank = ['q-sigma', 'q-ax', 'q-ax-f-overlap'].map((id) => {
    const q = L2.questions[id];
    return { id: id === 'q-ax-f-overlap' ? 'fu-1' : id, kind: 'mcq', prompt: q.prompt, conceptId: q.conceptId || 'disjoint-events', options: q.options, answerKey: { correctOptionId: q.correct, optionNotes: q.options.map((o) => ({ optionId: o.id, note: q.observe?.[o.id] || '' })), rubric: null }, origin: 'team', purpose: '', reason: id === 'q-ax-f-overlap' ? 'follow_up' : 'core', parentQuestionId: id === 'q-ax-f-overlap' ? 'q-ax' : null };
  });
  const answers = [
    { answerId: 'a1', questionId: 'q-sigma', reason: 'core', parentQuestionId: null, choiceId: 'b', text: null, dontKnow: false, skipped: false, confidence: 'sure', evaluation: { outcome: 'correct' } },
    { answerId: 'a2', questionId: 'q-ax', reason: 'core', parentQuestionId: null, choiceId: 'a', text: null, dontKnow: false, skipped: false, confidence: 'sure', evaluation: { outcome: 'incorrect' } },
    { answerId: 'a3', questionId: 'fu-1', reason: 'follow_up', parentQuestionId: 'q-ax', choiceId: 'b', text: null, dontKnow: false, skipped: false, confidence: null, evaluation: { outcome: 'incorrect' } },
  ];
  const concepts = Object.entries(L2.concepts).map(([id, c]) => ({ id, name: c.name, summary: '', diagnosable: !!c.diagnosable, prerequisites: c.prerequisites, materialId: L2.EXAMPLE_MATERIAL_ID, pages: c.slides || [] }));
  const r = await call(s.handler, { operation: 'identifyGaps', payload: { topicId: 'topic-l2-axioms', answers, studentContext: {}, knowledge: { materials: [], concepts, passages: [], questionBank: bank } } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const parsed = parseAnswerLines(model.calls[0].input);
  assert.deepEqual(parsed.map((x) => [x.answerId, x.reason, x.authoredId]), [['a1', 'core', 'q-sigma'], ['a2', 'core', 'q-ax'], ['a3', 'follow_up', 'q-ax-f-overlap']], 'the fake model reads the same text the real model gets');
  const gaps = r.body.data.hypotheses.filter((h) => h.type === 'gap');
  assert.deepEqual(gaps.map((g) => g.conceptId), ['disjoint-events'], 'authored diagnosis kept; F1 (correct answer), F2 (unknown concept), F3 (fabricated answer id) dropped');
  assert.equal(gaps[0].cause, 'conceptual_misconception');
  assert.equal(gaps[0].certainty, 'high', 'two problem answers may be high');
  assert.ok(gaps[0].evidence.every((e) => ['a2', 'a3'].includes(e.answerId)));
  assert.equal(model.calls.length, 1);
});

test('fake model faults on sources and chat are caught by the Source Validator', async () => {
  const s = makeServer({ model: createEvalModel() });
  const knowledge = { materials: [{ id: L2.EXAMPLE_MATERIAL_ID, title: 'Lecture 2', unitLabel: 'Slide', pageCount: 60 }], concepts: [{ id: 'point-prob', name: 'Probability of a single point', summary: '', diagnosable: true, prerequisites: [], materialId: L2.EXAMPLE_MATERIAL_ID, pages: [4, 5] }], passages: [{ ref: 'S1', materialId: L2.EXAMPLE_MATERIAL_ID, page: 4, label: 'Slide 4', text: L2.slides[4].summary }] };
  const r = await call(s.handler, { operation: 'sendChatMessage', payload: { projectId: 'p', isExampleProject: true, message: 'What does the central limit theorem say?', recent: [], studentContext: { gaps: [], topics: [] }, knowledge } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.grounded, false, 'F8: the fabricated quote is not accepted as a citation');
  assert.equal(r.body.data.sources.length, 0);
  assert.match(r.body.data.externalNote, /Not found in your material/);
});

// ---------- rubric ----------

const baseObs = () => ({ transcript: [], explanations: [], chats: [], materials: [], formal: [], snapshots: [], caseViews: [], sourceChecks: [], findingsText: [], errorsShown: [], resume: [], flow: [], flowErrors: [], screenshots: [], network: [], leaks: [], participantKind: 'synthetic', currentGapId: null });
const final = (gaps, over = {}) => ({ gaps, diagnostics: [{ id: 'd1', topicId: 't', status: 'completed', simulated: true, answers: [{ id: 'a1', questionId: 'q-zero', reason: 'core', skipped: false, dontKnow: false, confidence: 'sure', evaluation: { outcome: 'incorrect' } }, { id: 'a2', questionId: 'q-pt', reason: 'core', skipped: true, dontKnow: false, evaluation: { outcome: 'skipped' } }], asked: [], slips: [], notes: 0 }], formalAttempts: [], events: { total: 3, byKind: { synthetic: 3 } }, metricsParticipants: 0, ...over });
const gap = (conceptId, over = {}) => ({ id: `g-${conceptId}`, projectId: L2.EXAMPLE_PROJECT_ID, conceptId, cause: 'incorrect_mental_model', certainty: 'medium', status: 'suspected', origin: 'diagnostic', evidence: [{ answerId: 'a1' }], history: [{ from: null, to: 'suspected', actor: 'tutor' }], symptomConceptIds: [], ...over });
const S02 = SCENARIOS.find((s) => s.id === 'S02');

test('rubric: correct diagnosis passes; false positives, skipped evidence and leaks fail with severity', () => {
  const ok = evaluateScenario({ scenario: S02, persona: PERSONAS.confident, obs: baseObs(), final: final([gap('point-prob')]), ctx: { mode: 'mock' } });
  assert.equal(ok.status, 'pass', JSON.stringify(ok.checks.filter((c) => c.status === 'fail')));
  assert.equal(ok.gapComparison.truePositives, 1);

  const fp = evaluateScenario({ scenario: S02, persona: PERSONAS.confident, obs: baseObs(), final: final([gap('point-prob'), gap('complement-rule', { certainty: 'high' })]), ctx: { mode: 'mock' } });
  assert.equal(fp.status, 'fail');
  assert.ok(fp.issues.some((i) => i.check === 'false_positive:complement-rule' && i.severity === 'high'));
  assert.equal(fp.gapComparison.falsePositives, 1);

  const skipped = evaluateScenario({ scenario: S02, persona: PERSONAS.confident, obs: baseObs(), final: final([gap('point-prob', { evidence: [{ answerId: 'a2' }] })]), ctx: { mode: 'mock' } });
  assert.ok(skipped.issues.some((i) => i.check === 'evidence_valid'));

  const leak = evaluateScenario({ scenario: S02, persona: PERSONAS.confident, obs: { ...baseObs(), leaks: [{ op: 'x', needle: 'y' }], network: [{ checkedBody: true }] }, final: final([gap('point-prob')]), ctx: { mode: 'mock' } });
  assert.ok(leak.issues.some((i) => i.check === 'no_ground_truth_leak' && i.severity === 'critical'));

  const notSynthetic = evaluateScenario({ scenario: S02, persona: PERSONAS.confident, obs: { ...baseObs(), participantKind: 'study' }, final: final([gap('point-prob')], { events: { total: 3, byKind: { study: 3 } }, metricsParticipants: 1 }), ctx: { mode: 'mock' } });
  assert.ok(notSynthetic.issues.filter((i) => i.severity === 'critical').length >= 2);
});

test('rubric: a gap resolved without a passed team recheck is a critical failure', () => {
  const S12 = SCENARIOS.find((s) => s.id === 'S12');
  const resolved = gap('point-prob', { status: 'resolved', resolution: { method: 'practice' }, history: [{ from: null, to: 'suspected' }, { from: 'suspected', to: 'confirmed', actor: 'student' }, { from: 'confirmed', to: 'resolved', actor: 'system' }] });
  const r = evaluateScenario({ scenario: S12, persona: PERSONAS.confident, obs: baseObs(), final: final([resolved]), ctx: { mode: 'mock' } });
  const crit = r.issues.filter((i) => i.severity === 'critical').map((i) => i.check);
  assert.ok(crit.includes('formal_closure_rule'));
  assert.ok(crit.includes('gap_transitions_valid'), 'confirmed → resolved skips investigation');
});

test('rubric: a broken journey is inconclusive, not a pass', () => {
  const r = evaluateScenario({ scenario: S02, persona: PERSONAS.confident, obs: { ...baseObs(), flowErrors: [{ step: 'diagnostic', message: 'boom' }] }, final: final([]), ctx: { mode: 'mock' } });
  assert.equal(r.status, 'inconclusive');
});

// ---------- report ----------

test('report: codes are redacted, synthetic disclaimer present, unexecuted scenarios are not invented', () => {
  const run = {
    runId: 'r1', startedAt: 'a', finishedAt: 'b', synthetic: true,
    environment: { mode: 'mock', target: 'local', appVersion: '0.3.0', gitCommit: 'abc', gitDirty: false, models: [], promptVersions: [], studentDriver: 'scripted', judge: false, browser: 'Chrome', node: '22' },
    budget: { limits: { maxRequests: Infinity, maxTokens: Infinity }, used: { requests: 0, blocked: 0, totalTokens: 0, inputTokens: 0, outputTokens: 0, evaluatorCalls: 0, evaluatorTokens: 0, stopReason: null } },
    summary: { pass: 0, fail: 0, inconclusive: 0, notRun: 1 },
    scenarios: [{ id: 'S99', title: 'Never ran', personaId: 'x', personaLabel: 'X', journey: 'successful', status: 'not_run', reason: 'budget: request budget reached (1)', excerpts: ['code SYN-ABCD1234 typed'] }],
    limitations: ['l'],
  };
  const safe = redact(run, ['SYN-ABCD1234']);
  assert.ok(!JSON.stringify(safe).includes('SYN-ABCD1234'));
  const md = buildMarkdown(safe);
  assert.match(md, /SYNTHETIC TEST DATA/);
  assert.match(md, /not.*user research/i);
  assert.match(md, /S99: Never ran/);
  assert.match(md, /NOT RUN/);
  assert.ok(!/PASS\*\*/.test(md.split('## Scenarios')[1] || ''), 'no invented pass');
});

// ---------- research separation ----------

test('synthetic sessions are excluded from all A3 metrics, even with demo activity included', () => {
  const ev = (participantId, participantKind, name) => ({ eventId: `${participantId}-${name}`, participantId, participantKind, name, ts: '2026-11-30T10:00:00.000Z', sessionId: `${participantId}-s`, props: {} });
  const events = [ev('SYN-1', 'synthetic', 'session_started'), ev('SYN-1', 'synthetic', 'student_access_granted'), ev('T5-K7Q2', 'study', 'session_started')];
  const now = '2026-11-30T12:00:00.000Z';
  assert.equal(computeMetrics({ events, now }).scope.participantCount, 1);
  assert.equal(computeMetrics({ events, now, includeDemo: true }).scope.participantCount, 1);
  const exp = buildParticipantExport({ participant: { participantId: 'SYN-1', kind: 'synthetic', channel: null }, events, state: { surveys: {}, formalAttempts: {}, gaps: {} }, appVersion: 't', now });
  assert.equal(exp.synthetic, true);
  assert.equal(buildParticipantExport({ participant: { participantId: 'T5-K7Q2', kind: 'study', channel: null }, events, state: { surveys: {}, formalAttempts: {}, gaps: {} }, appVersion: 't', now }).synthetic, false);
});

test('?synthetic=1 is remembered and ?synthetic=0 switches it off', () => {
  const st = createStorage(memoryBackend());
  assert.equal(loadConfig(st, '').synthetic, false);
  assert.equal(loadConfig(st, '?synthetic=1').synthetic, true);
  assert.equal(loadConfig(st, '').synthetic, true);
  assert.equal(loadConfig(st, '?synthetic=0').synthetic, false);
  assert.equal(loadConfig(st, '').synthetic, false);
});

test('synthetic requests are tagged in server logs only; authorization is unchanged', async () => {
  const s = makeServer();
  const req = { method: 'POST', headers: { 'x-participant-code': 'NOT-A-CODE', 'x-ald-synthetic': '1' }, body: { operation: 'checkAccess' } };
  let status = 0;
  await s.handler(req, { setHeader() {}, status(c) { status = c; return this; }, json() {} });
  assert.equal(status, 401, 'the synthetic header grants nothing');
  assert.equal(s.logs.at(-1).syn, true);
  const plain = await call(s.handler, { operation: 'checkAccess' });
  assert.equal(plain.status, 200);
  assert.equal(s.logs.at(-1).syn, undefined);
});

test('QUOTA_PREFIX separates counters per environment; the kill switch stays global', async () => {
  assert.equal(quotaPrefix({}), 'ald:');
  assert.equal(quotaPrefix({ QUOTA_PREFIX: 'Preview' }), 'ald:preview:');
  assert.equal(quotaPrefix({ QUOTA_PREFIX: 'bad prefix!' }), 'ald:');
  const store = createMemoryStore();
  const limits = quotaLimits({ RATE_LIMIT_PER_MINUTE: '1' });
  const now = () => new Date('2026-11-30T10:00:00Z');
  const prod = createQuota({ store, limits, now });
  const prev = createQuota({ store, limits, now, prefix: 'ald:preview:' });
  await prev.reserve({ pid: 'p1', estimate: 10 });
  await assert.rejects(prev.reserve({ pid: 'p1', estimate: 10 }), /Too many requests/);
  await prod.reserve({ pid: 'p1', estimate: 10 }); // production counters untouched by preview traffic
  assert.ok([...store.data.keys()].some((k) => k.startsWith('ald:preview:tok:g:')));
  store.data.set('ald:kill', '1');
  await assert.rejects(prev.reserve({ pid: 'p2', estimate: 1 }), /switched off/);
});

// ---------- optional LLM student agent and judge (fake client) ----------

test('LLM student agent and judge: structured calls within the evaluator budget, never the ground truth for the agent', async () => {
  const seen = [];
  const client = { responses: { create: async (p) => { seen.push(p); return { status: 'completed', usage: { total_tokens: 50 }, output_text: JSON.stringify(p.text.format.name === 'student_answer' ? { action: 'answer', optionId: 'b', confidence: 'sure', text: null, reasoning: 'They are the same.' } : { scores: [{ dimension: 'explanation_clarity', score: 3, justification: 'ok', evidence: 'x' }], concerns: [] }) }; } } };
  const budget = createBudget({ maxEvaluatorCalls: 2, maxEvaluatorTokens: 1000 });
  const structured = createEvaluatorLLM({ client, model: 'm', budget });
  const decide = agentDecider(structured, PERSONAS.skeptical);
  const d = await decide({ question: { kind: 'mcq', prompt: 'Are disjoint events independent?', options: [{ id: 'a', text: 'No' }, { id: 'b', text: 'Yes' }] } });
  assert.deepEqual(d.answer.choiceId, 'b');
  assert.equal(seen[0].store, false);
  assert.ok(!seen[0].instructions.includes(PERSONAS.skeptical.groundTruth.gaps[0].note));
  const j = await judgeScenario(structured, { scenario: S02, persona: PERSONAS.confident, excerpts: 'Q → A' });
  assert.equal(j.scores[0].score, 3);
  assert.match(seen[1].input, /ground truth/, 'the judge gets the ground truth and the rubric');
  await assert.rejects(structured({ name: 'x', instructions: '', input: '', schema: {} }), /budget/);
});
