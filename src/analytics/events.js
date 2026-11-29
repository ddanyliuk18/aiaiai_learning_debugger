// Centralized analytics. Every product event goes through track().
// - Stable pseudonymous ids (participant, session, project, topic, gap, explanation, answer, attempt).
// - Activity is separated by participantKind: 'study' (formal research session), 'team' (internal
//   team testing), 'synthetic' (automated evaluation students) and 'demo' (no code). Only 'study'
//   counts toward the A3 metrics; 'synthetic' is excluded everywhere, even when demo data is included.
// - Idempotency via dedupeKey prevents double counting (double clicks, re-renders, re-imports).
// - Privacy: free text (chat, reasoning, material content) is never recorded in events.

import { uid } from '../core/ids.js';

export const EVENT_CATALOG = {
  student_access_granted: 'Participant entered the app for the first time (with or without a study code).',
  session_started: 'A learning session began (new visit or > 30 min idle).',
  session_completed: 'The student ended a session (wrap-up or “end session”).',
  material_uploaded: 'A PDF or pasted text was added to a project (metadata only).',
  topic_started: 'First diagnostic started for a topic.',
  topic_completed: 'Topic wrapped up under the completion rule (see domain/topics.js).',
  diagnostic_started: 'A diagnostic run started.',
  diagnostic_answer_submitted: 'One diagnostic answer (core or follow-up) was submitted.',
  diagnostic_completed: 'All diagnostic questions were answered or skipped.',
  gap_detected: 'The tutor flagged a new suspected gap (diagnostic or chat).',
  gap_confirmed: 'The student said “this is my gap”.',
  gap_rejected: 'The student said “not my gap”.',
  explanation_viewed: 'An explanation was shown for a gap.',
  explanation_feedback_given: 'Student pressed one of the explanation feedback buttons.',
  alternative_explanation_requested: 'Student asked for a different explanation / example / prerequisite.',
  answer_reliability_rated: 'Student rated a chat answer or explanation as reliable / not reliable (Card #4).',
  practice_attempted: 'Formative practice answer submitted (never counts for Card #6).',
  practice_completed: 'A practice task was answered correctly.',
  formal_recheck_attempted: 'A team-authored formal recheck item was answered.',
  formal_recheck_completed: 'Formal recheck has a final result (passed / failed / approved by researcher).',
  student_resolution_confirmed: 'After a passed formal recheck the student confirmed the gap is closed.',
  gap_formally_resolved: 'Gap resolved through formal recheck + student confirmation (Card #6 numerator).',
  feedback_submitted: 'Post-session research form submitted.',
  chat_message_sent: 'Student sent a chat message (length only, no text).',
};

export const EVENT_NAMES = Object.keys(EVENT_CATALOG);

const ID_FIELDS = ['projectId', 'topicId', 'gapId', 'explanationId', 'answerId', 'attemptId', 'questionId', 'diagnosticId'];
const FORBIDDEN_PROP = /^(text|message|reasoning|content|body|answerText|materialText|detail)$/i;

export function sanitizeProps(props) {
  const out = {};
  for (const [k, v] of Object.entries(props || {})) {
    if (FORBIDDEN_PROP.test(k)) continue;
    if (v == null) { out[k] = null; continue; }
    if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = v.slice(0, 120);
    else if (Array.isArray(v)) out[k] = v.filter((x) => typeof x === 'string' || typeof x === 'number').slice(0, 20).join('|');
  }
  return out;
}

