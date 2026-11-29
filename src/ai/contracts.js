// Structured request/response contracts for every AI operation.
// Both the demo (mock) provider and the future live backend must satisfy these; responses are
// validated before the app uses them. See docs/ARCHITECTURE.md → "AI contracts".

import { CAUSES } from '../domain/model.js';

// ---------- tiny schema DSL ----------
export const S = {
  string: (o = {}) => ({ t: 'string', ...o }),
  number: (o = {}) => ({ t: 'number', ...o }),
  boolean: () => ({ t: 'boolean' }),
  enum: (values) => ({ t: 'enum', values }),
  array: (item, o = {}) => ({ t: 'array', item, ...o }),
  object: (shape) => ({ t: 'object', shape }),
  optional: (s) => ({ ...s, optional: true }),
  nullable: (s) => ({ ...s, nullable: true }),
  any: () => ({ t: 'any' }),
};

export function validate(schema, value, path = '$', errors = []) {
  if (value === undefined) {
    if (!schema.optional) errors.push(`${path} is required`);
    return errors;
  }
  if (value === null) {
    if (!schema.nullable && !schema.optional) errors.push(`${path} must not be null`);
    return errors;
  }
  switch (schema.t) {
    case 'any': break;
    case 'string':
      if (typeof value !== 'string') { errors.push(`${path} must be a string`); break; }
      if (schema.min != null && value.length < schema.min) errors.push(`${path} is too short`);
      if (schema.max != null && value.length > schema.max) errors.push(`${path} is too long (max ${schema.max})`);
      break;
    case 'number':
      if (typeof value !== 'number' || Number.isNaN(value)) errors.push(`${path} must be a number`);
      break;
    case 'boolean':
      if (typeof value !== 'boolean') errors.push(`${path} must be a boolean`);
      break;
    case 'enum':
      if (!schema.values.includes(value)) errors.push(`${path} must be one of ${schema.values.join(', ')}`);
      break;
    case 'array':
      if (!Array.isArray(value)) { errors.push(`${path} must be an array`); break; }
      if (schema.min != null && value.length < schema.min) errors.push(`${path} needs at least ${schema.min} item(s)`);
      if (schema.max != null && value.length > schema.max) errors.push(`${path} allows at most ${schema.max} item(s)`);
      value.forEach((v, i) => validate(schema.item, v, `${path}[${i}]`, errors));
      break;
    case 'object':
      if (typeof value !== 'object' || Array.isArray(value)) { errors.push(`${path} must be an object`); break; }
      for (const [k, s] of Object.entries(schema.shape)) validate(s, value[k], `${path}.${k}`, errors);
      break;
    default: errors.push(`${path}: unknown schema type`);
  }
  return errors;
}

// ---------- shared shapes ----------
const id = () => S.string({ min: 1, max: 80 });
const text = (max = 1200) => S.string({ min: 1, max });

export const SourceRef = S.object({
  kind: S.enum(['material', 'external']),
  materialId: S.optional(S.nullable(S.string())),
  page: S.optional(S.nullable(S.number())),
  label: text(160),
});

export const Option = S.object({ id: id(), text: text(400) });

export const DiagnosticQuestion = S.object({
  id: id(),
  kind: S.enum(['mcq', 'open']),
  prompt: text(800),
  options: S.optional(S.array(Option, { min: 2, max: 6 })),
  placeholder: S.optional(S.nullable(S.string({ max: 200 }))),
  conceptId: S.optional(S.nullable(S.string())),
  purpose: S.optional(S.nullable(S.string({ max: 300 }))),
  origin: S.optional(S.string({ max: 40 })),
});

export const AnswerPayload = S.object({
  answerId: id(),
  questionId: id(),
  choiceId: S.optional(S.nullable(S.string())),
  text: S.optional(S.nullable(S.string({ max: 2000 }))),
  dontKnow: S.boolean(),
  skipped: S.boolean(),
  confidence: S.optional(S.nullable(S.enum(['sure', 'unsure', 'guess', 'unspecified']))),
  // Live mode only: the student's optional one-line reasoning, used to interpret the answer.
  reasoning: S.optional(S.nullable(S.string({ max: 600 }))),
});

