import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, runDiagnostic, T1 } from './helpers.js';
import { InvalidTransitionError } from '../src/domain/gaps.js';
import { validateFormalBank } from '../src/domain/verification.js';

async function appWithPointGap() {
  const app = makeApp();
  await runDiagnostic(app.wf, T1, {
    'q-pt': { choiceId: 'c' }, 'q-pt-f-eps': { choiceId: 'b' },
    'q-geo': { choiceId: 'c' }, 'q-test': { choiceId: 'b' },
  });
  const gap = Object.values(app.state.gaps)[0];
  return { ...app, gap };
}

test('rejected gaps are not treated as confirmed and cannot be explained', async () => {
  const { wf, state, gap } = await appWithPointGap();
  wf.reviewGap(gap.id, 'reject', 'knew_it');
  assert.equal(state.gaps[gap.id].status, 'rejected');
  assert.equal(state.gaps[gap.id].rejectionReason, 'knew_it');
  await assert.rejects(() => wf.explain(gap.id), /Confirm the gap first/);
  assert.equal(wf.overview().working.length, 0);
});

test('a later diagnostic does not silently reopen a rejected gap', async () => {
  const { wf, state, gap } = await appWithPointGap();
  wf.reviewGap(gap.id, 'reject');
  // Topic 2 also tests "probability 0" → same root concept point-prob
  await runDiagnostic(wf, 'topic-l2-axioms', {
    'q-sigma': { choiceId: 'b' }, 'q-ax': { choiceId: 'c' }, 'q-union': { choiceId: 'b' },
    'q-zero': { choiceId: 'b' }, 'q-zero-f-point': { choiceId: 'b' },
  });
  const point = Object.values(state.gaps).filter((g) => g.conceptId === 'point-prob');
  assert.equal(point.length, 2);
  assert.equal(state.gaps[gap.id].status, 'rejected', 'original rejection stands');
  const fresh = point.find((g) => g.id !== gap.id);
  assert.equal(fresh.status, 'suspected');
  assert.deepEqual(fresh.relatedGapIds, [gap.id]);
});

test('forbidden status jumps are refused', async () => {
  const { wf, state, gap } = await appWithPointGap();
  const { transitionGap } = await import('../src/domain/gaps.js');
  assert.throws(() => transitionGap(wf.state, gap.id, 'resolved', { now: 'x' }), InvalidTransitionError);
  assert.throws(() => transitionGap(wf.state, gap.id, 'under_investigation', { now: 'x' }), InvalidTransitionError);
  // Without a passed formal recheck, confirming resolution does nothing.
  assert.equal(wf.confirmResolution(gap.id, true).resolved, false);
  assert.equal(state.gaps[gap.id].status, 'suspected');
});

test('self-reported understanding never resolves a gap', async () => {
  const { wf, state, gap } = await appWithPointGap();
  wf.reviewGap(gap.id, 'confirm');
  const exp = await wf.explain(gap.id);
  assert.equal(state.gaps[gap.id].status, 'under_investigation');
  await wf.explanationFeedback(exp.id, 'understood');
  assert.equal(state.gaps[gap.id].status, 'ready_for_verification');
});

test('alternative explanations use a different strategy each time', async () => {
  const { wf, gap } = await appWithPointGap();
  wf.reviewGap(gap.id, 'confirm');
  const seen = [];
  let e = await wf.explain(gap.id);
  seen.push(e.strategy);
  for (let i = 0; i < 6; i++) {
    const r = await wf.explanationFeedback(e.id, 'different');
    e = r.explanation;
    if (e.exhausted) break;
    assert.ok(!seen.includes(e.strategy), `strategy ${e.strategy} repeated`);
    seen.push(e.strategy);
  }
  assert.ok(e.exhausted, 'eventually says it is out of new angles instead of rephrasing');
  assert.ok(seen.length >= 4);
});

test('prerequisite request explains the prerequisite concept', async () => {
  const { wf, gap } = await appWithPointGap();
  wf.reviewGap(gap.id, 'confirm');
  const e = await wf.explain(gap.id);
  const r = await wf.explanationFeedback(e.id, 'prerequisite');
  assert.equal(r.explanation.strategy, 'prerequisite');
  assert.equal(r.explanation.conceptId, 'interval-prob');
});

test('explanation blocks are labelled as slide-grounded or external', async () => {
  const { wf, gap } = await appWithPointGap();
  wf.reviewGap(gap.id, 'confirm');
  const e = await wf.explain(gap.id, { strategy: 'steps' });
  assert.ok(e.blocks.length <= 4);
  for (const b of e.blocks) {
    assert.ok(b.source.kind === 'external' || (b.source.kind === 'material' && Number.isInteger(b.source.page)));
  }
  assert.ok(e.blocks.some((b) => b.source.kind === 'external'), 'external knowledge is labelled');
});

