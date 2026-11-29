// Diagnostic Interviewer: plans a short diagnostic for a topic, interprets each answer and, when
// an answer could mean several things, asks ONE clarifying follow-up. Deterministic parts
// (grading multiple choice against the key, the question budget, skip handling) stay in code;
// the model is only called when interpretation is actually needed.

import { randomBytes } from 'node:crypto';
import { J } from '../jsonSchema.js';
import { invalidResponse, ApiError } from '../errors.js';
import { PROTOCOL, passagesBlock, conceptsBlock, sanitizeData, clip } from './protocol.js';
import { summarizeStudent } from './studentState.js';

export const VERSION = 'diagnostic-interviewer-1';
export const PLAN_MAX_OUTPUT_TOKENS = 4500;
export const ANSWER_MAX_OUTPUT_TOKENS = 2500;
export const MAX_CORE = 5;

const OptionSchema = J.obj({
  id: J.str('Short option id such as "a".'),
  text: J.str(),
  diagnosticNote: J.str('What choosing this option would suggest about the student\'s thinking, phrased to complete the sentence "You …", e.g. "chose 9/16, the area where they do NOT meet".'),
});

const QuestionSchema = (extra = {}) => J.obj({
  conceptId: J.str('Id of the concept this question probes, from the concept list.'),
  kind: J.enum(['mcq', 'open']),
  prompt: J.str(),
  options: J.arr(OptionSchema, 'For mcq: 3 or 4 options, exactly one correct, wrong options reflecting typical misunderstandings. For open: empty list.'),
  correctOptionId: J.nul(J.str('For mcq: id of the correct option. For open: null.')),
  rubric: J.nul(J.str('For open: what a correct, consistent answer must contain. For mcq: null.')),
  purpose: J.str('One sentence for the student: what this question checks.'),
  ...extra,
});

export const PLAN_SCHEMA = J.obj({ questions: J.arr(QuestionSchema()) });

export const ANSWER_SCHEMA = J.obj({
  openVerdict: J.enum(['consistent', 'unclear', 'not_applicable'], 'For open answers: "consistent" if the answer matches the rubric, else "unclear". For multiple choice: "not_applicable".'),
  observation: J.nul(J.str('For open answers only: a short neutral phrase completing "You …" that describes what the student wrote. Null for multiple choice.')),
  interpretation: J.enum(['likely_understands', 'possible_guess', 'possible_slip', 'possible_misconception', 'possible_procedural_error', 'possible_missing_prerequisite', 'unclear']),
  followUp: J.nul(QuestionSchema({ whyAsked: J.str('One sentence shown to the student explaining why this follow-up is asked.') })),
});

const PLAN_INSTRUCTIONS = `${PROTOCOL}

TASK: Diagnostic Interviewer, planning mode.
Write the core questions of a SHORT diagnostic for one topic (at most ${MAX_CORE}). Its purpose is to reveal how the student thinks, not to grade them.
- Each question probes one concept from the concept list (use its id). Cover the most important diagnosable concepts of the topic first; skip concepts the student already verified.
- Prefer multiple choice with 3 or 4 options whose wrong options correspond to DIFFERENT typical misunderstandings (missing prerequisite, wrong mental model, misread terminology, procedural error). At most one open question.
- Base every question on the supplied passages: the needed facts must be in the material. Keep prompts short (one or two sentences, any numbers small).
- Questions must be answerable without a calculator in under two minutes.`;

const ANSWER_INSTRUCTIONS = `${PROTOCOL}

TASK: Diagnostic Interviewer, answer mode.
You receive one diagnostic question, its answer key and the student's answer. Interpret the answer and decide whether ONE clarifying follow-up is needed.
- Distinguish: likely understanding, guessing, a careless slip, a misconception (wrong idea), a procedural mistake (right idea, wrong execution), and missing prerequisite knowledge.
- Ask a follow-up only if follow-ups are allowed AND the answer could be explained by more than one of these causes. The follow-up must separate those causes: often by checking the prerequisite the question relies on, or by asking which event/quantity the student had in mind.
- The follow-up must be new (not a rephrasing of an earlier question), short, and answerable in under a minute. Prefer multiple choice; an open question is fine when the student's own words are the evidence.
- Do not reveal the correct answer in the follow-up.
- Never treat a skipped question as evidence.`;