export const AnswerEvaluation = S.object({
  questionId: id(),
  outcome: S.enum(['correct', 'incorrect', 'dont_know', 'skipped', 'open_consistent', 'open_unclear']),
  trigger: S.nullable(S.string({ max: 40 })),
  observation: S.string({ max: 300 }),
  assessedBy: S.enum(['answer_key', 'keyword_rubric', 'model', 'none']),
});

// Live mode: diagnostic questions are generated per student, so the browser keeps their answer
// keys with the diagnostic record and sends them back with each answer (the server is stateless).
// Keys are never rendered. They only grade the student's own diagnostic, never a formal check.
export const AnswerKey = S.object({
  correctOptionId: S.nullable(S.string({ max: 40 })),
  rubric: S.nullable(S.string({ max: 600 })),
  optionNotes: S.array(S.object({ optionId: S.string({ max: 40 }), note: S.string({ max: 300 }) }), { max: 6 }),
});

export const NextStep = S.object({
  type: S.enum(['question', 'complete']),
  reason: S.optional(S.nullable(S.enum(['core', 'follow_up']))),
  parentQuestionId: S.optional(S.nullable(S.string())),
  whyAsked: S.optional(S.nullable(S.string({ max: 300 }))),
  question: S.optional(S.nullable(DiagnosticQuestion)),
  answerKey: S.optional(S.nullable(AnswerKey)),
});

export const Evidence = S.object({ answerId: id(), questionId: id(), observation: S.string({ max: 300 }) });

export const GapHypothesis = S.object({
  type: S.enum(['gap', 'slip', 'note']),
  conceptId: S.optional(S.nullable(S.string())),
  symptomConceptId: S.optional(S.nullable(S.string())),
  misconceptionId: S.optional(S.nullable(S.string())),
  cause: S.optional(S.nullable(S.enum(Object.keys(CAUSES)))),
  statement: S.optional(S.nullable(S.string({ max: 600 }))),
  certainty: S.optional(S.nullable(S.enum(['low', 'medium', 'high']))),
  note: S.optional(S.nullable(S.string({ max: 600 }))),
  noteKind: S.optional(S.nullable(S.enum(['solid', 'guess_ok', 'info']))),
  evidence: S.array(Evidence),
  sources: S.array(SourceRef),
});

export const ExplanationBlock = S.object({ text: text(900), source: SourceRef });

export const Explanation = S.object({
  conceptId: id(),
  strategy: S.enum(['steps', 'example', 'analogy', 'formal', 'visual', 'prerequisite']),
  title: text(160),
  focus: S.nullable(S.string({ max: 400 })),
  blocks: S.array(ExplanationBlock, { min: 1, max: 4 }),
  diagram: S.nullable(S.enum(['meeting-square', 'number-line'])),
  prerequisite: S.nullable(S.object({ conceptId: id(), name: text(160) })),
  furtherReading: S.array(S.object({ label: text(160), url: S.string({ max: 400 }) })),
  availableStrategies: S.array(S.string()),
  exhausted: S.boolean(),
});

export const PracticeTask = S.object({
  id: id(),
  conceptId: id(),
  prompt: text(800),
  options: S.array(Option, { min: 2, max: 6 }),
  provenance: S.enum(['authored_bank', 'demo_draft', 'ai_generated']),
});

export const ChatAction = S.object({
  type: S.enum(['open_gap', 'propose_gap', 'clarify', 'start_topic', 'recommend_verification', 'open_builder']),
  label: text(160),
  gapId: S.optional(S.nullable(S.string())),
  conceptId: S.optional(S.nullable(S.string())),
  topicId: S.optional(S.nullable(S.string())),
  options: S.optional(S.array(S.string({ max: 160 }), { max: 8 })),
  cause: S.optional(S.nullable(S.enum(Object.keys(CAUSES)))),
  statement: S.optional(S.nullable(S.string({ max: 600 }))),
});

export const ExtractedConcept = S.object({
  id: id(),
  name: text(160),
  kind: S.string({ max: 40 }),
  summary: S.string({ max: 600 }),
  sources: S.array(SourceRef),
  prerequisites: S.array(S.string()),
  diagnosable: S.boolean(),
  // Live mode: prerequisites the model inferred (not stated in the material), and a definition.
  inferredPrerequisites: S.optional(S.array(S.string())),
  definition: S.optional(S.nullable(S.string({ max: 600 }))),
});

