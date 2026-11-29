// End-to-end journey through the workflow layer, then A3 metrics computed from its events.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, makeClock, runDiagnostic, T1, T2 } from './helpers.js';
import { computeMetrics, weekStart, weekKey } from '../src/analytics/metrics.js';
import { sanitizeProps } from '../src/analytics/events.js';

const card = (m, n) => m.cards.find((c) => c.card === n);

async function fullJourney(app) {
  const { wf, analytics } = app;
  analytics.track('student_access_granted', { channel: 'group chat' }, { dedupeKey: 'access' });
  analytics.track('session_started', {});
  await runDiagnostic(wf, T1, {
    'q-pt': { choiceId: 'c' }, 'q-pt-f-eps': { choiceId: 'b' },
    'q-geo': { choiceId: 'a' }, 'q-geo-f-omega': { choiceId: 'a' },
    'q-test': { choiceId: 'b' },
  });
  const gaps = Object.values(wf.state.gaps);
  assert.equal(gaps.length, 2);
  const [g1, g2] = gaps;
  wf.reviewGap(g1.id, 'confirm');
  wf.reviewGap(g2.id, 'confirm');
  const e1 = await wf.explain(g1.id);
  await wf.explanationFeedback(e1.id, 'understood');
  wf.rateReliability(e1.id, { itemKind: 'explanation', rating: 'reliable' });
  const pass = wf.submitFormal(g1.id, { choiceId: 'a' });
  assert.equal(pass.result, 'passed');
  wf.confirmResolution(g1.id, true);
  const e2 = await wf.explain(g2.id);
  await wf.explanationFeedback(e2.id, 'unclear');
  await wf.explanationFeedback(e2.id, 'example');
  const { task } = await wf.nextPractice(g2.id);
  await wf.submitPractice(g2.id, task, 'a'); // wrong
  const wrap = wf.wrapUpTopic(T1);
  assert.equal(wrap.ok, true, JSON.stringify(wrap.missing));
  wf.submitSurvey({ topicId: T1, projectId: 'proj-example-l2', flaggedGapIds: [g1.id, g2.id], relevantGapIds: [g1.id], diagnosisRating: 4, differentiation: 'yes', differentiationDetail: 'It found that I mix up length and area.', explanationHelped: 'first' });
  return { g1, g2 };
}

test('full journey produces correct A3 metric inputs', async () => {
  const clock = makeClock('2026-11-30T09:00:00.000Z');
  const app = makeApp({ clock });
  await fullJourney(app);
  const events = app.analytics.all();
  const week = { start: weekStart(clock.now()).toISOString(), end: new Date(weekStart(clock.now()).getTime() + 7 * 86400000).toISOString() };
  const m = computeMetrics({ events, week, now: clock.now() });
  assert.equal(m.scope.participantCount, 1);
  assert.equal(card(m, 1).value, 1, 'confirmed 2 of 2 flagged');
  assert.equal(card(m, 2).value, 1);
  assert.equal(card(m, 4).value, 1);
  assert.equal(card(m, 5).numerator, 0, 'only 1 of 2 explained gaps was clear on the first try → not a majority');
  assert.equal(card(m, 6).numerator, 1);
  assert.equal(card(m, 6).value, 1);
  assert.equal(card(m, 7).value, 1);
  assert.equal(card(m, 8).value, 1);
  assert.equal(card(m, 10).value, 1);
  assert.equal(card(m, 13).value, 1);
  assert.equal(card(m, 14).value, 1);
  assert.equal(card(m, 11).status, 'manual_missing');
  assert.equal(card(m, 3).numerator, 0, 'only one topic started so far');
  assert.equal(card(m, 3).windowOpen, 1, 'the 7-day window is still open');
});

test('practice never inflates the North Star (Card #6)', async () => {
  const clock = makeClock();
  const app = makeApp({ clock });
  app.analytics.track('session_started', {});
  await runDiagnostic(app.wf, T1, { 'q-pt': { choiceId: 'c' }, 'q-pt-f-eps': { choiceId: 'b' }, 'q-geo': { choiceId: 'c' }, 'q-test': { choiceId: 'b' } });
  const gap = Object.values(app.state.gaps)[0];
  app.wf.reviewGap(gap.id, 'confirm');
  await app.wf.explain(gap.id);
  for (let i = 0; i < 2; i++) {
    const { task } = await app.wf.nextPractice(gap.id);
    if (task) await app.wf.submitPractice(gap.id, task, 'b');
  }
  app.wf.wrapUpTopic(T1);
  const week = { start: weekStart(clock.now()).toISOString(), end: new Date(weekStart(clock.now()).getTime() + 7 * 86400000).toISOString() };
  const m = computeMetrics({ events: app.analytics.all(), week, now: clock.now() });
  assert.equal(card(m, 6).numerator, 0);
  assert.equal(app.state.gaps[gap.id].status, 'ready_for_verification');
});

