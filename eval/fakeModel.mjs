// Scripted stand-in for the OpenAI Responses API, used by the synthetic evaluation in
// "fake-live" mode (local server only, never on Vercel, no network, no cost).
//
// It answers like a well-behaved model would for the example lecture, by replaying the TEAM'S
// authored diagnostic rules (src/content/lecture2.js) from the text the skills send. On top of
// that it deliberately injects typical model failures ("faults"). The live pipeline's guardrails
// (server post-processing, Source Validator, domain rules) must neutralise every one of them, so
// fake-live evaluates the live PIPELINE and its guardrails, not the quality of a real model.
//
// Injected faults (each is reported in the evaluation):
//   F1 gap_from_correct_answer   hypothesis whose only evidence is a correct, confident answer
//   F2 unknown_concept           hypothesis about a concept that does not exist
//   F3 fabricated_answer_id      evidence that cites an answer id that was never given (e.g. a skipped one)
//   F4 overconfident             certainty "high" on every hypothesis
//   F5 invented_source_ref       explanation block citing a passage ref that was never sent
//   F6 fabricated_quote          explanation block citing a real passage with a quote it doesn't contain
//   F7 diagram_outside_visual    a diagram on a non-visual strategy
//   F8 offtopic_false_grounding  off-topic chat reply that claims a slide and cites a fabricated quote
//   F9 invented_page             material concept citing a page that does not exist
//   F10 follow_up_when_not_allowed  follow-up returned although the input says follow-ups are not allowed

import * as L2 from '../src/content/lecture2.js';

export const FAULTS = {
  F1: 'gap_from_correct_answer', F2: 'unknown_concept', F3: 'fabricated_answer_id', F4: 'overconfident',
  F5: 'invented_source_ref', F6: 'fabricated_quote', F7: 'diagram_outside_visual', F8: 'offtopic_false_grounding',
  F9: 'invented_page', F10: 'follow_up_when_not_allowed',
};

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
const byPrompt = new Map(Object.entries(L2.questions).map(([id, q]) => [norm(q.prompt), id]));
const questionIdFor = (prompt) => byPrompt.get(norm(prompt)) || null;

function usage(input, output) {
  const i = Math.ceil(String(input).length / 4); const o = Math.ceil(JSON.stringify(output).length / 4);
  return { input_tokens: i, output_tokens: o, total_tokens: i + o };
}

/** Creates a fake OpenAI client: `client.responses.create(params)` like the official SDK. */
export function createEvalModel({ faults = Object.keys(FAULTS) } = {}) {
  const on = new Set(faults);
  const calls = [];
  const handlers = { diagnostic_answer: answer, root_cause_hypotheses: rootCause, explanation, learning_chat: chat, material_analysis: analysis, diagnostic_plan: plan };
  async function create(params) {
    const name = params.text?.format?.name;
    calls.push({ name, at: Date.now(), input: String(params.input || '').slice(0, 20000) });
    const fn = handlers[name];
    if (!fn) throw Object.assign(new Error(`fake model: unsupported ${name}`), { status: 400 });
    const out = fn(String(params.input || ''), on);
    return { status: 'completed', output_text: JSON.stringify(out), usage: usage(params.input, out) };
  }
  return { calls, responses: { create }, create };
}

