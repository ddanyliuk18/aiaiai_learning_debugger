// Knowledge gaps as structured entities: creation from AI hypotheses (with guardrails),
// de-duplication, and validated status transitions.

import { uid } from '../core/ids.js';
import { GAP_TRANSITIONS, GAP_STATUS, ACTIVE_GAP_STATUSES, GAP_ORIGIN } from './model.js';

export class InvalidTransitionError extends Error {
  constructor(from, to) { super(`Gap cannot move from "${from}" to "${to}"`); this.name = 'InvalidTransitionError'; this.from = from; this.to = to; }
}

export function canTransition(from, to) {
  return (GAP_TRANSITIONS[from] || []).includes(to);
}

/**
 * Moves a gap to a new status. Returns true if something changed, false for a no-op
 * (already in that status). Throws InvalidTransitionError for forbidden moves.
 */
export function transitionGap(state, gapId, to, { now, actor = 'student', reason = null } = {}) {
  const gap = state.gaps[gapId];
  if (!gap) throw new Error(`Unknown gap ${gapId}`);
  if (gap.status === to) return false;
  if (!canTransition(gap.status, to)) throw new InvalidTransitionError(gap.status, to);
  gap.history.push({ at: now, from: gap.status, to, actor, reason });
  gap.status = to;
  gap.updatedAt = now;
  if (to === GAP_STATUS.RESOLVED) gap.resolvedAt = now;
  return true;
}

export function isTutorFlagged(gap) {
  return gap.origin === GAP_ORIGIN.DIAGNOSTIC || gap.origin === GAP_ORIGIN.CHAT;
}

/** The gap that currently represents a root concept in a project (not rejected/resolved). */
export function findActiveGap(state, projectId, conceptId) {
  return Object.values(state.gaps).find(
    (g) => g.projectId === projectId && g.conceptId === conceptId && ACTIVE_GAP_STATUSES.includes(g.status),
  ) || null;
}

/**
 * Applies Root Cause Debugger hypotheses to state, enforcing product rules that hold no matter
 * what the AI returns:
 *  1. A gap needs at least one piece of evidence from an answered question.
 *     Skipped / unanswered questions never create gaps.
 *  2. One active gap per root concept per project: further evidence is merged, not duplicated.
 *  3. A previously rejected or resolved gap is never silently reopened: new evidence creates a
 *     new gap that links to it.
 *  4. "Slips" (careless mistakes) are recorded on the diagnostic, not as gaps.
 */
