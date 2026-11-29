import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, runDiagnostic, T1, T2 } from './helpers.js';

const gapsByConcept = (state) => Object.values(state.gaps).reduce((m, g) => ((m[g.conceptId] = m[g.conceptId] || []).push(g), m), {});

test('all-correct, confident answers produce no gaps and no follow-ups', async () => {
  const { wf, state } = makeApp();
  const diag = await runDiagnostic(wf, T1, {
    'q-pt': { choiceId: 'b', confidence: 'sure' },
    'q-geo': { choiceId: 'c', confidence: 'sure' },
    'q-test': { choiceId: 'b', confidence: 'sure' },
  });
  assert.equal(diag.status, 'completed');
  assert.equal(diag.asked.length, 3, 'only core questions were asked');
  assert.equal(Object.keys(state.gaps).length, 0);
  assert.equal(diag.notes.filter((n) => n.noteKind === 'solid').length, 3);
});

test('skipped (unanswered) questions never generate gaps', async () => {
  const { wf, state } = makeApp();
  const diag = await runDiagnostic(wf, T1, {
    'q-pt': { skipped: true },
    'q-geo': { skipped: true },
    'q-test': { skipped: true },
  });
  assert.equal(diag.status, 'completed');
  assert.equal(Object.keys(state.gaps).length, 0);
  assert.equal(diag.asked.length, 3, 'skips do not trigger follow-ups');
});

test('wrong answer + skipped follow-up gives only a low-certainty gap', async () => {
  const { wf, state } = makeApp();
  await runDiagnostic(wf, T1, {
    'q-pt': { choiceId: 'c' },
    'q-pt-f-eps': { skipped: true },
    'q-geo': { choiceId: 'c' },
    'q-test': { choiceId: 'b' },
  });
  const gaps = Object.values(state.gaps);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].certainty, 'low');
  assert.equal(gaps[0].evidence.length, 1, 'the skipped follow-up is not evidence');
});

test('wrong answer leads to a clarifying follow-up and a root-cause hypothesis', async () => {
  const { wf, state } = makeApp();
  const diag = await runDiagnostic(wf, T1, {
    'q-pt': { choiceId: 'c', confidence: 'sure' },
    'q-pt-f-eps': { choiceId: 'a' },
    'q-geo': { choiceId: 'c' },
    'q-test': { choiceId: 'b' },
  });
  const followUps = diag.asked.filter((a) => a.reason === 'follow_up');
  assert.equal(followUps.length, 1);
  assert.ok(followUps[0].whyAsked, 'student is told why the follow-up is asked');
  const [gap] = Object.values(state.gaps);
  assert.equal(gap.conceptId, 'point-prob');
  assert.equal(gap.cause, 'missing_prerequisite');
  assert.equal(gap.status, 'suspected');
  assert.equal(gap.evidence.length, 2);
});

test('the root cause may be a different concept than the question (symptom vs cause)', async () => {
  const { wf, state } = makeApp();
  await runDiagnostic(wf, T1, {
    'q-pt': { choiceId: 'b' }, 'q-geo': { choiceId: 'c' },
    'q-test': { choiceId: 'a' }, 'q-test-f-np': { choiceId: 'b' },
  });
  const [gap] = Object.values(state.gaps);
  assert.equal(gap.symptomConceptIds[0], 'rand-testing');
  assert.equal(gap.conceptId, 'union-overlap');
  assert.equal(gap.misconceptionId, 'mc-prob-above-one');
});

test('repeated symptoms of the same root cause are merged, not duplicated', async () => {
  const { wf, state } = makeApp();
  await runDiagnostic(wf, T1, {
    'q-pt': { choiceId: 'b' },
    'q-geo': { choiceId: 'b' }, 'q-geo-f-triangles': { choiceId: 'a' }, // event vs complement
    'q-test': { choiceId: 'c' }, 'q-test-f-open': { text: 'the chance that the bug is found' }, // also event vs complement
  });
  const byConcept = gapsByConcept(state);
  assert.equal(byConcept['complement-rule'].length, 1, 'one gap for the shared root cause');
  assert.equal(byConcept['complement-rule'][0].evidence.length, 4, 'evidence from both questions');
  assert.deepEqual(byConcept['complement-rule'][0].symptomConceptIds.sort(), ['geo-prob', 'rand-testing']);
});

test('careless mistakes are reported as slips, not gaps', async () => {
  const { wf, state } = makeApp();
  const diag = await runDiagnostic(wf, T1, {
    'q-pt': { choiceId: 'b' },
    'q-geo': { choiceId: 'b' }, 'q-geo-f-triangles': { choiceId: 'b' },
    'q-test': { choiceId: 'c' }, 'q-test-f-open': { text: 'every test misses the bug' },
  });
  assert.equal(Object.keys(state.gaps).length, 0);
  assert.equal(diag.slips.length, 2);
});

test('"I don\'t know" is probed, and "guessing" on a correct answer is checked', async () => {
  const { wf, state } = makeApp();
  const diag = await runDiagnostic(wf, T1, {
    'q-pt': { dontKnow: true }, 'q-pt-f-interval': { choiceId: 'a' }, // knows intervals → unclear-cause gap
    'q-geo': { choiceId: 'c', confidence: 'guess' }, 'q-geo-f-area': { choiceId: 'a' }, // guessed but fine
    'q-test': { choiceId: 'b' },
  });
  const gaps = Object.values(state.gaps);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].cause, 'insufficient_evidence');
  assert.equal(gaps[0].certainty, 'low');
  assert.ok(diag.notes.some((n) => n.noteKind === 'guess_ok'));
});

test('question budget: at most one follow-up per core question, never repeated', async () => {
  const { wf } = makeApp();
  const diag = await runDiagnostic(wf, T2, {
    'q-sigma': { choiceId: 'a' }, 'q-sigma-f-algebra': { choiceId: 'b' },
    'q-ax': { choiceId: 'a' }, 'q-ax-f-overlap': { choiceId: 'b' },
    'q-union': { choiceId: 'a' }, 'q-union-f-why': { choiceId: 'b' },
    'q-zero': { choiceId: 'b' }, 'q-zero-f-point': { choiceId: 'b' },
  });
  const ids = diag.asked.map((a) => a.question.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const core of diag.coreQuestionIds) {
    assert.ok(diag.asked.filter((a) => a.parentQuestionId === core).length <= 1);
  }
  assert.ok(diag.coreQuestionIds.length <= 5);
});

test('a failed AI call rolls the answer back so the student can retry', async () => {
  const { wf, state, config } = makeApp();
  const diag = await wf.startDiagnostic(T1);
  config.mockErrorOperation = 'submitDiagnosticAnswer';
  await assert.rejects(() => wf.answer(diag.id, { choiceId: 'b' }), (e) => e.code === 'provider_error');
  assert.equal(diag.answers.length, 0);
  assert.equal(diag.currentQuestionId, 'q-pt');
  config.mockErrorOperation = null;
  await wf.answer(diag.id, { choiceId: 'b' });
  assert.equal(state.diagnostics[diag.id].answers.length, 1);
});