// ---------- live-mode context ----------
// The live server is stateless: the browser sends the small slice of material and diagnostic
// state that a request needs (never the whole lecture), and the server validates every
// reference the model makes against exactly this slice.
export const SourcePassage = S.object({
  ref: S.string({ min: 1, max: 12 }),
  materialId: id(),
  page: S.number(),
  label: text(160),
  text: S.string({ min: 1, max: 4000 }),
});

export const ConceptBrief = S.object({
  id: id(),
  name: text(160),
  summary: S.string({ max: 600 }),
  prerequisites: S.array(id(), { max: 8 }),
  materialId: S.nullable(S.string({ max: 80 })),
  pages: S.array(S.number(), { max: 12 }),
  diagnosable: S.boolean(),
});

export const LiveQuestion = S.object({
  id: id(),
  kind: S.enum(['mcq', 'open']),
  prompt: text(800),
  options: S.optional(S.array(Option, { min: 2, max: 6 })),
  placeholder: S.optional(S.nullable(S.string({ max: 200 }))),
  conceptId: S.nullable(S.string({ max: 80 })),
  purpose: S.optional(S.nullable(S.string({ max: 300 }))),
  origin: S.optional(S.string({ max: 40 })),
  reason: S.enum(['core', 'follow_up']),
  parentQuestionId: S.optional(S.nullable(S.string({ max: 80 }))),
  answerKey: AnswerKey,
});

export const Knowledge = S.object({
  materials: S.array(S.object({ id: id(), title: S.string({ max: 300 }), unitLabel: S.enum(['Slide', 'Page', 'Part']) }), { max: 12 }),
  concepts: S.array(ConceptBrief, { max: 60 }),
  passages: S.array(SourcePassage, { max: 24 }),
  topic: S.optional(S.nullable(S.object({ id: id(), title: text(160), conceptIds: S.array(id(), { max: 30 }) }))),
  questionBank: S.optional(S.array(LiveQuestion, { max: 12 })),
  answers: S.optional(S.array(S.object({
    questionId: id(), outcome: S.nullable(S.string({ max: 40 })), choiceId: S.nullable(S.string({ max: 40 })),
    dontKnow: S.boolean(), skipped: S.boolean(), confidence: S.nullable(S.string({ max: 20 })),
  }), { max: 12 })),
  gap: S.optional(S.nullable(S.object({
    statement: S.string({ max: 600 }),
    symptomConceptIds: S.array(id(), { max: 6 }),
    evidence: S.array(S.string({ max: 300 }), { max: 8 }),
  }))),
});
const LiveKnowledge = S.optional(Knowledge);

const StudentContext = S.optional(S.any());
const GapRef = S.object({ id: id(), conceptId: id(), cause: S.optional(S.nullable(S.string())), misconceptionId: S.optional(S.nullable(S.string())) });

