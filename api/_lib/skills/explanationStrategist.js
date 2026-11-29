// Explanation Strategist: explains the suspected underlying cause (not the original question),
// starting from what the student demonstrably knows. The STRATEGY is chosen in code so that
// "explain differently" always means a substantially different approach (a new strategy), never
// a rephrasing. Every block's citation goes through the Source Validator.

import { J } from '../jsonSchema.js';
import { invalidResponse } from '../errors.js';
import { CAUSES } from '../../../src/domain/model.js';
import { PROTOCOL, passagesBlock, clip } from './protocol.js';
import { summarizeStudent } from './studentState.js';
import { resolveCitation, externalRef } from './sourceValidator.js';

export const VERSION = 'explanation-strategist-1';
export const MAX_OUTPUT_TOKENS = 3200;
export const MAX_BLOCKS = 4;

const ORDER = ['steps', 'example', 'visual', 'analogy', 'formal'];
const PREFERRED = {
  missing_prerequisite: 'steps', incorrect_mental_model: 'visual', conceptual_misconception: 'steps', procedural_mistake: 'example',
  misunderstood_terminology: 'formal', insufficient_evidence: 'steps', careless_mistake: 'example',
};

const GUIDE = {
  steps: 'STEP BY STEP: build the idea in 3–4 small steps, starting from what the student\'s answers show they already know. Each block is one step.',
  example: 'WORKED EXAMPLE: one fully worked example, close to the material (use its numbers if it has an example), then state the general rule it shows.',
  visual: 'PICTURE IT: describe a concrete picture the student can draw (axes, regions, shading, a number line, a Venn diagram) and read the answer off it. Text only.',
  analogy: 'INTUITION AND ANALOGY: an everyday analogy that captures the key idea, then say exactly where the analogy stops working.',
  formal: 'FORMAL DEFINITION: the precise definition or statement as the material gives it, then unpack each part in plain words.',
  prerequisite: 'PREREQUISITE FIRST: explain the prerequisite concept named below (the building block the gap depends on), then one block linking it back to the original concept.',
};

export const SCHEMA = J.obj({
  title: J.str('Short title, e.g. "Complement rule: picture it".'),
  focus: J.nul(J.str('One sentence naming the exact misunderstanding this explanation targets, addressed to the student. Null if none.')),
  blocks: J.arr(J.obj({
    text: J.str('One short paragraph (max ~90 words).'),
    sourceRef: J.nul(J.str('Passage ref (e.g. "S2") this block is based on, or null if it uses knowledge outside the supplied passages.')),
    quote: J.nul(J.str('When sourceRef is set: a short exact phrase (4–15 words) copied from that passage that supports the block. Otherwise null.')),
  })),
  diagram: J.enum(['meeting-square', 'number-line', 'none'], 'A built-in diagram, only if it matches the content exactly: meeting-square = unit square of two random arrival times with a band |x − y| ≤ c; number-line = interval vs single point on [0, 1). Otherwise "none".'),
});

const INSTRUCTIONS = `${PROTOCOL}

TASK: Explanation Strategist.
Explain the suspected UNDERLYING cause of the student's gap, not the answer to the diagnostic question. Use exactly the requested strategy; it was chosen to differ from the explanations the student has already seen.
- Start from the student's demonstrated level (see the evidence). Target the suspected cause: for a wrong mental model, replace the picture; for a missing prerequisite, supply it; for terminology, pin down the word or symbol; for a procedural mistake, show the step that goes wrong.
- 2 to ${MAX_BLOCKS} blocks, each short. Base blocks on the supplied passages where possible and cite them with sourceRef + an exact quote from that passage. If a block uses knowledge that is not in the passages, set sourceRef and quote to null; it will be labelled as outside the material.
- Never invent page/slide numbers or quotes. Do not mention passage refs (like "S2") in the text itself.`;

function prerequisiteFor(knowledge, conceptId) {
  const c = knowledge.concepts.find((x) => x.id === conceptId);
  const id = (c?.prerequisites || []).find((p) => knowledge.concepts.some((x) => x.id === p));
  return id ? knowledge.concepts.find((x) => x.id === id) : null;
}

export function availableStrategies(knowledge, conceptId) {
  return [...ORDER, ...(prerequisiteFor(knowledge, conceptId) ? ['prerequisite'] : [])];
}