const rid = () => randomBytes(3).toString('hex');

function normOptions(q) {
  const letters = 'abcdef';
  const opts = (q.options || []).slice(0, 5).filter((o) => o && o.text);
  const idMap = new Map();
  const options = opts.map((o, i) => { idMap.set(o.id, letters[i]); return { id: letters[i], text: clip(o.text, 400), note: clip(o.diagnosticNote || `chose “${clip(o.text, 60)}”`, 300) }; });
  return { options, correct: q.correctOptionId != null ? idMap.get(q.correctOptionId) ?? null : null };
}

/** Converts a model question into a LiveQuestion (with key), or null if it is unusable. */
export function toLiveQuestion(q, { id, reason, parentQuestionId = null, conceptIds }) {
  if (!q || !q.prompt || !conceptIds.has(q.conceptId)) return null;
  const base = { id, kind: q.kind, prompt: clip(q.prompt, 800), conceptId: q.conceptId, purpose: clip(q.purpose || '', 300) || null, origin: 'live_ai', reason, parentQuestionId };
  if (q.kind === 'mcq') {
    const { options, correct } = normOptions(q);
    if (options.length < 3 || !correct) return null;
    return { ...base, options: options.map(({ id: oid, text }) => ({ id: oid, text })), placeholder: null, answerKey: { correctOptionId: correct, rubric: null, optionNotes: options.map((o) => ({ optionId: o.id, note: o.note })) } };
  }
  if (!q.rubric) return null;
  return { ...base, placeholder: 'A sentence or two in your own words', answerKey: { correctOptionId: null, rubric: clip(q.rubric, 600), optionNotes: [] } };
}

export function publicQuestion(q) {
  return {
    id: q.id, kind: q.kind, prompt: q.prompt,
    ...(q.kind === 'mcq' ? { options: q.options.map((o) => ({ id: o.id, text: o.text })) } : {}),
    placeholder: q.placeholder ?? null, conceptId: q.conceptId ?? null, purpose: q.purpose ?? null, origin: q.origin || 'live_ai',
  };
}

const conceptNamer = (knowledge) => (id) => knowledge.concepts.find((c) => c.id === id)?.name || id;

// ---------- planning ----------

export function buildPlan({ topicId, knowledge, studentContext }) {
  const topic = knowledge.topic || { id: topicId, title: 'This topic', conceptIds: [] };
  const candidates = candidatesFor(knowledge);
  const input = [
    `Topic: ${clip(topic.title, 160)}`,
    `Concepts you may probe (id | name | summary | prerequisites):\n${conceptsBlock(candidates)}`,
    `What we know about the student:\n${summarizeStudent(studentContext, conceptNamer(knowledge))}`,
    `Number of core questions: up to ${MAX_CORE}.`,
    passagesBlock(knowledge.passages),
  ].join('\n\n');
  return { instructions: PLAN_INSTRUCTIONS, input };
}

function candidatesFor(knowledge) {
  const ids = knowledge.topic?.conceptIds?.length ? new Set(knowledge.topic.conceptIds) : null;
  const all = knowledge.concepts.filter((c) => c.diagnosable);
  const inTopic = ids ? all.filter((c) => ids.has(c.id)) : all;
  return inTopic.length ? inTopic : all;
}

