// Root Cause Debugger: turns the answers of one diagnostic into knowledge-gap HYPOTHESES.
// The model proposes; code enforces the protocol: only answered questions count as evidence,
// every hypothesis needs at least one answer that actually shows a problem, concepts and
// evidence ids must exist, and certainty is capped by the amount of evidence.

import { J } from '../jsonSchema.js';
import { CAUSES } from '../../../src/domain/model.js';
import { PROTOCOL, conceptsBlock, sanitizeData, clip } from './protocol.js';
import { summarizeStudent } from './studentState.js';
import { conceptSources } from './sourceValidator.js';

export const VERSION = 'root-cause-debugger-1';
export const MAX_OUTPUT_TOKENS = 4000;
const CAUSE_KEYS = Object.keys(CAUSES);

export const SCHEMA = J.obj({
  hypotheses: J.arr(J.obj({
    type: J.enum(['gap', 'slip']),
    rootConceptId: J.str('Concept id of the suspected underlying cause.'),
    symptomConceptId: J.str('Concept id of the question where the problem showed up.'),
    cause: J.enum(CAUSE_KEYS),
    statement: J.str('2–3 sentences for the student, addressed as "you": what we suspect and why, phrased as a hypothesis ("It looks like…", "You may be…").'),
    certainty: J.enum(['low', 'medium', 'high']),
    evidence: J.arr(J.obj({
      answerId: J.str(),
      observation: J.str('A short phrase completing "You …", describing what in this answer supports the hypothesis.'),
    })),
  })),
  noGapReason: J.nul(J.str('If you found no gap, one sentence why. Otherwise null.')),
});

const INSTRUCTIONS = `${PROTOCOL}

TASK: Root Cause Debugger.
You receive the answered questions of one short diagnostic. Propose knowledge-gap hypotheses, at most 3.
- For each problem, find the UNDERLYING cause, which may be a different (prerequisite) concept than the question's concept. rootConceptId = the cause, symptomConceptId = where it showed up.
- cause must be one of: ${CAUSE_KEYS.map((k) => `${k} (${CAUSES[k].hint || CAUSES[k].label})`).join('; ')}.
- type "slip" for a careless mistake when other answers show the student understands the idea. Slips are not gaps.
- Cite evidence by answerId, using ONLY answers listed below. Each hypothesis needs at least one answer that shows a problem (wrong, "I don't know", unclear open answer, or a correct answer marked as a guess).
- certainty: "high" only when two or more answers point the same way; "low" when a single answer or an "I don't know" is all you have. Use cause "insufficient_evidence" when the answers show a problem but not its cause.
- Correct, confident answers are not evidence of a gap. If nothing points to a gap, return an empty list and explain in noGapReason. Do not invent gaps.
- If the student rejected a hypothesis about a concept before, propose it again only if these answers give new, clearly stronger evidence, and say so in the statement.`;

const answeredOnly = (answers) => answers.filter((a) => !a.skipped);

export function build({ answers, knowledge, studentContext }) {
  const bank = new Map((knowledge.questionBank || []).map((q) => [q.id, q]));
  const name = (id) => knowledge.concepts.find((c) => c.id === id)?.name || id;
  const answered = answeredOnly(answers);
  const skipped = answers.length - answered.length;
  const lines = answered.map((a) => {
    const q = bank.get(a.questionId);
    const opt = q?.options?.find((o) => o.id === a.choiceId);
    const response = a.dontKnow ? '"I don\'t know"' : q?.kind === 'open' ? `"${sanitizeData(a.text || '', 1200)}"` : `option ${a.choiceId}${opt ? ` (${clip(opt.text, 120)})` : ''}`;
    return [
      `answerId=${a.answerId} | ${a.reason === 'follow_up' ? `follow-up to ${a.parentQuestionId}` : 'core question'} ${a.questionId} | concept=${q?.conceptId || 'unknown'}`,
      `  Q: ${clip(q?.prompt || '(question text unavailable)', 400)}`,
      q?.kind === 'mcq' ? `  correct option: ${q.answerKey.correctOptionId}; option meanings: ${q.answerKey.optionNotes.map((n) => `${n.optionId}=${clip(n.note, 120)}`).join('; ')}` : q ? `  rubric: ${clip(q.answerKey.rubric || '', 300)}` : '',
      `  A: ${response}; outcome=${a.evaluation?.outcome || 'unknown'}; confidence=${a.confidence || 'not given'}${a.reasoning ? `; reasoning: "${sanitizeData(a.reasoning, 600)}"` : ''}`,
    ].filter(Boolean).join('\n');
  });
  const input = [
    `Concepts (id | name | summary | prerequisites):\n${conceptsBlock(knowledge.concepts)}`,
    `<student_answers>\n${lines.join('\n') || '(no answered questions)'}\n</student_answers>`,
    skipped ? `${skipped} question(s) were skipped. Skipped questions are NOT evidence and are not listed.` : '',
    `What we know about the student:\n${summarizeStudent(studentContext, name)}`,
  ].filter(Boolean).join('\n\n');
  return { instructions: INSTRUCTIONS, input };
}