export function createAnalytics({ storage, getContext, now = () => new Date().toISOString(), sinks = [] }) {
  let events = storage.get('events') || [];
  let keys = new Set(storage.get('eventKeys') || []);

  function persist() {
    storage.set('events', events);
    storage.set('eventKeys', [...keys]);
  }

  function track(name, data = {}, { dedupeKey = null } = {}) {
    if (!EVENT_CATALOG[name]) { console.warn('[analytics] unknown event', name); return null; }
    const ctx = getContext();
    const key = dedupeKey ? `${ctx.participantId}:${dedupeKey}` : null;
    if (key && keys.has(key)) return null;
    const ids = {};
    const rest = {};
    for (const [k, v] of Object.entries(data)) (ID_FIELDS.includes(k) ? ids : rest)[k] = v;
    const ev = {
      eventId: uid('evt'),
      name,
      ts: now(),
      schemaVersion: 1,
      participantId: ctx.participantId,
      participantKind: ctx.participantKind,
      sessionId: ctx.sessionId,
      appVersion: ctx.appVersion,
      aiMode: ctx.aiMode,
      ...Object.fromEntries(ID_FIELDS.map((f) => [f, ids[f] ?? null])),
      props: sanitizeProps(rest),
      dedupeKey: key,
    };
    events.push(ev);
    if (key) keys.add(key);
    persist();
    for (const s of sinks) { try { s(ev); } catch (err) { console.warn('[analytics] sink failed', err); } }
    return ev;
  }

  return {
    track,
    all: () => events.slice(),
    /** Merge events from participant exports (research view). Deduplicated by eventId. */
    importEvents(list) {
      const known = new Set(events.map((e) => e.eventId));
      let added = 0;
      for (const e of list) {
        if (!e || typeof e.eventId !== 'string' || !EVENT_CATALOG[e.name] || known.has(e.eventId)) continue;
        events.push({ ...e, props: sanitizeProps(e.props), imported: true });
        known.add(e.eventId);
        added++;
      }
      persist();
      return added;
    },
    clear() { events = []; keys = new Set(); persist(); },
  };
}

// ---------- participant & session ----------

export function loadParticipant(storage) {
  return storage.get('participant');
}

export const SESSION_KINDS = ['study', 'team', 'synthetic'];

/**
 * `kind` applies only with a code: 'study' = formal research session, 'team' = internal testing,
 * 'synthetic' = automated evaluation student (only offered when the synthetic flag is on).
 */
export function createParticipant(storage, { code = null, kind = 'study', channel = null, now }) {
  const p = {
    participantId: code ? code : uid('demo'),
    kind: code ? (SESSION_KINDS.includes(kind) ? kind : 'study') : 'demo',
    code,
    channel,
    createdAt: now,
    deviceId: uid('dev'),
  };
  storage.set('participant', p);
  return p;
}

/**
 * Adds, changes or removes the code / session type later (Settings). Activity recorded before keeps
 * the participant id and kind it was recorded with.
 */
export function updateParticipant(storage, prev, { code = null, kind = 'study', now }) {
  const p = {
    ...(prev || { channel: null, createdAt: now, deviceId: uid('dev') }),
    participantId: code ? code : (prev?.kind === 'demo' ? prev.participantId : uid('demo')),
    kind: code ? (SESSION_KINDS.includes(kind) ? kind : 'study') : 'demo',
    code,
    updatedAt: now,
  };
  storage.set('participant', p);
  return p;
}

/**
 * Returns the current session, starting a new one after `idleMinutes` of inactivity.
 * `onStart(session)` is called when a new session begins.
 */
export function touchSession(storage, { now, idleMinutes, onStart }) {
  const s = storage.get('session');
  const t = Date.parse(now);
  if (s && !s.endedAt && t - Date.parse(s.lastActiveAt) < idleMinutes * 60000) {
    s.lastActiveAt = now;
    storage.set('session', s);
    return s;
  }
  const index = (storage.get('sessionCount') || 0) + 1;
  const fresh = { id: uid('ses'), startedAt: now, lastActiveAt: now, endedAt: null, index };
  storage.set('session', fresh);
  storage.set('sessionCount', index);
  onStart?.(fresh);
  return fresh;
}

export function endSession(storage, { now }) {
  const s = storage.get('session');
  if (!s || s.endedAt) return null;
  s.endedAt = now;
  storage.set('session', s);
  return s;
}
