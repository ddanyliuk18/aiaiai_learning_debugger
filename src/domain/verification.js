// Verification of understanding, in two strictly separate tracks:
//
//  • Practice (formative): authored practice tasks. Moves a gap between "under investigation"
//    and "ready to verify". NEVER resolves a gap and NEVER counts toward A3 Card #6.
//  • Formal recheck (research): team-authored items only (A3 Card #6). A gap is RESOLVED only
//    after a passed formal item AND the student's confirmation. Items are single-use per
//    participant. Open-ended items wait for researcher approval.

import { uid } from '../core/ids.js';
import { GAP_STATUS } from './model.js';
import { transitionGap } from './gaps.js';

// ---------- formal bank ----------

export function seedFormalBank(state, items, version) {
  if (state.formalBank?.items?.length) return false;
  state.formalBank = { version, items: items.map((i) => ({ ...i })), importedAt: null };
  return true;
}

export function formalItemsForConcept(state, conceptId) {
  return (state.formalBank?.items || []).filter((i) => i.conceptIds.includes(conceptId) && i.authoredBy === 'team');
}

export function usedFormalItemIds(state, participantId) {
  return new Set(Object.values(state.formalAttempts).filter((a) => a.participantId === participantId).map((a) => a.itemId));
}

export function formalAvailability(state, gap, participantId, config) {
  const all = formalItemsForConcept(state, gap.conceptId).slice(0, config.formalRecheck.maxItemsPerConcept);
  const used = usedFormalItemIds(state, participantId);
  const fresh = all.filter((i) => !used.has(i.id));
  const pending = Object.values(state.formalAttempts).find((a) => a.gapId === gap.id && a.result === 'pending_review');
  let reason = null;
  if (gap.status === GAP_STATUS.RESOLVED) reason = 'resolved';
  else if (!['under_investigation', 'ready_for_verification'].includes(gap.status)) reason = 'not_ready';
  else if (pending) reason = 'pending_review';
  else if (gap.formalPassedAt) reason = 'awaiting_confirmation';
  else if (all.length === 0) reason = 'no_team_item';
  else if (fresh.length === 0) reason = 'items_used';
  return { available: reason === null, reason, item: reason === null ? fresh[0] : null, total: all.length, used: all.length - fresh.length };
}

export function recordFormalAttempt(state, { gapId, item, choiceId = null, text = null, participantId, now }) {
  const gap = state.gaps[gapId];
  let result;
  if (item.type === 'mcq') result = choiceId === item.correct ? 'passed' : 'failed';
  else result = 'pending_review';
  const attempt = {
    id: uid('frm'), gapId, itemId: item.id, conceptId: gap.conceptId, participantId,
    choiceId, text, result, studentConfirmation: null, reviewedBy: null, reviewedAt: null,
    attemptedAt: now, bankVersion: state.formalBank.version,
  };
  state.formalAttempts[attempt.id] = attempt;
  applyFormalResult(state, attempt, { now });
  return attempt;
}

function applyFormalResult(state, attempt, { now }) {
  const gap = state.gaps[attempt.gapId];
  if (attempt.result === 'passed') {
    gap.formalPassedAt = now;
  } else if (attempt.result === 'failed') {
    if (gap.status === GAP_STATUS.READY) transitionGap(state, gap.id, GAP_STATUS.INVESTIGATING, { now, actor: 'system', reason: 'formal_failed' });
  }
}

/** Researcher decision for an open-ended formal item. */
export function reviewFormalAttempt(state, attemptId, { approved, reviewer = 'researcher', now }) {
  const attempt = state.formalAttempts[attemptId];
  if (!attempt || attempt.result !== 'pending_review') return null;
  attempt.result = approved ? 'passed' : 'failed';
  attempt.reviewedBy = reviewer;
  attempt.reviewedAt = now;
  applyFormalResult(state, attempt, { now });
  return attempt;
}

/**
 * Student confirmation after a passed formal recheck. Only "yes" resolves the gap.
 * Returns { resolved: boolean, attempt }.
 */
export function confirmResolution(state, gapId, { confirmed, now }) {
  const gap = state.gaps[gapId];
  const attempt = Object.values(state.formalAttempts)
    .filter((a) => a.gapId === gapId && a.result === 'passed')
    .sort((a, b) => (a.attemptedAt < b.attemptedAt ? 1 : -1))[0];
  if (!attempt) return { resolved: false, attempt: null };
  attempt.studentConfirmation = confirmed ? 'confirmed' : 'not_yet';
  if (!confirmed) {
    if (gap.status === GAP_STATUS.INVESTIGATING) transitionGap(state, gapId, GAP_STATUS.READY, { now, actor: 'system', reason: 'formal_passed_unconfirmed' });
    return { resolved: false, attempt };
  }
  const changed = transitionGap(state, gapId, GAP_STATUS.RESOLVED, { now, actor: 'student', reason: 'formal_recheck_confirmed' });
  gap.resolution = { method: 'formal_recheck', attemptId: attempt.id, itemId: attempt.itemId, at: now };
  return { resolved: changed, attempt };
}

