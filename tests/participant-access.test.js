// Participant codes, session types (internal testing vs formal research) and the live-access check.
// No network: the real handler runs with a fake model client and an in-memory quota store.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeParticipantCode, checkParticipantCode } from '../src/domain/participantCode.js';
import { createParticipant, updateParticipant } from '../src/analytics/events.js';
import { computeMetrics } from '../src/analytics/metrics.js';
import { switchAiMode, loadConfig } from '../src/config.js';
import { createStorage, memoryBackend } from '../src/core/storage.js';
import { createRemoteProvider } from '../src/ai/providers/remote.js';
import { createAIService, AIServiceError } from '../src/ai/service.js';
import { DEFAULT_CONFIG } from '../src/config.js';
import { makeServer, call, fetchVia, fakeModel } from './live-helpers.js';

const store = () => createStorage(memoryBackend());

test('codes typed or pasted in the wild are normalized to the same code', () => {
  for (const raw of ['T5-TEAM1', 't5-team1', '  T5-TEAM1\n', 'T5–TEAM1', 'T5—TEAM1', 'T5 - TEAM1', 'Т5-ТЕАМ1', '«t5-team1».', 'T5 -​TEAM1', 'Ｔ５-ＴＥＡＭ１']) {
    assert.equal(normalizeParticipantCode(raw), 'T5-TEAM1', JSON.stringify(raw));
  }
  // Codes the team may pick that the old pattern refused
  for (const ok of ['DARYNA', 'TEAM-01', 'INTERNAL-TEAM1', 'TEAM_01', 'T5-K7Q2']) assert.equal(checkParticipantCode(ok).ok, true, ok);
  assert.equal(checkParticipantCode('').reason, 'empty');
  assert.equal(checkParticipantCode('ab').reason, 'format');
  assert.equal(checkParticipantCode('T5-ЖУК').reason, 'non_latin');
  assert.equal(checkParticipantCode('T5/K7Q2').reason, 'format');
});

test('the server applies the same normalization to the header and the allow-list', async () => {
  const s = makeServer({ env: { PARTICIPANT_CODES: ' t5-team1 , T5–TEAM2,,' } });
  for (const code of ['T5-TEAM1', 't5-team1', 'T5-TEAM2']) {
    const r = await call(s.handler, { operation: 'checkAccess', code });
    assert.equal(r.status, 200, code);
  }
  const bad = await call(s.handler, { operation: 'checkAccess', code: 'T5-TEAM3' });
  assert.equal(bad.status, 401); assert.equal(bad.body.error.code, 'unauthorized');
});

test('checkAccess confirms a code without a model call or token use, and respects every switch', async () => {
  const model = fakeModel({});
  const s = makeServer({ model });
  const ok = await call(s.handler, { operation: 'checkAccess' });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.data, { access: 'live', model: 'gpt-5.4-mini' });
  assert.equal(ok.body.meta.simulated, false);
  assert.equal(model.calls.length, 0);
  const tokenKeys = [...s.store.data.entries()].filter(([k]) => k.includes(':tok:'));
  assert.ok(tokenKeys.every(([, v]) => Number(v) === 0), 'no tokens reserved');

  assert.equal((await call(s.handler, { operation: 'checkAccess', code: '' })).status, 401);
  assert.equal((await call(makeServer({ env: { PARTICIPANT_CODES: '' } }).handler, { operation: 'checkAccess' })).status, 401);
  const off = await call(makeServer({ env: { AI_ENABLED: 'false' } }).handler, { operation: 'checkAccess' });
  assert.equal(off.body.error.code, 'ai_disabled');
  const noKey = await call(makeServer({ env: { OPENAI_API_KEY: '' } }).handler, { operation: 'checkAccess' });
  assert.equal(noKey.body.error.code, 'not_configured');
  const noStore = await call(makeServer({ store: null }).handler, { operation: 'checkAccess' });
  assert.equal(noStore.body.error.code, 'unavailable');
  s.store.data.set('ald:kill', '1');
  const killed = await call(s.handler, { operation: 'checkAccess' });
  assert.equal(killed.status, 503); assert.equal(killed.body.error.code, 'ai_disabled');
});

test('checkAccess counts toward the per-minute request limit', async () => {
  const s = makeServer({ env: { RATE_LIMIT_PER_MINUTE: '2' }, now: () => new Date('2026-11-30T10:00:00Z') });
  assert.equal((await call(s.handler, { operation: 'checkAccess' })).status, 200);
  assert.equal((await call(s.handler, { operation: 'checkAccess' })).status, 200);
  const third = await call(s.handler, { operation: 'checkAccess' });
  assert.equal(third.status, 429); assert.equal(third.body.error.code, 'rate_limited');
});

