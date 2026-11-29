// Student State Manager: a compact, structured summary of what we know about the student in
// one project. It is what the AI receives as context, instead of raw chat logs.
// Free text (reasoning, chat messages) is excluded unless explicitly requested.

import { WORKING_GAP_STATUSES } from './model.js';

export function buildStudentContext(state, projectId, { includeText = false } = {}) {
  const gaps = Object.values(state.gaps).filter((g) => g.projectId === projectId);
  const explanations = Object.values(state.explanations).filter((e) => gaps.some((g) => g.id === e.gapId));
  const byGap = (list, id) => list.filter((x) => x.gapId === id);
  return {
    projectId,
    topics: Object.values(state.topics)
      .filter((t) => t.projectId === projectId)
      .map((t) => ({ id: t.id, title: t.title, status: t.status })),
    gaps: gaps.map((g) => ({
      id: g.id,
      conceptId: g.conceptId,
      status: g.status,
      cause: g.cause,
      misconceptionId: g.misconceptionId,
      certainty: g.certainty,
      origin: g.origin,
      explanationsTried: byGap(explanations, g.id).map((e) => ({ strategy: e.strategy, feedback: e.feedback.map((f) => f.kind) })),
      practice: Object.values(state.practiceAttempts).filter((p) => p.gapId === g.id).map((p) => ({ taskId: p.taskId, correct: p.correct })),
      formal: Object.values(state.formalAttempts).filter((f) => f.gapId === g.id).map((f) => ({ itemId: f.itemId, result: f.result })),
    })),
    openGapConceptIds: gaps.filter((g) => WORKING_GAP_STATUSES.includes(g.status)).map((g) => g.conceptId),
    rejectedConceptIds: gaps.filter((g) => g.status === 'rejected').map((g) => g.conceptId),
    resolvedConceptIds: gaps.filter((g) => g.status === 'resolved').map((g) => g.conceptId),
    recentDiagnosticAnswers: Object.values(state.diagnostics)
      .filter((d) => d.projectId === projectId)
      .flatMap((d) => d.answers.map((a) => ({
        questionId: a.questionId, choiceId: a.choiceId, dontKnow: a.dontKnow, skipped: a.skipped,
        confidence: a.confidence, outcome: a.evaluation?.outcome || null,
        ...(includeText ? { text: a.text, reasoning: a.reasoning } : {}),
      }))),
  };
}
