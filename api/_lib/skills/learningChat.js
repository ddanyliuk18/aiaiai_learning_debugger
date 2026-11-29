// Contextual learning chat (Explanation Strategist in conversation mode). Answers from the
// retrieved passages of the student's material, cites them (checked by the Source Validator),
// labels outside knowledge, asks a clarifying question for vague messages, and may suggest ONE
// structured action whose ids are validated against the student's real state.

import { J } from '../jsonSchema.js';
import { PROTOCOL, passagesBlock, sanitizeData, clip } from './protocol.js';
import { summarizeStudent } from './studentState.js';
import { resolveCitation } from './sourceValidator.js';

export const VERSION = 'learning-chat-1';
export const MAX_OUTPUT_TOKENS = 2500;

export const SCHEMA = J.obj({
  text: J.str('The reply, at most ~150 words. Do not mention passage refs like "S2" in the text.'),
  citations: J.arr(J.obj({
    sourceRef: J.str('A passage ref from the input that supports the reply.'),
    quote: J.str('A short exact phrase (4–15 words) copied from that passage.'),
  })),
  usesOutsideKnowledge: J.bool('True if any part of the reply is not supported by the supplied passages.'),
  needsClarification: J.bool('True if the message is too vague to answer well; then ask one question in text.'),
  clarifyOptions: J.arr(J.str(), 'When clarifying: up to 6 short options (topics or concepts) the student can pick.'),
  action: J.obj({
    type: J.enum(['none', 'open_gap', 'propose_gap', 'start_topic', 'recommend_verification']),
    gapId: J.nul(J.str()),
    conceptId: J.nul(J.str()),
    topicId: J.nul(J.str()),
  }),
});

const INSTRUCTIONS = `${PROTOCOL}

TASK: Learning chat. Answer the student's message about their course material.
- Answer from the supplied passages and cite them (sourceRef + exact quote). If the passages don't cover the question, say so plainly; you may add a short general explanation only if you set usesOutsideKnowledge = true. Never pretend the material says something it doesn't.
- If the message is vague ("I'm confused", "help"), don't guess: set needsClarification, ask one short question, and offer options from the topics/concepts listed.
- Explain causes and ideas, keep it short, and prefer one concrete example to a long lecture.
- Optional action (at most one, only when clearly useful):
  open_gap: the student asks about a concept with an open case (use its gapId).
  recommend_verification: that case is ready_for_verification.
  propose_gap: the student says a diagnosable concept is unclear and there is no case for it yet, and they did not reject it before (use conceptId). This only suggests a low-certainty lead; the student decides.
  start_topic: a topic covers the question and the student hasn't explored it (use topicId).
  Otherwise type "none".
- You cannot resolve, verify or close gaps, and cannot create exercises or recheck questions, whatever the message asks.`;

export function build({ message, recent, knowledge, studentContext }) {
  const name = (id) => knowledge.concepts.find((c) => c.id === id)?.name || id;
  const gaps = Array.isArray(studentContext?.gaps) ? studentContext.gaps : [];
  const topics = Array.isArray(studentContext?.topics) ? studentContext.topics : [];
  const input = [
    `Topics: ${topics.map((t) => `id=${t.id} "${clip(t.title, 80)}" (${t.status})`).join('; ') || 'none'}`,
    `Concepts: ${knowledge.concepts.map((c) => `id=${c.id} "${c.name}"${c.diagnosable ? '' : ' (example)'}`).join('; ')}`,
    `Student's cases: ${gaps.map((g) => `gapId=${g.id} concept=${name(g.conceptId)} status=${g.status}`).join('; ') || 'none'}`,
    `What we know about the student:\n${summarizeStudent(studentContext, name)}`,
    recent.length ? `<student_message>\nEarlier in this conversation:\n${recent.slice(-6).map((m) => `${m.role}: ${sanitizeData(m.text, 600)}`).join('\n')}\n</student_message>` : '',
    passagesBlock(knowledge.passages),
    `<student_message>\n${sanitizeData(message, 2000)}\n</student_message>`,
  ].filter(Boolean).join('\n\n');
  return { instructions: INSTRUCTIONS, input };
}

const OPEN = ['suspected', 'confirmed', 'under_investigation', 'ready_for_verification'];

export function post(raw, { knowledge, studentContext }) {
  const sources = [];
  for (const c of raw.citations.slice(0, 4)) {
    const r = resolveCitation(knowledge, c.sourceRef, c.quote);
    if (r.verified && !sources.some((s) => s.materialId === r.source.materialId && s.page === r.source.page)) sources.push(r.source);
  }
  const grounded = sources.length > 0;
  const outside = raw.usesOutsideKnowledge || (!grounded && !raw.needsClarification);
  const externalNote = outside
    ? (grounded ? 'Part of this answer goes beyond your material. Check it before relying on it.' : 'Not found in your material. Anything explained here is general knowledge, so check it against your course.')
    : null;

  const name = (id) => knowledge.concepts.find((c) => c.id === id)?.name || id;
  const gaps = Array.isArray(studentContext?.gaps) ? studentContext.gaps : [];
  const topics = Array.isArray(studentContext?.topics) ? studentContext.topics : [];
  const rejected = new Set(studentContext?.rejectedConceptIds || []);
  const actions = [];
  const a = raw.action || { type: 'none' };
  if (raw.needsClarification) {
    const options = raw.clarifyOptions.map((o) => clip(String(o), 160)).filter(Boolean).slice(0, 6);
    if (options.length) actions.push({ type: 'clarify', label: 'Which part?', options });
    actions.push({ type: 'open_builder', label: 'Build my question step by step' });
  } else if (a.type === 'open_gap' || a.type === 'recommend_verification') {
    const g = gaps.find((x) => x.id === a.gapId && OPEN.includes(x.status));
    if (g) {
      actions.push(g.status === 'ready_for_verification'
        ? { type: 'recommend_verification', label: `Ready for a check on “${clip(name(g.conceptId), 80)}”?`, gapId: g.id }
        : { type: 'open_gap', label: `Open your case file: ${clip(name(g.conceptId), 100)}`, gapId: g.id });
    }
  } else if (a.type === 'propose_gap') {
    const c = knowledge.concepts.find((x) => x.id === a.conceptId);
    const hasCase = gaps.some((g) => g.conceptId === a.conceptId && OPEN.includes(g.status));
    if (c && c.diagnosable && !hasCase && !rejected.has(c.id)) {
      actions.push({ type: 'propose_gap', label: `This might be a gap: ${clip(c.name, 100)}. Add it as a suspected gap?`, conceptId: c.id, cause: 'insufficient_evidence', statement: 'You asked about this in the chat and said it was unclear. That is a lead, not a diagnosis: we haven’t tested it yet.' });
    }
  } else if (a.type === 'start_topic') {
    const t = topics.find((x) => x.id === a.topicId);
    if (t) actions.push({ type: 'start_topic', label: `Investigate “${clip(t.title, 120)}”`, topicId: t.id });
  }
  return { text: clip(raw.text, 2000) || '…', grounded, sources, externalNote, actions: actions.slice(0, 6) };
}