test('the browser checks codes through the service; non-Latin codes are never put in a header', async () => {
  const s = makeServer();
  const seen = [];
  const via = fetchVia(s.handler);
  const fetchImpl = (url, init) => { seen.push(init.headers['X-Participant-Code']); return via(url, init); };
  const ai = createAIService({ provider: createRemoteProvider({ config: DEFAULT_CONFIG, getParticipantCode: () => '', fetchImpl }) });
  assert.deepEqual(await ai.checkAccess('T5-TEST1'), { model: 'gpt-5.4-mini' });
  await assert.rejects(ai.checkAccess('T5-NOPE'), (e) => e instanceof AIServiceError && e.code === 'unauthorized');
  await assert.rejects(ai.checkAccess('T5-ЖУК'), (e) => e.code === 'unauthorized');
  assert.deepEqual(seen, ['T5-TEST1', 'T5-NOPE', '']);
  // Demo mode has no server to ask
  const { createMockProvider } = await import('../src/ai/providers/mock.js');
  assert.equal(createAIService({ provider: createMockProvider({ config: DEFAULT_CONFIG }) }).checkAccess, null);
});

test('session types: internal testing is kept out of the research metrics', () => {
  const st = store();
  const team = createParticipant(st, { code: 'T5-TEAM1', kind: 'team', channel: 'other', now: '2026-11-30T10:00:00.000Z' });
  assert.equal(team.kind, 'team');
  assert.equal(createParticipant(store(), { code: 'T5-K7Q2', now: 'x' }).kind, 'study');
  assert.equal(createParticipant(store(), { code: null, kind: 'team', now: 'x' }).kind, 'demo');
  assert.equal(createParticipant(store(), { code: 'T5-K7Q2', kind: 'admin', now: 'x' }).kind, 'study');

  const ev = (participantId, participantKind, name) => ({ eventId: `${participantId}-${name}`, participantId, participantKind, name, ts: '2026-11-30T10:00:00.000Z', sessionId: `${participantId}-s`, props: {} });
  const events = [ev('T5-TEAM1', 'team', 'session_started'), ev('T5-K7Q2', 'study', 'session_started'), ev('demo-1', 'demo', 'session_started')];
  assert.equal(computeMetrics({ events, now: '2026-11-30T12:00:00.000Z' }).scope.participantCount, 1);
  assert.equal(computeMetrics({ events, now: '2026-11-30T12:00:00.000Z', includeDemo: true }).scope.participantCount, 3);
});

test('a code can be added, changed or removed after onboarding', () => {
  const st = store();
  const demo = createParticipant(st, { code: null, channel: 'classmate', now: '2026-11-29T09:00:00.000Z' });
  const added = updateParticipant(st, demo, { code: 'T5-TEAM1', kind: 'team', now: '2026-11-29T10:00:00.000Z' });
  assert.equal(added.participantId, 'T5-TEAM1');
  assert.equal(added.kind, 'team');
  assert.equal(added.channel, 'classmate');
  assert.equal(added.deviceId, demo.deviceId);
  assert.deepEqual(st.get('participant'), added);
  const study = updateParticipant(st, added, { code: 'T5-K7Q2', kind: 'study', now: 'x' });
  assert.equal(study.kind, 'study');
  const removed = updateParticipant(st, study, { code: null, now: 'x' });
  assert.equal(removed.kind, 'demo');
  assert.equal(removed.code, null);
  assert.match(removed.participantId, /^demo/);
});

test('the AI mode switch is remembered and a ?ai= link cannot override it afterwards', () => {
  const st = store();
  const loc = (href) => ({ href, replaced: null, reloaded: false, replace(u) { this.replaced = u; }, reload() { this.reloaded = true; } });
  const a = loc('https://example.test/?ai=live#/settings');
  assert.equal(loadConfig(st, '?ai=live').aiMode, 'live');
  switchAiMode(st, 'mock', a);
  assert.equal(a.replaced, 'https://example.test/#/settings');
  assert.equal(loadConfig(st, '').aiMode, 'mock');
  const b = loc('https://example.test/#/');
  switchAiMode(st, 'live', b);
  assert.equal(b.reloaded, true);
  assert.equal(loadConfig(st, '').aiMode, 'live');
  switchAiMode(st, 'gpt', b); // ignored
  assert.equal(loadConfig(st, '').aiMode, 'live');
});