test('practice success makes a gap ready to verify but never resolves it', async () => {
  const { wf, state, gap } = await appWithPointGap();
  wf.reviewGap(gap.id, 'confirm');
  await wf.explain(gap.id);
  const { task } = await wf.nextPractice(gap.id);
  assert.ok(task && !('correct' in task), 'tasks reach the client without the answer key');
  const res = await wf.submitPractice(gap.id, task, 'b');
  assert.equal(res.evaluation.correct, true);
  assert.equal(state.gaps[gap.id].status, 'ready_for_verification');
  assert.notEqual(state.gaps[gap.id].status, 'resolved');
});

test('failed practice keeps the gap open', async () => {
  const { wf, state, gap } = await appWithPointGap();
  wf.reviewGap(gap.id, 'confirm');
  const e = await wf.explain(gap.id);
  await wf.explanationFeedback(e.id, 'understood');
  const { task } = await wf.nextPractice(gap.id);
  await wf.submitPractice(gap.id, task, 'a');
  assert.equal(state.gaps[gap.id].status, 'under_investigation');
});

test('formal recheck: failure keeps the gap open; items are single-use', async () => {
  const { wf, state, gap } = await appWithPointGap();
  wf.reviewGap(gap.id, 'confirm');
  const e = await wf.explain(gap.id);
  await wf.explanationFeedback(e.id, 'understood');
  const avail = wf.formalStatus(gap.id);
  assert.equal(avail.available, true);
  assert.equal(avail.item.authoredBy, 'team');
  const attempt = wf.submitFormal(gap.id, { choiceId: 'b' });
  assert.equal(attempt.result, 'failed');
  assert.equal(state.gaps[gap.id].status, 'under_investigation');
  const again = wf.formalStatus(gap.id);
  assert.equal(again.available, false);
  assert.equal(again.reason, 'items_used');
});

test('formal recheck pass + student confirmation resolves exactly once', async () => {
  const { wf, state, analytics, gap } = await appWithPointGap();
  wf.reviewGap(gap.id, 'confirm');
  await wf.explain(gap.id);
  wf.submitFormal(gap.id, { choiceId: 'a' });
  assert.notEqual(state.gaps[gap.id].status, 'resolved', 'passing alone does not resolve');
  const notYet = wf.confirmResolution(gap.id, false);
  assert.equal(notYet.resolved, false);
  assert.equal(state.gaps[gap.id].status, 'ready_for_verification');
  const yes = wf.confirmResolution(gap.id, true);
  assert.equal(yes.resolved, true);
  assert.equal(state.gaps[gap.id].status, 'resolved');
  wf.confirmResolution(gap.id, true); // repeated click
  const closures = analytics.all().filter((e) => e.name === 'gap_formally_resolved');
  assert.equal(closures.length, 1);
});

test('concepts without a team-authored item cannot be formally closed', async () => {
  const app = makeApp();
  await runDiagnostic(app.wf, T1, {
    'q-pt': { choiceId: 'a' }, 'q-pt-f-interval': { choiceId: 'b' }, // → interval-prob (no team item)
    'q-geo': { choiceId: 'c' }, 'q-test': { choiceId: 'b' },
  });
  const gap = Object.values(app.state.gaps)[0];
  assert.equal(gap.conceptId, 'interval-prob');
  app.wf.reviewGap(gap.id, 'confirm');
  await app.wf.explain(gap.id);
  const a = app.wf.formalStatus(gap.id);
  assert.equal(a.available, false);
  assert.equal(a.reason, 'no_team_item');
});

test('imported formal banks must be team-authored and well-formed', () => {
  const known = ['point-prob'];
  const bad = validateFormalBank({ items: [{ id: 'X1', conceptIds: ['point-prob'], type: 'mcq', prompt: 'What is it?', options: [{ id: 'a', text: '1' }, { id: 'b', text: '2' }], correct: 'a', authoredBy: 'ai' }] }, known);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /authoredBy/.test(e)));
  const good = validateFormalBank({ items: [{ id: 'X1', conceptIds: ['point-prob'], type: 'open', prompt: 'Explain why P({x}) = 0.', rubric: 'Mentions length zero', authoredBy: 'team' }] }, known);
  assert.equal(good.ok, true);
});

test('open-ended formal items wait for researcher approval', async () => {
  const { wf, state, gap } = await appWithPointGap();
  wf.importFormalBank({ items: [{ id: 'OPEN-1', conceptIds: ['point-prob'], type: 'open', prompt: 'Explain why a single point has probability 0.', rubric: 'Mentions length 0 / additivity', authoredBy: 'team' }] });
  wf.reviewGap(gap.id, 'confirm');
  await wf.explain(gap.id);
  const att = wf.submitFormal(gap.id, { text: 'Because a point has zero length' });
  assert.equal(att.result, 'pending_review');
  assert.equal(wf.formalStatus(gap.id).reason, 'pending_review');
  wf.reviewFormal(att.id, true);
  assert.equal(state.formalAttempts[att.id].result, 'passed');
  assert.equal(wf.confirmResolution(gap.id, true).resolved, true);
});
