// Diagnostic sessions: the record of what was asked and answered. The AI decides what to ask;
// this module records it and enforces the question budget.

import { uid } from '../core/ids.js';

export function createDiagnostic(state, { projectId, topicId, coreQuestionIds, now, sessionId }) {
  const diag = {
    id: uid('diag'),
    projectId,
    topicId,
    sessionId,
    coreQuestionIds: [...coreQuestionIds],
    asked: [], // [{ question, askedAt, reason: 'core'|'follow_up', parentQuestionId, whyAsked }]
    answers: [], // answer records, see recordAnswer
    currentQuestionId: null,
    slips: [],
    notes: [],
    status: 'in_progress',
    startedAt: now,
    completedAt: null,
    hypothesesAppliedAt: null,
  };
  state.diagnostics[diag.id] = diag;
  return diag;
}

export function pushQuestion(diag, { question, reason, parentQuestionId = null, whyAsked = null, now }) {
  diag.asked.push({ question, reason, parentQuestionId, whyAsked, askedAt: now });
  diag.currentQuestionId = question.id;
}

export function currentQuestion(diag) {
  const entry = diag.asked.find((a) => a.question.id === diag.currentQuestionId);
  return entry || null;
}

/**
 * Records an answer to the current question.
 * payload: { choiceId?, text?, dontKnow?, skipped?, confidence?, reasoning? }
 * Free-text is kept in local state for the student and the AI context; it is never sent to analytics.
 */
export function recordAnswer(diag, payload, { now }) {
  const entry = currentQuestion(diag);
  if (!entry) throw new Error('No question is waiting for an answer');
  if (diag.answers.some((a) => a.questionId === entry.question.id)) throw new Error('Question already answered');
  const skipped = !!payload.skipped;
  const dontKnow = !skipped && !!payload.dontKnow;
  const answer = {
    id: uid('ans'),
    questionId: entry.question.id,
    reason: entry.reason,
    parentQuestionId: entry.parentQuestionId,
    choiceId: skipped || dontKnow ? null : payload.choiceId ?? null,
    text: skipped || dontKnow ? null : (payload.text ?? null),
    dontKnow,
    skipped,
    confidence: skipped || dontKnow ? null : (payload.confidence || 'unspecified'),
    reasoning: skipped ? null : (payload.reasoning?.trim() || null),
    evaluation: null,
    answeredAt: now,
  };
  if (!skipped && !dontKnow && answer.choiceId == null && !answer.text) throw new Error('Empty answer');
  diag.answers.push(answer);
  diag.currentQuestionId = null;
  return answer;
}

export function followUpsFor(diag, parentQuestionId) {
  return diag.asked.filter((a) => a.reason === 'follow_up' && a.parentQuestionId === parentQuestionId).length;
}

/** Budget check, enforced regardless of what the AI proposes. */
export function mayAsk(diag, { reason, parentQuestionId, question }, config) {
  if (diag.asked.some((a) => a.question.id === question.id)) return false; // never repeat a question
  if (reason === 'core') {
    const asked = diag.asked.filter((a) => a.reason === 'core').length;
    return asked < config.diagnostic.maxCoreQuestions;
  }
  return followUpsFor(diag, parentQuestionId) < config.diagnostic.maxFollowUpsPerCore;
}

export function progress(diag) {
  const total = diag.coreQuestionIds.length;
  const coreAsked = diag.asked.filter((a) => a.reason === 'core').length;
  const current = currentQuestion(diag);
  return {
    coreTotal: total,
    coreIndex: Math.max(1, coreAsked),
    isFollowUp: current?.reason === 'follow_up',
    answered: diag.answers.length,
    // fraction for the progress bar: count only core questions fully done
    fraction: total ? (diag.answers.filter((a) => a.reason === 'core').length) / total : 0,
  };
}

export function completeDiagnostic(diag, { now }) {
  diag.status = 'completed';
  diag.completedAt = now;
  diag.currentQuestionId = null;
}

export function latestDiagnosticForTopic(state, topicId) {
  return Object.values(state.diagnostics)
    .filter((d) => d.topicId === topicId)
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0] || null;
}