/** Deterministic strategy choice; null means every strategy has been used ("exhausted"). */
export function chooseStrategy({ gap, previousStrategies: prev, request = null, strategy = null, knowledge }) {
  const avail = availableStrategies(knowledge, gap.conceptId);
  const unused = (s) => avail.includes(s) && !prev.includes(s);
  if (strategy && avail.includes(strategy)) return strategy;
  if (request === 'example' && unused('example')) return 'example';
  if (request === 'visual' && unused('visual')) return 'visual';
  if (request === 'prerequisite' && avail.includes('prerequisite')) return 'prerequisite';
  if (!request) { const pref = PREFERRED[gap.cause] || 'steps'; if (unused(pref)) return pref; }
  return ORDER.find(unused) || (unused('prerequisite') ? 'prerequisite' : null);
}

export function exhaustedExplanation({ gap, previousStrategies, knowledge }) {
  const pre = prerequisiteFor(knowledge, gap.conceptId);
  return {
    conceptId: gap.conceptId,
    strategy: previousStrategies[previousStrategies.length - 1] || 'steps',
    title: 'We’re out of new angles',
    focus: null,
    blocks: [{ text: 'You’ve seen every kind of explanation we have for this gap. That is useful information, not a failure. Try asking about the exact step that’s unclear in the chat, or bring it to a seminar or your TA.', source: externalRef('Suggestion') }],
    diagram: null,
    prerequisite: pre ? { conceptId: pre.id, name: pre.name } : null,
    furtherReading: [],
    availableStrategies: availableStrategies(knowledge, gap.conceptId),
    exhausted: true,
  };
}

export function build({ gap, strategy, previousStrategies, knowledge, studentContext }) {
  const concept = knowledge.concepts.find((c) => c.id === gap.conceptId);
  const pre = prerequisiteFor(knowledge, gap.conceptId);
  const name = (id) => knowledge.concepts.find((c) => c.id === id)?.name || id;
  const g = knowledge.gap || { statement: '', symptomConceptIds: [], evidence: [] };
  const input = [
    `Concept with the gap: ${concept?.name || gap.conceptId}${concept?.summary ? ` (${concept.summary})` : ''}`,
    `Suspected cause: ${gap.cause || 'insufficient_evidence'} (${CAUSES[gap.cause]?.hint || 'unclear'})`,
    g.statement ? `Hypothesis the student confirmed: ${clip(g.statement, 600)}` : '',
    g.symptomConceptIds.filter((s) => s !== gap.conceptId).length ? `It showed up in: ${g.symptomConceptIds.filter((s) => s !== gap.conceptId).map(name).join(', ')}` : '',
    g.evidence.length ? `<student_answers>\nEvidence from the diagnostic (what the student did):\n${g.evidence.map((e) => `- You ${clip(e, 300)}`).join('\n')}\n</student_answers>` : '',
    `Strategy to use: ${GUIDE[strategy]}`,
    strategy === 'prerequisite' && pre ? `Prerequisite to explain: ${pre.name}${pre.summary ? ` (${pre.summary})` : ''}` : '',
    previousStrategies.length ? `Strategies the student has already seen (do not repeat their approach): ${previousStrategies.join(', ')}` : '',
    `What we know about the student:\n${summarizeStudent(studentContext, name, { focusConceptIds: [gap.conceptId] })}`,
    passagesBlock(knowledge.passages),
  ].filter(Boolean).join('\n\n');
  return { instructions: INSTRUCTIONS, input };
}

export function post(raw, { gap, strategy, knowledge }) {
  const blocks = raw.blocks.filter((b) => b && typeof b.text === 'string' && b.text.trim()).slice(0, MAX_BLOCKS)
    .map((b) => ({ text: clip(b.text.trim(), 900), source: resolveCitation(knowledge, b.sourceRef, b.quote).source }));
  if (!blocks.length) throw invalidResponse('empty explanation');
  const pre = prerequisiteFor(knowledge, gap.conceptId);
  const explained = strategy === 'prerequisite' && pre ? pre.id : gap.conceptId;
  return {
    conceptId: explained,
    strategy,
    title: clip(raw.title || 'Explanation', 160),
    focus: raw.focus ? clip(raw.focus, 400) : null,
    blocks,
    diagram: strategy === 'visual' && raw.diagram !== 'none' ? raw.diagram : null,
    prerequisite: pre ? { conceptId: pre.id, name: pre.name } : null,
    furtherReading: [], // the live model never supplies links: unverifiable URLs are not shown
    availableStrategies: availableStrategies(knowledge, gap.conceptId),
    exhausted: false,
  };
}