export function applyHypotheses(state, { projectId, topicId, diagnosticId, hypotheses, now, origin = GAP_ORIGIN.DIAGNOSTIC }) {
  const diag = diagnosticId ? state.diagnostics[diagnosticId] : null;
  const answers = diag ? Object.fromEntries(diag.answers.map((a) => [a.id, a])) : {};
  const result = { created: [], merged: [], dropped: [], slips: [], notes: [] };

  for (const h of hypotheses) {
    if (h.type === 'note') { result.notes.push(h); continue; }

    const evidence = (h.evidence || []).filter((e) => {
      if (origin === GAP_ORIGIN.CHAT) return true; // chat proposals carry conversational evidence
      const a = answers[e.answerId];
      return a && !a.skipped;
    });
    if (origin !== GAP_ORIGIN.CHAT && evidence.length === 0) {
      result.dropped.push({ hypothesis: h, reason: 'no_answered_evidence' });
      continue;
    }

    if (h.type === 'slip' || h.cause === 'careless_mistake') {
      const slip = { id: uid('slip'), conceptId: h.conceptId, note: h.note || h.statement, evidence, overridden: false };
      if (diag) diag.slips.push(slip);
      result.slips.push(slip);
      continue;
    }

    const existing = findActiveGap(state, projectId, h.conceptId);
    if (existing) {
      const known = new Set(existing.evidence.map((e) => e.answerId + '|' + e.questionId));
      for (const e of evidence) if (!known.has(e.answerId + '|' + e.questionId)) existing.evidence.push(e);
      if (topicId && !existing.topicIds.includes(topicId)) existing.topicIds.push(topicId);
      if (h.symptomConceptId && !existing.symptomConceptIds.includes(h.symptomConceptId)) existing.symptomConceptIds.push(h.symptomConceptId);
      if (h.misconceptionId && h.misconceptionId !== existing.misconceptionId
        && !existing.alternativeHypotheses.some((x) => x.misconceptionId === h.misconceptionId)) {
        existing.alternativeHypotheses.push({ misconceptionId: h.misconceptionId, cause: h.cause, statement: h.statement, certainty: h.certainty, addedAt: now });
      }
      existing.updatedAt = now;
      result.merged.push(existing);
      continue;
    }

    const previous = Object.values(state.gaps)
      .filter((g) => g.projectId === projectId && g.conceptId === h.conceptId)
      .map((g) => g.id);

    const gap = {
      id: uid('gap'),
      projectId,
      topicIds: topicId ? [topicId] : [],
      conceptId: h.conceptId,
      symptomConceptIds: h.symptomConceptId ? [h.symptomConceptId] : [],
      misconceptionId: h.misconceptionId || null,
      cause: h.cause,
      statement: h.statement,
      certainty: h.certainty || 'low',
      prerequisiteId: h.prerequisiteId || null,
      evidence,
      sources: h.sources || [],
      alternativeHypotheses: [],
      origin,
      status: GAP_STATUS.SUSPECTED,
      history: [{ at: now, from: null, to: GAP_STATUS.SUSPECTED, actor: 'tutor', reason: origin }],
      relatedGapIds: previous,
      diagnosticId: diagnosticId || null,
      createdAt: now,
      updatedAt: now,
      reviewedAt: null,
      rejectionReason: null,
      resolvedAt: null,
      formalPassedAt: null,
      practicePassedAt: null,
    };
    state.gaps[gap.id] = gap;
    result.created.push(gap);
  }
  return result;
}

/** Student overrides a "slip" verdict: creates a student-raised gap (not tutor-flagged). */
export function raiseGapFromSlip(state, { projectId, topicId, diagnosticId, slipId, statement, now }) {
  const diag = state.diagnostics[diagnosticId];
  const slip = diag?.slips.find((s) => s.id === slipId);
  if (!slip || slip.overridden) return null;
  slip.overridden = true;
  const existing = findActiveGap(state, projectId, slip.conceptId);
  if (existing) return existing;
  const gap = {
    id: uid('gap'), projectId, topicIds: topicId ? [topicId] : [], conceptId: slip.conceptId,
    symptomConceptIds: [], misconceptionId: null, cause: 'insufficient_evidence', statement,
    certainty: 'low', prerequisiteId: null, evidence: slip.evidence, sources: [], alternativeHypotheses: [],
    origin: GAP_ORIGIN.STUDENT, status: GAP_STATUS.CONFIRMED,
    history: [{ at: now, from: null, to: GAP_STATUS.CONFIRMED, actor: 'student', reason: 'raised_from_slip' }],
    relatedGapIds: [], diagnosticId, createdAt: now, updatedAt: now, reviewedAt: now, rejectionReason: null,
    resolvedAt: null, formalPassedAt: null, practicePassedAt: null,
  };
  state.gaps[gap.id] = gap;
  return gap;
}

/** Records the student's review of a suspected gap ("this is my gap" / "not my gap"). */
export function reviewGap(state, gapId, decision, { now, reason = null } = {}) {
  const gap = state.gaps[gapId];
  const to = decision === 'confirm' ? GAP_STATUS.CONFIRMED : GAP_STATUS.REJECTED;
  const changed = transitionGap(state, gapId, to, { now, actor: 'student', reason });
  if (changed) {
    gap.reviewedAt = now;
    gap.rejectionReason = to === GAP_STATUS.REJECTED ? reason : null;
  }
  return changed;
}

export function gapsForProject(state, projectId) {
  return Object.values(state.gaps).filter((g) => g.projectId === projectId);
}

export function gapsForTopic(state, topicId) {
  return Object.values(state.gaps).filter((g) => g.topicIds.includes(topicId));
}
