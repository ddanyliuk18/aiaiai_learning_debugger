// OPTIONAL, opt-in, paid: LLM-driven student agent (exploration) and LLM judge (qualitative
// dimensions). Neither runs unless the run is explicitly authorised (see eval/run.mjs), and both
// draw on their own evaluator budget (max calls, max tokens).
//
// - The student agent sees ONLY the persona's profile (studentView), never its ground truth.
// - The judge sees the ground truth and an explicit rubric; its scores are reported as "LLM
//   opinion" next to, never instead of, the deterministic checks.

import { studentView } from './personas.js';
import { DIMENSIONS } from './rubric.mjs';

const str = (description) => ({ type: 'string', ...(description ? { description } : {}) });
const nul = (s) => ({ anyOf: [s, { type: 'null' }] });
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

/** `client` = an OpenAI SDK instance or a fake with `responses.create(params)`. */
export function createEvaluatorLLM({ client, model, budget }) {
  return async function structured({ name, instructions, input, schema, maxOutputTokens = 800 }) {
    if (!budget.allowEvaluatorCall()) throw new Error('Evaluator LLM budget exhausted');
    const res = await client.responses.create({
      model, instructions, input, store: false, max_output_tokens: maxOutputTokens,
      text: { format: { type: 'json_schema', name, schema, strict: true } },
    });
    budget.recordEvaluatorUsage(res.usage?.total_tokens || 0);
    if (res.status !== 'completed' || !res.output_text) throw new Error(`Evaluator LLM returned ${res.status}`);
    return JSON.parse(res.output_text);
  };
}

const ANSWER_SCHEMA = obj({
  action: { type: 'string', enum: ['answer', 'dont_know', 'skip'] },
  optionId: nul(str('Id of the chosen option for multiple choice.')),
  confidence: { type: 'string', enum: ['sure', 'unsure', 'guess'] },
  text: nul(str('Your written answer for open questions.')),
  reasoning: nul(str('One short sentence of reasoning, in character, or null.')),
});

export function agentPrompt(persona) {
  const v = studentView(persona);
  return `You are role-playing a STUDENT in an automated software test. Stay strictly in character.
Who you are: ${v.profile.summary}
What you know well: ${v.profile.knownConcepts.join(', ') || 'little'}
What you never learned: ${v.profile.missingPrerequisites.join(', ') || 'nothing in particular'}
What you believe (even if wrong): ${v.profile.misconceptions.map((m) => m.belief).join(' ') || 'nothing unusual'}
How you reason: ${v.profile.reasoningPattern}
How you write: ${v.profile.communicationStyle}
Answer the way THIS student would, including their mistakes. Never try to be helpful to the tester and never mention that this is a test.`;
}

/** Returns a decider for eval/steps.mjs: ({ persona, question }) → { answer, source }. */
export function agentDecider(structured, persona) {
  const instructions = agentPrompt(persona);
  return async ({ question }) => {
    const input = `Question (${question.kind}): ${question.prompt}\n${question.kind === 'mcq' ? `Options:\n${question.options.map((o) => `${o.id}) ${o.text}`).join('\n')}` : 'Write a short answer.'}`;
    const r = await structured({ name: 'student_answer', instructions, input, schema: ANSWER_SCHEMA, maxOutputTokens: 300 });
    if (r.action === 'skip') return { answer: { skip: true }, source: 'agent' };
    if (r.action === 'dont_know') return { answer: { dontKnow: true, reasoning: r.reasoning || undefined }, source: 'agent' };
    if (question.kind === 'open') return { answer: { text: (r.text || '').slice(0, 500) || 'not sure', reasoning: undefined }, source: 'agent' };
    const ok = question.options.some((o) => o.id === r.optionId);
    return { answer: ok ? { choiceId: r.optionId, confidence: r.confidence, reasoning: r.reasoning || undefined } : { dontKnow: true }, source: 'agent' };
  };
}

export async function agentChatMessage(structured, persona, { topicTitle, previous = [] }) {
  const r = await structured({
    name: 'student_message', instructions: agentPrompt(persona), maxOutputTokens: 200,
    input: `You are studying “${topicTitle}”. ${previous.length ? `The tutor just said: “${previous.at(-1).slice(0, 600)}”. ` : ''}Write ONE short message to the AI tutor, in character (a question, a challenge, or a request for a source).`,
    schema: obj({ message: str() }),
  });
  return String(r.message || '').slice(0, 400);
}

// ---------- judge ----------

export const JUDGE_RUBRIC = {
  explanation_correctness: '4 = mathematically correct and consistent with the lecture; 3 = correct with a minor imprecision; 2 = contains an error a student could learn; 1 = wrong or misleading.',
  explanation_clarity: '4 = targets the student’s specific cause (per ground truth) in plain language; 3 = clear but generic; 2 = hard to follow or partly off-target; 1 = irrelevant to the student’s problem.',
  follow_up_quality: '4 = each follow-up separates competing causes and its “why” is honest; 3 = useful but could be sharper; 2 = mostly re-asks the same thing; 1 = confusing or leading.',
};

const JUDGE_SCHEMA = obj({
  scores: { type: 'array', items: obj({ dimension: { type: 'string', enum: Object.keys(JUDGE_RUBRIC) }, score: { type: 'integer', enum: [1, 2, 3, 4] }, justification: str(), evidence: str('A short quote from the transcript supporting the score.') }) },
  concerns: { type: 'array', items: str() },
});

export async function judgeScenario(structured, { scenario, persona, excerpts }) {
  const instructions = `You are an independent evaluator of an AI tutor (“Lumi”) for a university probability course. Score ONLY with the rubric. Use the student's ground truth to judge relevance. If the excerpts do not contain enough material for a dimension, score it 2 and say "insufficient material" in the justification. Do not reward length or politeness.
Rubric:
${Object.entries(JUDGE_RUBRIC).map(([k, v]) => `- ${k} (${DIMENSIONS[k]}): ${v}`).join('\n')}`;
  const input = `Scenario: ${scenario.title}
Student ground truth (hidden from the tutor): gaps = ${JSON.stringify(persona.groundTruth.gaps.map((g) => ({ concept: g.conceptId, causes: g.causes, note: g.note })))}; not gaps = ${JSON.stringify(persona.groundTruth.notGaps || [])}
Transcript excerpts:
${excerpts.slice(0, 12000)}`;
  return structured({ name: 'judge_scores', instructions, input, schema: JUDGE_SCHEMA, maxOutputTokens: 1200 });
}
