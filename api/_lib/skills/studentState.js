// Student State Manager (server side): turns the structured student context the browser sends
// (src/domain/studentState.js) into a short, focused summary for a prompt. No free text from
// earlier sessions is included; only statuses, causes, strategies and results.

export const STUDENT_STATE_VERSION = 'student-state-1';

export function summarizeStudent(ctx, conceptName = (id) => id, { focusConceptIds = null, max = 1800 } = {}) {
  if (!ctx || typeof ctx !== 'object') return 'No earlier activity in this project.';
  const gaps = Array.isArray(ctx.gaps) ? ctx.gaps : [];
  const inFocus = (g) => !focusConceptIds || focusConceptIds.includes(g.conceptId);
  const lines = [];
  const open = gaps.filter((g) => ['suspected', 'confirmed', 'under_investigation', 'ready_for_verification'].includes(g.status));
  if (open.length) lines.push(`Open gaps: ${open.map((g) => `${conceptName(g.conceptId)} [${g.status}, cause ${g.cause || 'unknown'}]`).join('; ')}.`);
  const rejected = gaps.filter((g) => g.status === 'rejected');
  if (rejected.length) lines.push(`Hypotheses the student REJECTED earlier (do not re-propose them without new, stronger evidence): ${rejected.map((g) => `${conceptName(g.conceptId)} (${g.cause || 'cause unknown'})`).join('; ')}.`);
  const resolved = gaps.filter((g) => g.status === 'resolved');
  if (resolved.length) lines.push(`Verified as understood: ${resolved.map((g) => conceptName(g.conceptId)).join(', ')}.`);
  for (const g of gaps.filter(inFocus)) {
    const tried = (g.explanationsTried || []).map((e) => `${e.strategy}${e.feedback?.length ? ` (student said: ${e.feedback.join('/')})` : ''}`);
    if (tried.length) lines.push(`Explanations already tried for ${conceptName(g.conceptId)}: ${tried.join(', ')}.`);
    const practice = (g.practice || []).map((p) => (p.correct ? 'correct' : 'wrong'));
    if (practice.length) lines.push(`Practice on ${conceptName(g.conceptId)}: ${practice.join(', ')}.`);
    const formal = (g.formal || []).map((f) => f.result);
    if (formal.length) lines.push(`Team recheck on ${conceptName(g.conceptId)}: ${formal.join(', ')}.`);
  }
  const out = lines.join('\n') || 'No earlier activity in this project.';
  return out.length > max ? `${out.slice(0, max - 1)}…` : out;
}