export function postPlan(raw, { knowledge }) {
  const conceptIds = new Set(knowledge.concepts.map((c) => c.id));
  const tag = rid();
  const seen = new Set();
  const bank = [];
  for (const q of raw.questions) {
    if (bank.length >= MAX_CORE) break;
    const key = String(q.prompt || '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    const lq = toLiveQuestion(q, { id: `lq-${tag}-${bank.length + 1}`, reason: 'core', conceptIds });
    if (!lq) continue;
    seen.add(key);
    bank.push(lq);
  }
  if (!bank.length) throw invalidResponse('no usable diagnostic questions');
  return planResponse(bank);
}

/** Team-authored or previously generated core questions supplied by the browser: no model call. */
export function planFromBank(knowledge) {
  const bank = knowledge.questionBank.filter((q) => q.reason === 'core').slice(0, MAX_CORE);
  if (!bank.length) throw new ApiError(400, 'invalid_request', 'The question bank has no core questions.');
  return planResponse(bank);
}

function planResponse(bank) {
  return {
    coreQuestionIds: bank.map((q) => q.id),
    first: { type: 'question', reason: 'core', parentQuestionId: null, whyAsked: null, question: publicQuestion(bank[0]), answerKey: null },
    questionBank: bank,
  };
}

// ---------- answers ----------

const CONF = { guess: ' (said: guessing)', unsure: ' (said: not sure)' };

/** Deterministic part of answer evaluation. `needsModel` says whether interpretation is needed. */
export function preEvaluate(q, answer, { reason, followUpBudget }) {
  const qid = q.id;
  if (answer.skipped) return { evaluation: { questionId: qid, outcome: 'skipped', trigger: null, observation: 'skipped this question', assessedBy: 'none' }, needsModel: false };
  if (answer.dontKnow) {
    return { evaluation: { questionId: qid, outcome: 'dont_know', trigger: 'dont_know', observation: 'answered “I don’t know”', assessedBy: 'none' }, needsModel: reason === 'core' && followUpBudget > 0 };
  }
  if (q.kind === 'open') {
    return { evaluation: { questionId: qid, outcome: 'open_unclear', trigger: null, observation: 'wrote an answer in your own words', assessedBy: 'model' }, needsModel: true };
  }
  const opt = (q.options || []).find((o) => o.id === answer.choiceId);
  if (!opt) throw new ApiError(400, 'invalid_request', 'The chosen option does not exist.');
  const correct = answer.choiceId === q.answerKey.correctOptionId;
  const note = q.answerKey.optionNotes.find((n) => n.optionId === answer.choiceId)?.note || `chose “${clip(opt.text, 80)}”`;
  const evaluation = {
    questionId: qid,
    outcome: correct ? 'correct' : 'incorrect',
    trigger: correct ? (answer.confidence === 'guess' ? 'guess' : null) : answer.choiceId,
    observation: clip(note + (CONF[answer.confidence] || ''), 300),
    assessedBy: 'answer_key',
  };
  const ambiguous = !correct || answer.confidence === 'guess';
  return { evaluation, needsModel: reason === 'core' && followUpBudget > 0 && ambiguous };
}

export function buildAnswer({ q, answer, reason, followUpBudget, knowledge, studentContext, evaluation }) {
  const name = conceptNamer(knowledge);
  const asked = (knowledge.questionBank || []).filter((x) => (knowledge.answers || []).some((a) => a.questionId === x.id));
  const chosen = q.kind === 'mcq' ? (q.options || []).find((o) => o.id === answer.choiceId) : null;
  const studentAnswer = answer.dontKnow ? 'I don\'t know'
    : q.kind === 'mcq' ? `option ${answer.choiceId}: ${chosen?.text || ''} (${evaluation.outcome})`
      : sanitizeData(answer.text || '', 2000);
  const allowed = reason === 'core' && followUpBudget > 0;
  const input = [
    `Concept probed: ${name(q.conceptId)} (id=${q.conceptId})`,
    `Related concepts (id | name | summary | prerequisites):\n${conceptsBlock(knowledge.concepts.slice(0, 12))}`,
    `Question (${q.kind}): ${q.prompt}`,
    q.kind === 'mcq' ? `Options:\n${q.options.map((o) => `${o.id}) ${o.text} — if chosen: ${q.answerKey.optionNotes.find((n) => n.optionId === o.id)?.note || ''}`).join('\n')}\nCorrect option: ${q.answerKey.correctOptionId}` : `Rubric for a consistent answer: ${q.answerKey.rubric}`,
    `<student_answers>\nAnswer: ${studentAnswer}\nConfidence: ${answer.confidence || 'not given'}${answer.reasoning ? `\nStudent's reasoning: ${sanitizeData(answer.reasoning, 600)}` : ''}\n</student_answers>`,
    `Earlier questions in this diagnostic (do not repeat them): ${asked.map((x) => `"${clip(x.prompt, 120)}"`).join('; ') || 'none'}`,
    `What we know about the student:\n${summarizeStudent(studentContext, name, { focusConceptIds: [q.conceptId] })}`,
    `Follow-up allowed: ${allowed ? 'yes (at most one)' : 'NO, set followUp to null'}`,
    passagesBlock(knowledge.passages),
  ].join('\n\n');
  return { instructions: ANSWER_INSTRUCTIONS, input };
}