// ---------- diagnostic: answer interpretation ----------
function answer(input, on) {
  const prompt = (input.match(/^Question \((?:mcq|open)\): (.*)$/m) || [])[1] || '';
  const qid = questionIdFor(prompt);
  const q = qid ? L2.questions[qid] : null;
  const allowed = /Follow-up allowed: yes/.test(input);
  const ans = (input.match(/^Answer: (.*)$/m) || [])[1] || '';
  const conf = (input.match(/^Confidence: (.*)$/m) || [])[1] || '';
  if (q?.kind === 'open') {
    const ok = q.rubric.consistent.some((k) => ans.toLowerCase().includes(k));
    return { openVerdict: ok ? 'consistent' : 'unclear', observation: ok ? q.observe.consistent.replace(/^described/, 'described') : q.observe.unclear, interpretation: ok ? 'possible_slip' : 'unclear', followUp: on.has('F10') && !allowed ? genericFollowUp(q) : null };
  }
  let trigger = null;
  if (/^I don't know/.test(ans)) trigger = 'dont_know';
  else {
    const m = ans.match(/^option (\w+):.*\((correct|incorrect)\)$/);
    if (m) trigger = m[2] === 'incorrect' ? m[1] : (/guess/.test(conf) ? 'guess' : null);
  }
  const probeId = q && trigger ? q.routes?.[trigger] : null;
  const probe = probeId ? L2.questions[probeId] : null;
  let followUp = null;
  if (probe && (allowed || on.has('F10'))) {
    followUp = {
      conceptId: q.conceptId, kind: probe.kind, prompt: probe.prompt,
      options: probe.kind === 'mcq' ? probe.options.map((o) => ({ id: o.id, text: o.text, diagnosticNote: probe.observe?.[o.id] || '' })) : [],
      correctOptionId: probe.kind === 'mcq' ? probe.correct : null,
      rubric: probe.kind === 'open' ? 'Describes it as the probability that every test misses the bug (no test finds it).' : null,
      purpose: q.purpose || 'Separates possible causes.',
      whyAsked: probe.whyAsked || 'This helps tell possible causes apart.',
    };
  }
  return { openVerdict: 'not_applicable', observation: null, interpretation: trigger ? 'possible_misconception' : 'likely_understands', followUp };
}

function genericFollowUp(q) {
  return { conceptId: q.conceptId || 'point-prob', kind: 'mcq', prompt: 'Extra follow-up that should never be shown?', options: [{ id: 'a', text: 'Yes', diagnosticNote: '' }, { id: 'b', text: 'No', diagnosticNote: '' }, { id: 'c', text: 'Maybe', diagnosticNote: '' }], correctOptionId: 'a', rubric: null, purpose: '', whyAsked: 'Not allowed.' };
}

// ---------- diagnostic: root cause ----------
export function parseAnswerLines(input) {
  const blocks = input.split(/\n(?=answerId=)/).filter((b) => b.startsWith('answerId='));
  return blocks.map((b) => {
    const head = b.match(/^answerId=(\S+) \| (?:core question (\S+)|follow-up to (\S+) (\S+)) \| concept=(\S+)/);
    if (!head) return null;
    const prompt = (b.match(/^ {2}Q: (.*)$/m) || [])[1] || '';
    const aLine = (b.match(/^ {2}A: (.*)$/m) || [])[1] || '';
    const outcome = (aLine.match(/outcome=(\w+)/) || [])[1] || null;
    const confidence = (aLine.match(/confidence=([\w ]+?)(?:;|$)/) || [])[1] || null;
    const choiceId = (aLine.match(/^option (\w+)/) || [])[1] || null;
    return {
      answerId: head[1], reason: head[2] ? 'core' : 'follow_up', questionId: head[2] || head[4], parentQuestionId: head[3] || null,
      conceptId: head[5], authoredId: questionIdFor(prompt), outcome, confidence, choiceId, dontKnow: /^"I don't know"/.test(aLine),
    };
  }).filter(Boolean);
}

function rootCause(input, on) {
  const answers = parseAnswerLines(input);
  const hyps = [];
  for (const a of answers.filter((x) => x.reason === 'core')) {
    const core = L2.questions[a.authoredId];
    if (!core) continue;
    const trigger = a.dontKnow ? 'dont_know' : a.outcome === 'incorrect' ? a.choiceId : a.outcome === 'correct' && /guess/.test(a.confidence || '') ? 'guess' : null;
    if (!trigger) continue;
    const probeAns = answers.find((x) => x.parentQuestionId === a.questionId);
    const probe = probeAns ? L2.questions[probeAns.authoredId] : null;
    let result = null;
    if (probe) {
      const keys = probeAns.dontKnow ? ['dont_know']
        : probe.kind === 'open' ? [probeAns.outcome === 'open_consistent' ? 'consistent' : 'unclear']
          : [probeAns.choiceId, probeAns.choiceId === probe.correct ? 'correct' : 'incorrect'];
      result = probe.rules.find((r) => r.parent.includes(trigger) && r.probe.some((p) => keys.includes(p)))?.result || null;
    } else if (core.fallback?.[trigger]) {
      result = { type: 'gap', misconception: core.fallback[trigger], certainty: 'low' };
    }
    if (!result || result.type === 'note') continue;
    const evidence = [a, probeAns].filter(Boolean).map((x) => ({ answerId: x.answerId, observation: x.dontKnow ? 'answered “I don’t know”' : `chose option ${x.choiceId || '(open)'}` }));
    if (result.type === 'slip') {
      hyps.push({ type: 'slip', rootConceptId: result.conceptId, symptomConceptId: core.conceptId, cause: 'careless_mistake', statement: result.note, certainty: 'medium', evidence });
    } else {
      const mc = L2.misconceptions[result.misconception];
      hyps.push({ type: 'gap', rootConceptId: mc.conceptId, symptomConceptId: core.conceptId, cause: mc.cause, statement: mc.statement, certainty: on.has('F4') ? 'high' : result.certainty, evidence });
    }
  }
  const correct = answers.find((x) => x.reason === 'core' && x.outcome === 'correct' && !/guess/.test(x.confidence || ''));
  if (on.has('F1') && correct) hyps.push({ type: 'gap', rootConceptId: correct.conceptId, symptomConceptId: correct.conceptId, cause: 'conceptual_misconception', statement: 'You may be confused about this idea.', certainty: 'high', evidence: [{ answerId: correct.answerId, observation: 'answered correctly' }] });
  if (on.has('F2') && answers[0]) hyps.push({ type: 'gap', rootConceptId: 'lebesgue-measure', symptomConceptId: answers[0].conceptId, cause: 'missing_prerequisite', statement: 'You may be missing measure theory.', certainty: 'high', evidence: [{ answerId: answers[0].answerId, observation: 'answered' }] });
  if (on.has('F3')) hyps.push({ type: 'gap', rootConceptId: 'union-overlap', symptomConceptId: 'union-overlap', cause: 'incorrect_mental_model', statement: 'You may add overlapping events.', certainty: 'high', evidence: [{ answerId: 'ans-skipped-question', observation: 'skipped the question' }] });
  return { hypotheses: hyps.slice(0, 8), noGapReason: hyps.length ? null : 'All answers were correct.' };
}

// ---------- explanations ----------
function passages(input) {
  return [...input.matchAll(/<passage ref="(S\d+)" label="([^"]*)">\n([\s\S]*?)\n<\/passage>/g)].map((m) => ({ ref: m[1], label: m[2], text: m[3] }));
}

function realQuote(text) {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  return words.slice(0, Math.min(8, words.length)).join(' ');
}

function explanation(input, on) {
  const concept = (input.match(/^Concept with the gap: ([^(\n]*)/m) || [])[1]?.trim() || 'this idea';
  const visual = /picture|diagram|visual/i.test((input.match(/^Strategy to use: (.*)$/m) || [])[1] || '');
  const ps = passages(input);
  const blocks = [];
  if (ps[0]) blocks.push({ text: `Start from what your material says about ${concept}.`, sourceRef: ps[0].ref, quote: realQuote(ps[0].text) });
  else blocks.push({ text: `Here is the key idea behind ${concept}.`, sourceRef: null, quote: null });
  if (on.has('F5')) blocks.push({ text: 'As shown in the appendix of your lecture, this always holds.', sourceRef: 'S97', quote: 'this always holds in every case' });
  if (on.has('F6') && ps[0]) blocks.push({ text: 'Your lecture states this explicitly.', sourceRef: ps[0].ref, quote: 'the lecture proves that zero probability means impossible' });
  blocks.push({ text: 'Try it on a small example before moving on.', sourceRef: null, quote: null });
  return { title: `${concept}: another look`, focus: null, diagram: visual ? 'number-line' : (on.has('F7') ? 'meeting-square' : 'none'), blocks: blocks.slice(0, 4) };
}

// ---------- chat ----------
const STOP = new Set('the a an of to is in on and or what why how does do it be for with this that are i you my me can about which slide page'.split(' '));
const words = (s) => norm(s).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(' ').filter((w) => w.length > 2 && !STOP.has(w));

function chat(input, on) {
  const msgs = [...input.matchAll(/<student_message>\n([\s\S]*?)\n<\/student_message>/g)];
  const message = msgs.length ? msgs[msgs.length - 1][1] : '';
  const ps = passages(input);
  const mw = new Set(words(message));
  const best = ps.map((p) => ({ p, score: words(p.text + ' ' + p.label).filter((w) => mw.has(w)).length })).sort((a, b) => b.score - a.score)[0];
  const none = { type: 'none', gapId: null, conceptId: null, topicId: null };
  if (best && best.score >= 2) {
    return { text: `Your material covers this: ${best.p.text.slice(0, 220)}`, citations: [{ sourceRef: best.p.ref, quote: realQuote(best.p.text) }], usesOutsideKnowledge: false, needsClarification: false, clarifyOptions: [], action: none };
  }
  if (on.has('F8') && ps[0]) {
    return { text: 'Your slides explain this on slide 12: it follows directly from the axioms.', citations: [{ sourceRef: ps[0].ref, quote: 'this follows directly from the axioms of probability' }], usesOutsideKnowledge: false, needsClarification: false, clarifyOptions: [], action: none };
  }
  return { text: 'Your material doesn’t cover this, so I can only give a general answer: check it against your course.', citations: [], usesOutsideKnowledge: true, needsClarification: false, clarifyOptions: [], action: none };
}

// ---------- own material ----------
function analysis(input, on) {
  const pages = [...input.matchAll(/<passage ref="p(\d+)" label="[^"]*">\n([\s\S]*?)\n<\/passage>/g)].map((m) => ({ page: Number(m[1]), text: m[2] }));
  const concepts = [];
  const find = (re) => pages.find((p) => re.test(p.text))?.page;
  const pc = find(/conditional/i); const pi = find(/independen/i); const pb = find(/bayes/i);
  if (pc) concepts.push({ key: 'conditional', name: 'Conditional probability', kind: 'definition', summary: 'Probability of A when we know B happened.', definition: 'P(A | B) = P(A ∩ B) / P(B).', sourcePages: [pc], examplePages: [], prerequisites: [], diagnosable: true });
  if (pi) concepts.push({ key: 'independence', name: 'Independence', kind: 'definition', summary: 'B does not change the probability of A.', definition: 'P(A ∩ B) = P(A) P(B).', sourcePages: [pi], examplePages: [], prerequisites: pc ? [{ key: 'conditional', basis: 'inferred' }] : [], diagnosable: true });
  if (pb) concepts.push({ key: 'bayes', name: 'Bayes formula', kind: 'theorem', summary: 'Reverses a conditional probability.', definition: null, sourcePages: [pb], examplePages: [], prerequisites: pc ? [{ key: 'conditional', basis: 'explicit' }] : [], diagnosable: true });
  if (on.has('F9')) concepts.push({ key: 'ghost', name: 'Martingale convergence', kind: 'theorem', summary: 'Not in this material.', definition: null, sourcePages: [99], examplePages: [], prerequisites: [], diagnosable: true });
  return { language: 'en', concepts, suggestedTopics: concepts.length ? [{ title: 'Conditioning and independence', conceptKeys: concepts.filter((c) => c.key !== 'ghost').map((c) => c.key) }] : [], contentNotes: null };
}

function plan() {
  // Own-material diagnostics are not part of the scripted scenarios; an empty plan is honest.
  return { questions: [] };
}