// ---------- operations ----------
export const OPERATIONS = {
  analyzeMaterial: {
    skill: 'materialAnalyzer',
    request: S.object({
      material: S.object({ id: id(), kind: S.string(), title: S.string({ max: 300 }), unitLabel: S.optional(S.enum(['Slide', 'Page', 'Part'])) }),
      // Live mode: extracted text per page/part (pdf.js in the browser, or split pasted text).
      pages: S.optional(S.array(S.object({ page: S.number(), text: S.string({ max: 6000 }) }), { max: 400 })),
      truncated: S.optional(S.boolean()),
    }),
    response: S.object({
      materialId: id(), status: S.enum(['prepared', 'analyzed']), note: S.string({ max: 600 }), concepts: S.array(ExtractedConcept),
      suggestedTopics: S.optional(S.array(S.object({ title: text(160), conceptIds: S.array(id(), { max: 12 }) }), { max: 6 })),
      warnings: S.optional(S.array(S.string({ max: 300 }), { max: 5 })),
    }),
  },
  extractConcepts: {
    skill: 'materialAnalyzer',
    request: S.object({ materialId: id() }),
    response: S.object({ concepts: S.array(ExtractedConcept) }),
  },
  startDiagnostic: {
    skill: 'diagnosticInterviewer',
    request: S.object({ topicId: id(), studentContext: StudentContext, knowledge: LiveKnowledge }),
    response: S.object({ coreQuestionIds: S.array(id(), { min: 1, max: 20 }), first: NextStep, questionBank: S.optional(S.array(LiveQuestion, { max: 12 })) }),
  },
  submitDiagnosticAnswer: {
    skill: 'diagnosticInterviewer',
    request: S.object({
      topicId: id(),
      coreQuestionIds: S.array(id()),
      askedQuestionIds: S.array(id()),
      question: S.object({ id: id(), reason: S.enum(['core', 'follow_up']) }),
      answer: AnswerPayload,
      followUpBudget: S.number(),
      knowledge: LiveKnowledge,
    }),
    response: S.object({ evaluation: AnswerEvaluation, next: NextStep }),
  },
  generateFollowUpQuestion: {
    skill: 'diagnosticInterviewer',
    request: S.object({ topicId: id(), parentQuestionId: id(), trigger: S.string() }),
    response: S.object({ next: NextStep }),
  },
  identifyGaps: {
    skill: 'rootCauseDebugger',
    request: S.object({
      topicId: id(),
      answers: S.array(S.object({
        answerId: id(), questionId: id(), reason: S.enum(['core', 'follow_up']),
        parentQuestionId: S.nullable(S.string()), choiceId: S.nullable(S.string()),
        text: S.nullable(S.string({ max: 2000 })), dontKnow: S.boolean(), skipped: S.boolean(),
        confidence: S.nullable(S.string()), evaluation: S.nullable(S.any()),
        reasoning: S.optional(S.nullable(S.string({ max: 600 }))),
      }), { max: 12 }),
      studentContext: StudentContext,
      knowledge: LiveKnowledge,
    }),
    response: S.object({ hypotheses: S.array(GapHypothesis) }),
  },
  generateExplanation: {
    skill: 'explanationStrategist',
    request: S.object({ gap: GapRef, strategy: S.optional(S.nullable(S.string())), previousStrategies: S.array(S.string()), studentContext: StudentContext, knowledge: LiveKnowledge }),
    response: Explanation,
  },
  generateAlternativeExplanation: {
    skill: 'explanationStrategist',
    request: S.object({ gap: GapRef, previousStrategies: S.array(S.string()), request: S.enum(['different', 'example', 'prerequisite', 'unclear', 'visual']), studentContext: StudentContext, knowledge: LiveKnowledge }),
    response: Explanation,
  },
  generatePracticeTask: {
    skill: 'practiceEvaluator',
    request: S.object({ gap: GapRef, triedTaskIds: S.array(S.string()) }),
    response: S.object({ task: S.nullable(PracticeTask), reason: S.nullable(S.enum(['exhausted', 'disabled', 'none_authored'])) }),
  },
  evaluatePracticeAnswer: {
    skill: 'practiceEvaluator',
    request: S.object({ taskId: id(), choiceId: id() }),
    response: S.object({ taskId: id(), correct: S.boolean(), correctChoiceId: S.nullable(S.string()), feedback: text(600) }),
  },
  sendChatMessage: {
    skill: 'explanationStrategist',
    request: S.object({
      projectId: id(),
      isExampleProject: S.boolean(),
      message: S.string({ min: 1, max: 2000 }),
      recent: S.array(S.object({ role: S.enum(['student', 'companion']), text: S.string({ max: 2000 }) }), { max: 12 }),
      studentContext: StudentContext,
      knowledge: LiveKnowledge,
    }),
    response: S.object({
      text: text(2000),
      grounded: S.boolean(),
      sources: S.array(SourceRef),
      externalNote: S.nullable(S.string({ max: 300 })),
      actions: S.array(ChatAction, { max: 6 }),
    }),
  },
};

export function validateRequest(operation, payload) {
  const op = OPERATIONS[operation];
  if (!op) return [`Unknown operation ${operation}`];
  return validate(op.request, payload, 'request');
}

export function validateResponse(operation, data) {
  const op = OPERATIONS[operation];
  if (!op) return [`Unknown operation ${operation}`];
  return validate(op.response, data, 'response');
}
