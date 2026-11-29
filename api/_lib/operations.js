// Live implementations of the AI operations. Each returns either a finished `result` (no model
// call needed, e.g. grading multiple choice against the key) or one model `call` plus a `finish`
// step that post-processes and validates the model output. At most one model call per request.
//
// Not available live, on purpose:
//   generatePracticeTask / evaluatePracticeAnswer: practice comes from the authored bank in the
//     browser; AI-generated practice is switched off (A2 scope cut).
//   generateFollowUpQuestion / extractConcepts: folded into submitDiagnosticAnswer / analyzeMaterial.
// Formal recheck items never pass through the AI at all.

import { ApiError } from './errors.js';
import * as analyzer from './skills/materialAnalyzer.js';
import * as interviewer from './skills/diagnosticInterviewer.js';
import * as debuggerSkill from './skills/rootCauseDebugger.js';
import * as strategist from './skills/explanationStrategist.js';
import * as chat from './skills/learningChat.js';

export const LIMITS = {
  analysisChars: 64000, // ≈ 16k input tokens per material analysis
  contextChars: 16000, // passages per request for everything else
  maxTurns: interviewer.MAX_CORE * 2, // 5 core questions + at most one follow-up each
};

const bad = (msg) => new ApiError(400, 'invalid_request', msg);
const passageChars = (k) => (k?.passages || []).reduce((n, p) => n + p.text.length, 0);

function needKnowledge(payload) {
  const k = payload.knowledge;
  if (!k) throw bad('Live requests need the knowledge context.');
  if (passageChars(k) > LIMITS.contextChars) throw new ApiError(413, 'invalid_request', 'Too much source text in one request.');
  return k;
}