test('demo activity is excluded from study metrics by default', async () => {
  const app = makeApp({ participantKind: 'demo', participantId: 'demo-x' });
  await fullJourney(app);
  const m = computeMetrics({ events: app.analytics.all(), now: app.clock.now() });
  assert.equal(m.scope.participantCount, 0);
  assert.equal(card(m, 1).status, 'insufficient_data');
  assert.equal(card(m, 1).value, null, 'no invented numbers without data');
  const withDemo = computeMetrics({ events: app.analytics.all(), now: app.clock.now(), includeDemo: true });
  assert.equal(withDemo.scope.participantCount, 1);
});

test('Card #1 uses all test students as denominator, not flagged gaps', () => {
  const ev = (p, name, extra = {}) => ({ eventId: Math.random().toString(36), participantId: p, participantKind: 'study', name, ts: '2026-11-30T10:00:00.000Z', sessionId: p + '-s', props: { origin: 'diagnostic' }, ...extra });
  const events = [
    ev('A', 'session_started'), ev('A', 'gap_detected', { gapId: 'a1' }), ev('A', 'gap_detected', { gapId: 'a2' }), ev('A', 'gap_detected', { gapId: 'a3' }),
    ev('A', 'gap_confirmed', { gapId: 'a1' }), ev('A', 'gap_confirmed', { gapId: 'a2' }), ev('A', 'gap_rejected', { gapId: 'a3' }),
    ev('B', 'session_started'), ev('B', 'gap_detected', { gapId: 'b1' }), ev('B', 'gap_detected', { gapId: 'b2' }), ev('B', 'gap_confirmed', { gapId: 'b1' }), ev('B', 'gap_rejected', { gapId: 'b2' }),
    ev('C', 'session_started'),
  ];
  const m = computeMetrics({ events, now: '2026-12-01T00:00:00.000Z' });
  const c1 = card(m, 1);
  assert.equal(c1.denominator, 3, 'all three test students');
  assert.equal(c1.numerator, 1, 'only A confirmed more than half');
  assert.ok(Math.abs(c1.value - 1 / 3) < 1e-9);
});

test('duplicate events (re-imports) do not inflate metrics', async () => {
  const app = makeApp();
  await fullJourney(app);
  const events = app.analytics.all();
  const added = app.analytics.importEvents(events);
  assert.equal(added, 0);
  assert.equal(app.analytics.all().length, events.length);
});

test('second-topic return within 7 days (Card #3) and window handling', async () => {
  const clock = makeClock('2026-11-30T09:00:00.000Z');
  const app = makeApp({ clock });
  app.analytics.track('session_started', {});
  await runDiagnostic(app.wf, T1, { 'q-pt': { choiceId: 'b' }, 'q-geo': { choiceId: 'c' }, 'q-test': { choiceId: 'b' } });
  let m = computeMetrics({ events: app.analytics.all(), now: clock.now() });
  assert.equal(card(m, 3).numerator, 0);
  assert.equal(card(m, 3).windowOpen, 1);
  clock.advanceDays(3);
  await app.wf.startDiagnostic(T2);
  m = computeMetrics({ events: app.analytics.all(), now: clock.now() });
  assert.equal(card(m, 3).numerator, 1);
});

test('analytics never stores free text', () => {
  const out = sanitizeProps({ text: 'secret', message: 'hi', reasoning: 'r', length: 5, ok: true, list: ['a', 'b'] });
  assert.deepEqual(out, { length: 5, ok: true, list: 'a|b' });
});

test('week keys are ISO weeks', () => {
  assert.equal(weekKey('2026-11-30T09:00:00Z'), '2026-W49');
  assert.equal(weekKey('2026-01-01T09:00:00Z'), '2026-W01');
});