export function postAnswer(raw, { q, answer, reason, followUpBudget, knowledge, evaluation }) {
  const ev = { ...evaluation };
  if (q.kind === 'open' && !answer.dontKnow && !answer.skipped) {
    ev.outcome = raw.openVerdict === 'consistent' ? 'open_consistent' : 'open_unclear';
    ev.trigger = raw.openVerdict === 'consistent' ? 'consistent' : 'unclear';
    ev.observation = clip(raw.observation || (raw.openVerdict === 'consistent' ? 'gave an answer consistent with the key idea' : 'gave an answer that doesn’t match the key idea yet'), 300);
    ev.assessedBy = 'model';
  } else if (raw.interpretation && raw.interpretation !== 'likely_understands' && ev.outcome !== 'skipped') {
    ev.trigger = ev.trigger ?? raw.interpretation;
  }
  let followUp = null;
  if (raw.followUp && reason === 'core' && followUpBudget > 0) {
    const conceptIds = new Set(knowledge.concepts.map((c) => c.id));
    const fq = { ...raw.followUp, conceptId: conceptIds.has(raw.followUp.conceptId) ? raw.followUp.conceptId : q.conceptId };
    const prompts = new Set((knowledge.questionBank || []).map((x) => x.prompt.trim().toLowerCase()));
    if (!prompts.has(String(fq.prompt || '').trim().toLowerCase())) {
      const lq = toLiveQuestion(fq, { id: `${q.id}-f${rid()}`.slice(0, 80), reason: 'follow_up', parentQuestionId: q.id, conceptIds: new Set([...conceptIds, q.conceptId]) });
      if (lq) followUp = { lq, whyAsked: clip(raw.followUp.whyAsked || 'Your answer could mean different things. This question helps tell them apart.', 300) };
    }
  }
  return { evaluation: ev, followUp };
}

export function nextStep({ followUp, q, coreQuestionIds, askedQuestionIds, knowledge }) {
  if (followUp) {
    return { type: 'question', reason: 'follow_up', parentQuestionId: q.id, whyAsked: followUp.whyAsked, question: publicQuestion(followUp.lq), answerKey: followUp.lq.answerKey };
  }
  const nextId = coreQuestionIds.find((id) => !askedQuestionIds.includes(id));
  if (!nextId) return { type: 'complete', reason: null, parentQuestionId: null, whyAsked: null, question: null, answerKey: null };
  const next = (knowledge.questionBank || []).find((x) => x.id === nextId);
  if (!next) throw new ApiError(400, 'invalid_request', 'The next core question is missing from the question bank.');
  return { type: 'question', reason: 'core', parentQuestionId: null, whyAsked: null, question: publicQuestion(next), answerKey: null };
}