export const LIVE_OPERATIONS = {
  analyzeMaterial(payload) {
    const { material, pages, truncated } = payload;
    if (material.kind === 'example') throw bad('The example lecture is prepared by the team and is not analyzed live.');
    const usable = (pages || []).filter((p) => typeof p.text === 'string' && p.text.trim().length > 0);
    if (!usable.length) throw new ApiError(422, 'invalid_request', 'No text was found in this material.');
    const chars = usable.reduce((n, p) => n + p.text.length, 0);
    if (chars > LIMITS.analysisChars) throw new ApiError(413, 'invalid_request', 'This material is too long to analyze in one go.');
    const args = { material, pages: usable, truncated: !!truncated };
    return {
      version: analyzer.VERSION,
      call: { name: 'material_analysis', schema: analyzer.SCHEMA, maxOutputTokens: analyzer.MAX_OUTPUT_TOKENS, ...analyzer.build(args) },
      finish: (raw) => analyzer.post(raw, args),
    };
  },

  startDiagnostic(payload) {
    const knowledge = needKnowledge(payload);
    if (knowledge.questionBank?.length) return { version: interviewer.VERSION, result: interviewer.planFromBank(knowledge) };
    if (!knowledge.concepts.some((c) => c.diagnosable)) throw new ApiError(422, 'invalid_request', 'This topic has no analyzed concepts to diagnose yet. Add and analyze material first.');
    if (!knowledge.passages.length) throw new ApiError(422, 'invalid_request', 'No source passages were supplied for this topic.');
    const args = { topicId: payload.topicId, knowledge, studentContext: payload.studentContext };
    return {
      version: interviewer.VERSION,
      call: { name: 'diagnostic_plan', schema: interviewer.PLAN_SCHEMA, maxOutputTokens: interviewer.PLAN_MAX_OUTPUT_TOKENS, ...interviewer.buildPlan(args) },
      finish: (raw) => interviewer.postPlan(raw, args),
    };
  },

  submitDiagnosticAnswer(payload) {
    const knowledge = needKnowledge(payload);
    const { question, answer, coreQuestionIds, askedQuestionIds } = payload;
    if (askedQuestionIds.length > LIMITS.maxTurns || coreQuestionIds.length > interviewer.MAX_CORE) throw bad('Diagnostic turn limit reached.');
    const q = (knowledge.questionBank || []).find((x) => x.id === question.id);
    if (!q) throw bad('Unknown question.');
    if (q.id !== answer.questionId) throw bad('Answer does not belong to this question.');
    const followUpBudget = question.reason === 'core' ? Math.max(0, Math.min(1, payload.followUpBudget)) : 0;
    const { evaluation, needsModel } = interviewer.preEvaluate(q, answer, { reason: question.reason, followUpBudget });
    const done = (ev, followUp) => ({
      evaluation: ev,
      next: interviewer.nextStep({ followUp, q, coreQuestionIds, askedQuestionIds, knowledge }),
    });
    if (!needsModel) return { version: interviewer.VERSION, result: done(evaluation, null) };
    const args = { q, answer, reason: question.reason, followUpBudget, knowledge, studentContext: payload.studentContext, evaluation };
    return {
      version: interviewer.VERSION,
      call: { name: 'diagnostic_answer', schema: interviewer.ANSWER_SCHEMA, maxOutputTokens: interviewer.ANSWER_MAX_OUTPUT_TOKENS, ...interviewer.buildAnswer(args) },
      finish: (raw) => { const r = interviewer.postAnswer(raw, args); return done(r.evaluation, r.followUp); },
    };
  },

  identifyGaps(payload) {
    const knowledge = needKnowledge(payload);
    const args = { answers: payload.answers, knowledge, studentContext: payload.studentContext };
    const answered = payload.answers.filter((a) => !a.skipped);
    const anyProblem = answered.some((a) => a.dontKnow || ['incorrect', 'open_unclear'].includes(a.evaluation?.outcome) || a.confidence === 'guess');
    // Nothing answered, or everything answered correctly and confidently: no model call, no gaps.
    if (!anyProblem) return { version: debuggerSkill.VERSION, result: debuggerSkill.post({ hypotheses: [], noGapReason: null }, args) };
    return {
      version: debuggerSkill.VERSION,
      call: { name: 'root_cause_hypotheses', schema: debuggerSkill.SCHEMA, maxOutputTokens: debuggerSkill.MAX_OUTPUT_TOKENS, ...debuggerSkill.build(args) },
      finish: (raw) => debuggerSkill.post(raw, args),
    };
  },

  generateExplanation(payload) { return explanation(payload, null); },
  generateAlternativeExplanation(payload) { return explanation(payload, payload.request === 'unclear' ? 'different' : payload.request); },

  sendChatMessage(payload) {
    const knowledge = needKnowledge(payload);
    const args = { message: payload.message, recent: payload.recent, knowledge, studentContext: payload.studentContext };
    return {
      version: chat.VERSION,
      call: { name: 'learning_chat', schema: chat.SCHEMA, maxOutputTokens: chat.MAX_OUTPUT_TOKENS, ...chat.build(args) },
      finish: (raw) => chat.post(raw, args),
    };
  },
};

function explanation(payload, request) {
  const knowledge = needKnowledge(payload);
  if (!knowledge.concepts.some((c) => c.id === payload.gap.conceptId)) throw bad('Unknown concept for this gap.');
  const strategy = strategist.chooseStrategy({ gap: payload.gap, previousStrategies: payload.previousStrategies, request, strategy: payload.strategy || null, knowledge });
  if (!strategy) return { version: strategist.VERSION, result: strategist.exhaustedExplanation({ gap: payload.gap, previousStrategies: payload.previousStrategies, knowledge }) };
  const args = { gap: payload.gap, strategy, previousStrategies: payload.previousStrategies, knowledge, studentContext: payload.studentContext };
  return {
    version: strategist.VERSION,
    call: { name: 'explanation', schema: strategist.SCHEMA, maxOutputTokens: strategist.MAX_OUTPUT_TOKENS, ...strategist.build(args) },
    finish: (raw) => strategist.post(raw, args),
  };
}
