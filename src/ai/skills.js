// AI Learning Debugger Protocol: an overview of the specialized responsibilities of the AI.
// These are NOT separate agents or models. Each skill is a prompt module + output schema +
// guardrails that the server applies when it calls a single shared model.
//
// The live implementation (prompts, strict JSON schemas, post-processing) is server-side in
// api/_lib/skills/: protocol.js (shared rules), materialAnalyzer.js, diagnosticInterviewer.js,
// rootCauseDebugger.js, explanationStrategist.js, learningChat.js, sourceValidator.js and
// studentState.js. This file documents them for the UI and the docs; edit the prompts there.
// `guardrails` are rules enforced in code regardless of what the model returns.

export const SKILLS = {
  materialAnalyzer: {
    name: 'Material Analyzer',
    responsibility: 'Extract concepts, definitions, examples, prerequisite relations and page/slide references from the student’s material.',
    operations: ['analyzeMaterial', 'extractConcepts'],
    instructions: [
      'Work only from the provided pages. Every concept must cite at least one page that actually contains it.',
      'Classify each concept as definition, property, theorem, example, method or idea.',
      'List prerequisites only when the material relies on them; mark prerequisites from outside the material as external.',
      'Never invent page numbers. If a page cannot be determined, omit the reference.',
    ],
    outputSchema: 'ExtractedConcept[]',
    fewShotSlots: ['team-examples/material-analyzer/*.json'],
    guardrails: ['Source Validator checks every cited page exists in the uploaded document.'],
  },
  diagnosticInterviewer: {
    name: 'Diagnostic Interviewer',
    responsibility: 'Ask a short adaptive sequence of questions that reveals how the student thinks, not just whether they are right.',
    operations: ['startDiagnostic', 'submitDiagnosticAnswer', 'generateFollowUpQuestion'],
    instructions: [
      'Ask at most the configured number of core questions per topic and at most one clarifying follow-up per core question.',
      'Design distractors so that each wrong option corresponds to a distinct, plausible misconception.',
      'A follow-up must separate competing explanations of the previous answer; tell the student why it is asked.',
      'Treat “I don’t know” as honest information. Never penalize it; probe a prerequisite instead.',
      'Never reveal the correct answer during the diagnostic.',
    ],
    outputSchema: 'NextStep + AnswerEvaluation',
    fewShotSlots: ['team-examples/diagnostic/*.json'],
    guardrails: ['Question budget enforced in domain/diagnostic.js (mayAsk).', 'Repeated questions are refused.'],
  },
  rootCauseDebugger: {
    name: 'Root Cause Debugger',
    responsibility: 'Turn symptoms (answers) into hypotheses about WHY the student is stuck, with evidence and an honest certainty.',
    operations: ['identifyGaps'],
    instructions: [
      'A wrong answer is a symptom, not proof. Combine at least two observations before claiming medium or high certainty.',
      'Distinguish: missing prerequisite, conceptual misconception, procedural mistake, misunderstood terminology, incorrect mental model, careless mistake, insufficient evidence.',
      'Name the ROOT concept, which may differ from the concept the question was about.',
      'Careless mistakes are reported as slips, not gaps. When evidence is thin, say “insufficient evidence”.',
      'Every hypothesis must cite the answer ids it is based on.',
    ],
    outputSchema: 'GapHypothesis[]',
    fewShotSlots: ['team-examples/root-cause/*.json'],
    guardrails: [
      'Hypotheses without answered evidence are dropped (domain/gaps.js applyHypotheses).',
      'One active gap per root concept: duplicates are merged.',
      'Student confirmation is recorded but never treated as proof of accuracy.',
    ],
  },
  explanationStrategist: {
    name: 'Explanation Strategist',
    responsibility: 'Pick and adapt an explanation strategy for the diagnosed cause, grounded in the student’s material.',
    operations: ['generateExplanation', 'generateAlternativeExplanation', 'sendChatMessage'],
    instructions: [
      'Address the diagnosed cause first (e.g. teach the missing prerequisite before the concept).',
      'Strategies: step by step, worked example, intuition/analogy, formal definition, visual, prerequisite. An alternative must use a different strategy, not a rephrase.',
      'At most 4 short blocks. Each block cites a page of the material, or is explicitly labelled as outside the material.',
      'Choose the strategy from demonstrated performance and feedback in the student state, not from assumed “learning styles”.',
      'In chat, answer only from the material; if it is not covered, say so and help the student phrase the question.',
    ],
    outputSchema: 'Explanation | ChatReply',
    fewShotSlots: ['team-examples/explanations/*.json'],
    guardrails: ['Block count and source labels validated in ai/contracts.js.'],
  },
  practiceEvaluator: {
    name: 'Practice Evaluator',
    responsibility: 'Offer and assess formative practice. It has no control over formal research verification.',
    operations: ['generatePracticeTask', 'evaluatePracticeAnswer'],
    instructions: [
      'Practice must require applying the concept to a new case; it must not repeat the diagnostic or reveal its answer.',
      'Give short feedback explaining why an answer is right or wrong.',
    ],
    outputSchema: 'PracticeTask | PracticeEvaluation',
    fewShotSlots: ['team-examples/practice/*.json'],
    guardrails: [
      'AI-generated practice is disabled by default (A2 scope cut; config.practice.allowAIGenerated).',
      'Practice results never resolve a gap and never count toward A3 Card #6.',
    ],
  },
  sourceValidator: {
    name: 'Source Validator',
    responsibility: 'Check that claims and references correspond to the provided material.',
    operations: ['(server-side post-processing for every operation that returns sources)'],
    instructions: [
      'For each block with a page reference, verify the page exists and its text supports the claim; otherwise relabel the block as external or drop it.',
    ],
    outputSchema: 'SourceRef[] (validated)',
    fewShotSlots: [],
    guardrails: ['Client renders only "Slide N" for material refs and "Not from your slides" for external ones.'],
  },
  studentStateManager: {
    name: 'Student State Manager',
    responsibility: 'Maintain structured context: gaps, misconceptions, explanation attempts, feedback, verification results.',
    operations: ['(context builder for all operations)'],
    instructions: ['Send structured state, not raw transcripts. Free text is included only when the operation needs it.'],
    outputSchema: 'StudentContext',
    fewShotSlots: [],
    guardrails: ['Implemented deterministically in domain/studentState.js.'],
  },
};
