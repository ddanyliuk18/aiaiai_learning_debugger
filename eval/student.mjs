// How a scripted synthetic student answers a diagnostic question.
//
// 1. If the scenario scripts an answer for this (team-authored) question id, use it.
// 2. Otherwise (e.g. a follow-up written by the live AI) use the persona's answer policy, derived
//    from its knowledge profile:
//      knows / careless → the correct option, "Sure"
//      partial          → the correct option, "Not sure"
//      misconception    → the wrong option that best matches the persona's stated belief, "Sure"
//      missing          → "I don't know"
//    The correct option is read from the answer key the app keeps in the browser for grading
//    (diag.questionBank). That is how a student who KNOWS the idea would answer; nothing about the
//    persona is ever sent to the app.
// The optional LLM student agent (eval/llm.mjs) replaces step 2 with a model call.

const tokens = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2);

export function overlap(a, b) {
  const B = new Set(tokens(b));
  return tokens(a).filter((w) => B.has(w)).length;
}

/**
 * @param {object} persona
 * @param {{ conceptId?: string, kind: 'mcq'|'open', options: {id,text}[], answerKey?: { correctOptionId?: string, optionNotes?: {optionId, note}[] } }} question
 * @returns {{ choiceId?: string, confidence?: string, dontKnow?: boolean, text?: string, policy: string }}
 */
export function policyAnswer(persona, question) {
  const belief = persona.profile.beliefs?.[question.conceptId] || 'partial';
  if (belief === 'missing') return { dontKnow: true, policy: `belief=${belief}` };
  if (question.kind === 'open') {
    if (belief === 'misconception') {
      const mc = persona.profile.misconceptions.find((m) => m.conceptId === question.conceptId);
      return { text: mc ? mc.belief : 'I am not sure how to put it into words.', policy: `belief=${belief}` };
    }
    return { text: 'I would answer with the definition from the lecture and check it on a small example.', policy: `belief=${belief}` };
  }
  const key = question.answerKey || {};
  const correct = key.correctOptionId || null;
  if (!correct) return { dontKnow: true, policy: 'no answer key visible' };
  if (belief === 'misconception') {
    const mc = persona.profile.misconceptions.find((m) => m.conceptId === question.conceptId);
    const wrong = question.options.filter((o) => o.id !== correct);
    const scored = wrong.map((o) => ({ o, s: overlap(`${o.text} ${(key.optionNotes || []).find((n) => n.optionId === o.id)?.note || ''}`, mc?.belief || '') }))
      .sort((x, y) => y.s - x.s);
    return { choiceId: (scored[0]?.o || wrong[0]).id, confidence: 'sure', policy: `belief=${belief}` };
  }
  return { choiceId: correct, confidence: belief === 'partial' ? 'unsure' : 'sure', policy: `belief=${belief}` };
}
