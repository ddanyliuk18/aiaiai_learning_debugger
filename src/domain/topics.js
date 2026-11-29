// Topics and the operational definition of "topic completed" (A3 Cards #7 and #8).
//
// A topic counts as completed when the student wraps it up and ALL of these hold:
//   1. its latest diagnostic is completed;
//   2. every tutor-flagged gap from it has been reviewed (confirmed or rejected);
//   3. every confirmed gap has had at least one explanation and at least one verification
//      attempt (practice or formal; passing is NOT required).
// The rule needs team sign-off; see docs/RESEARCH_AND_METRICS.md.

import { TOPIC_STATUS, GAP_STATUS, WORKING_GAP_STATUSES } from './model.js';
import { latestDiagnosticForTopic } from './diagnostic.js';
import { gapsForTopic, isTutorFlagged } from './gaps.js';

export function topicProgress(state, topicId) {
  const topic = state.topics[topicId];
  const diag = latestDiagnosticForTopic(state, topicId);
  const gaps = gapsForTopic(state, topicId);
  const flagged = gaps.filter(isTutorFlagged);
  const unreviewed = flagged.filter((g) => g.status === GAP_STATUS.SUSPECTED);
  const working = gaps.filter((g) => WORKING_GAP_STATUSES.includes(g.status));
  const explained = (g) => Object.values(state.explanations).some((e) => e.gapId === g.id);
  const attempted = (g) =>
    Object.values(state.practiceAttempts).some((p) => p.gapId === g.id)
    || Object.values(state.formalAttempts).some((f) => f.gapId === g.id);
  const needsExplanation = working.filter((g) => !explained(g));
  const needsVerification = working.filter((g) => !attempted(g));
  const missing = [];
  if (!diag) missing.push({ kind: 'diagnostic', label: 'Run the diagnostic' });
  else if (diag.status !== 'completed') missing.push({ kind: 'diagnostic', label: 'Finish the diagnostic' });
  if (unreviewed.length) missing.push({ kind: 'review', label: `Review ${unreviewed.length} suspected gap${unreviewed.length > 1 ? 's' : ''}` });
  if (needsExplanation.length) missing.push({ kind: 'explain', label: `Open the explanation for ${needsExplanation.length} confirmed gap${needsExplanation.length > 1 ? 's' : ''}`, gapIds: needsExplanation.map((g) => g.id) });
  if (needsVerification.length) missing.push({ kind: 'verify', label: `Try a check for ${needsVerification.length} gap${needsVerification.length > 1 ? 's' : ''}`, gapIds: needsVerification.map((g) => g.id) });
  return {
    topic,
    diagnostic: diag,
    gaps,
    flagged,
    unreviewed,
    working,
    resolved: gaps.filter((g) => g.status === GAP_STATUS.RESOLVED),
    rejected: gaps.filter((g) => g.status === GAP_STATUS.REJECTED),
    canWrapUp: missing.length === 0 && topic.status !== TOPIC_STATUS.COMPLETED,
    missing,
  };
}

export function deriveTopicStatus(state, topicId) {
  const topic = state.topics[topicId];
  if (topic.completedAt) return TOPIC_STATUS.COMPLETED;
  const diag = latestDiagnosticForTopic(state, topicId);
  if (!diag) return TOPIC_STATUS.UNEXPLORED;
  if (diag.status !== 'completed') return TOPIC_STATUS.DIAGNOSING;
  return TOPIC_STATUS.INVESTIGATING;
}

export function syncTopicStatus(state, topicId) {
  state.topics[topicId].status = deriveTopicStatus(state, topicId);
  return state.topics[topicId].status;
}

export function completeTopic(state, topicId, { now }) {
  const p = topicProgress(state, topicId);
  if (!p.canWrapUp) return { ok: false, missing: p.missing };
  const topic = state.topics[topicId];
  topic.completedAt = now;
  topic.status = TOPIC_STATUS.COMPLETED;
  return { ok: true };
}

/** Reopen a completed topic for another round. Completion history is kept for research. */
export function reopenTopic(state, topicId, { now }) {
  const topic = state.topics[topicId];
  if (!topic.completedAt) return false;
  topic.completionHistory = [...(topic.completionHistory || []), topic.completedAt];
  topic.completedAt = null;
  topic.reopenedAt = now;
  syncTopicStatus(state, topicId);
  return true;
}