const showsProblem = (a) => a && !a.skipped && (a.dontKnow || ['incorrect', 'open_unclear'].includes(a.evaluation?.outcome) || (a.evaluation?.outcome === 'correct' && a.confidence === 'guess'));
const RANK = { low: 0, medium: 1, high: 2 };
const LEVEL = ['low', 'medium', 'high'];

export function post(raw, { answers, knowledge }) {
  const byId = new Map(answeredOnly(answers).map((a) => [a.answerId, a]));
  const concepts = new Map(knowledge.concepts.map((c) => [c.id, c]));
  const out = [];
  const seenRoot = new Map();
  for (const h of raw.hypotheses.slice(0, 8)) {
    if (!concepts.has(h.rootConceptId)) continue;
    const evidence = [];
    for (const e of h.evidence) {
      const a = byId.get(e.answerId);
      if (!a || evidence.some((x) => x.answerId === a.answerId)) continue;
      evidence.push({ answerId: a.answerId, questionId: a.questionId, observation: clip(e.observation || a.evaluation?.observation || 'answered', 300) });
    }
    const problems = evidence.filter((e) => showsProblem(byId.get(e.answerId)));
    if (!problems.length) continue; // "no evidence, no gap": nothing in these answers shows a problem
    let certainty = h.certainty;
    if (problems.length < 2 && certainty === 'high') certainty = 'medium';
    if (problems.length === 1 && problems.every((e) => byId.get(e.answerId).dontKnow)) certainty = 'low';
    if (h.cause === 'insufficient_evidence') certainty = 'low';
    const symptom = concepts.has(h.symptomConceptId) ? h.symptomConceptId : h.rootConceptId;
    if (h.type === 'slip' || h.cause === 'careless_mistake') {
      out.push({ type: 'slip', conceptId: h.rootConceptId, symptomConceptId: symptom, cause: 'careless_mistake', note: clip(h.statement, 600), evidence, sources: conceptSources(knowledge, h.rootConceptId) });
      continue;
    }
    if (!concepts.get(h.rootConceptId).diagnosable) continue;
    const prev = seenRoot.get(h.rootConceptId);
    if (prev) { // one hypothesis per root concept in a response: merge evidence
      for (const e of evidence) if (!prev.evidence.some((x) => x.answerId === e.answerId)) prev.evidence.push(e);
      if (RANK[certainty] > RANK[prev.certainty]) prev.certainty = LEVEL[Math.min(RANK[certainty], prev.evidence.length >= 2 ? 2 : 1)];
      continue;
    }
    const hyp = {
      type: 'gap', conceptId: h.rootConceptId, symptomConceptId: symptom, misconceptionId: null,
      cause: h.cause, statement: clip(h.statement, 600), certainty, evidence, sources: conceptSources(knowledge, h.rootConceptId),
    };
    seenRoot.set(h.rootConceptId, hyp);
    out.push(hyp);
  }
  // Correct answers become notes deterministically (never left to the model).
  const gapConcepts = new Set(out.map((h) => h.conceptId));
  const bank = new Map((knowledge.questionBank || []).map((q) => [q.id, q]));
  for (const a of answeredOnly(answers).filter((x) => x.reason === 'core' && x.evaluation?.outcome === 'correct')) {
    const conceptId = bank.get(a.questionId)?.conceptId;
    if (!conceptId || !concepts.has(conceptId)) continue;
    const ev = [{ answerId: a.answerId, questionId: a.questionId, observation: clip(a.evaluation.observation || 'answered correctly', 300) }];
    if (a.confidence === 'guess') {
      if (!gapConcepts.has(conceptId)) out.push({ type: 'note', conceptId, noteKind: 'guess_ok', note: 'Correct, though you said you were guessing.', evidence: ev, sources: [] });
    } else {
      out.push({ type: 'note', conceptId, noteKind: 'solid', note: `Answered correctly${a.confidence === 'unsure' ? ', though you weren’t sure' : ''}.`, evidence: ev, sources: [] });
    }
  }
  return { hypotheses: out };
}