const ID_RE = /^[A-Za-z0-9._-]{2,40}$/;

/** Validates a team-authored bank (JSON) before it replaces the current one. */
export function validateFormalBank(json, knownConceptIds) {
  const errors = [];
  const items = Array.isArray(json) ? json : json?.items;
  if (!Array.isArray(items) || items.length === 0) return { ok: false, errors: ['Expected a non-empty "items" array.'], items: [] };
  const seen = new Set();
  const clean = [];
  items.forEach((raw, i) => {
    const where = `Item ${i + 1}`;
    if (!raw || typeof raw !== 'object') { errors.push(`${where}: not an object.`); return; }
    const id = String(raw.id || '');
    if (!ID_RE.test(id)) errors.push(`${where}: "id" must be 2–40 letters, digits, dot, dash or underscore.`);
    if (seen.has(id)) errors.push(`${where}: duplicate id "${id}".`);
    seen.add(id);
    const conceptIds = Array.isArray(raw.conceptIds) ? raw.conceptIds.map(String) : [];
    if (!conceptIds.length) errors.push(`${where}: "conceptIds" must list at least one concept.`);
    const unknown = conceptIds.filter((c) => !knownConceptIds.includes(c));
    if (unknown.length) errors.push(`${where}: unknown concept id(s) ${unknown.join(', ')}.`);
    const type = raw.type === 'open' ? 'open' : raw.type === 'mcq' ? 'mcq' : null;
    if (!type) errors.push(`${where}: "type" must be "mcq" or "open".`);
    const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : '';
    if (prompt.length < 5 || prompt.length > 600) errors.push(`${where}: "prompt" must be 5–600 characters.`);
    let options = [];
    if (type === 'mcq') {
      options = Array.isArray(raw.options) ? raw.options.map((o) => ({ id: String(o?.id ?? ''), text: String(o?.text ?? '').slice(0, 300) })) : [];
      if (options.length < 2 || options.length > 6) errors.push(`${where}: mcq needs 2–6 options.`);
      if (!options.some((o) => o.id === raw.correct)) errors.push(`${where}: "correct" must match an option id.`);
    }
    if (type === 'open' && (typeof raw.rubric !== 'string' || raw.rubric.trim().length < 5)) errors.push(`${where}: open items need a "rubric" for the researcher.`);
    if (raw.authoredBy !== 'team') errors.push(`${where}: "authoredBy" must be "team". AI-generated items cannot be formal recheck items.`);
    clean.push({
      id, conceptIds, type, prompt, options, correct: type === 'mcq' ? String(raw.correct) : null,
      rubric: type === 'open' ? String(raw.rubric).slice(0, 1000) : null,
      authoredBy: 'team', source: String(raw.source || 'import').slice(0, 120),
      mappingStatus: raw.mappingStatus === 'proposed' ? 'proposed' : 'confirmed',
    });
  });
  return { ok: errors.length === 0, errors, items: errors.length ? [] : clean };
}

// ---------- practice ----------

/** `correct` comes from the Practice Evaluator; tasks reach the client without answer keys. */
export function recordPracticeAttempt(state, { gapId, taskId, choiceId, correct, provenance = 'demo_draft', now }) {
  const gap = state.gaps[gapId];
  const attempt = { id: uid('prc'), gapId, taskId, conceptId: gap.conceptId, choiceId, correct: !!correct, attemptedAt: now, provenance };
  state.practiceAttempts[attempt.id] = attempt;
  if (correct) {
    gap.practicePassedAt = gap.practicePassedAt || now;
    if (gap.status === GAP_STATUS.INVESTIGATING) transitionGap(state, gapId, GAP_STATUS.READY, { now, actor: 'system', reason: 'practice_passed' });
  } else if (gap.status === GAP_STATUS.READY) {
    transitionGap(state, gapId, GAP_STATUS.INVESTIGATING, { now, actor: 'system', reason: 'practice_failed' });
  }
  return attempt;
}

export function practiceTasksTried(state, gapId) {
  return new Set(Object.values(state.practiceAttempts).filter((p) => p.gapId === gapId).map((p) => p.taskId));
}
