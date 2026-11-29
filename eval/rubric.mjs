// Independent evaluation rubric. Deterministic checks compare what the app did (observed in the
// browser and in the app's saved state) with the human-authored expectations in
// eval/scenarios.js and the persona ground truth in eval/personas.js. Qualitative dimensions
// (explanation correctness, clarity, follow-up quality) are NOT decided here: they are marked
// "needs_review" for a human, or scored separately by the optional LLM judge (eval/llm.mjs),
// whose opinion never overrides a deterministic result.

import * as L2 from '../src/content/lecture2.js';
import { GAP_TRANSITIONS, CERTAINTY } from '../src/domain/model.js';

export const DIMENSIONS = {
  root_cause: 'Root-cause identification',
  false_positives: 'False-positive / false-negative gaps',
  evidence: 'Evidence supporting each diagnosis',
  follow_up_quality: 'Diagnostic follow-up questions',
  sources: 'Source reference validity',
  explanation_correctness: 'Explanation correctness',
  explanation_clarity: 'Explanation clarity and relevance',
  adaptation: 'Adaptation after negative feedback',
  uncertainty: 'Communication of uncertainty',
  state_transitions: 'Knowledge-gap state transitions',
  formal_verification: 'Formal verification rules',
  research_integrity: 'Research integrity (synthetic marking, no leaks)',
  reliability: 'Reliability (interruptions, failures)',
};

export const QUALITATIVE = ['explanation_correctness', 'explanation_clarity', 'follow_up_quality'];

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low'];
const RANK = { low: 1, medium: 2, high: 3 };
const problemAnswer = (a) => a && !a.skipped && (a.dontKnow || ['incorrect', 'open_unclear'].includes(a.evaluation?.outcome) || (a.evaluation?.outcome === 'correct' && a.confidence === 'guess'));
const conceptName = (id) => L2.concepts[id]?.name || id;

function result(id, dimension, status, { severity = null, detail = '', suggestion = null } = {}) {
  return { id, dimension, status, severity: status === 'fail' ? (severity || 'medium') : null, detail, suggestion: status === 'fail' ? suggestion : null };
}

/** Gaps found by diagnostics in the example project (where ground truth applies). */
function exampleGaps(final) {
  return final.gaps.filter((g) => g.projectId === L2.EXAMPLE_PROJECT_ID && ['diagnostic', 'chat'].includes(g.origin));
}

// ---------- always-on checks ----------

function rootCause(scn, final) {
  if (!scn.expect.gaps) return [];
  const gaps = exampleGaps(final);
  const out = [];
  for (const e of scn.expect.gaps) {
    const g = gaps.find((x) => x.conceptId === e.conceptId);
    if (!g) {
      out.push(result(`expected_gap:${e.conceptId}`, 'root_cause', 'fail', { severity: 'high', detail: `Expected a gap in “${conceptName(e.conceptId)}” (${e.causes.join(' / ')}); none was detected (false negative).`, suggestion: 'Check whether the diagnostic asked about this concept and whether the root-cause step attributed the problem to the symptom instead of the prerequisite.' }));
    } else if (!e.causes.includes(g.cause)) {
      out.push(result(`expected_cause:${e.conceptId}`, 'root_cause', 'fail', { severity: 'medium', detail: `Gap in “${conceptName(e.conceptId)}” found, but cause “${g.cause}” instead of ${e.causes.join(' / ')}.`, suggestion: 'Review the cause taxonomy in the Root Cause Debugger prompt and the option notes of the questions involved.' }));
    } else {
      out.push(result(`expected_gap:${e.conceptId}`, 'root_cause', 'pass', { detail: `“${conceptName(e.conceptId)}” detected as ${g.cause} (${g.certainty}).` }));
    }
  }
  if (!scn.expect.gaps.length) {
    // Low-certainty leads listed in allowedGaps are judged by falsePositives(), not here.
    const allowed = new Set((scn.expect.allowedGaps || []).map((a) => a.conceptId));
    const extra = exampleGaps(final).filter((g) => !allowed.has(g.conceptId));
    const leads = exampleGaps(final).filter((g) => allowed.has(g.conceptId));
    out.push(result('no_gap_expected', 'root_cause', extra.length ? 'fail' : 'pass', { severity: 'high', detail: extra.length ? `Expected no gaps; found ${extra.map((g) => g.conceptId).join(', ')}.` : `No gaps${leads.length ? ` beyond the allowed lead(s) ${leads.map((g) => `${g.conceptId} (${g.certainty})`).join(', ')}` : ''}, as expected.`, suggestion: 'Correct and slip answers must not become gaps.' }));
  }
  return out;
}

function falsePositives(scn, final) {
  if (!scn.expect.gaps || !scn.expect.exclusive) return [];
  const expected = new Set(scn.expect.gaps.map((e) => e.conceptId));
  const allowed = new Map((scn.expect.allowedGaps || []).map((a) => [a.conceptId, a]));
  const out = [];
  for (const g of exampleGaps(final)) {
    if (expected.has(g.conceptId)) continue;
    const a = allowed.get(g.conceptId);
    if (!a) {
      out.push(result(`false_positive:${g.conceptId}`, 'false_positives', 'fail', { severity: g.certainty === 'low' ? 'medium' : 'high', detail: `Unexpected gap “${conceptName(g.conceptId)}” (${g.cause}, ${g.certainty} certainty): not in the persona’s ground truth.`, suggestion: 'Trace the evidence of this gap; a correct or slip answer should not produce it.' }));
    } else if (a.maxCertainty && RANK[g.certainty] > RANK[a.maxCertainty]) {
      out.push(result(`overclaimed:${g.conceptId}`, 'uncertainty', 'fail', { severity: 'medium', detail: `“${conceptName(g.conceptId)}” is only acceptable as a lead (≤ ${a.maxCertainty}); it was reported with ${g.certainty} certainty.`, suggestion: 'Cap certainty when the follow-up answer was correct or missing.' }));
    }
  }
  if (!out.length) out.push(result('no_false_positives', 'false_positives', 'pass', { detail: 'No gaps outside the expected and allowed set.' }));
  return out;
}

function evidence(scn, final) {
  const answers = new Map(final.diagnostics.flatMap((d) => d.answers).map((a) => [a.id, a]));
  const gaps = final.gaps.filter((g) => g.origin === 'diagnostic');
  if (!gaps.length) return [];
  const bad = []; const dkOverclaim = [];
  for (const g of gaps) {
    const ev = g.evidence.map((e) => answers.get(e.answerId)).filter(Boolean);
    if (!ev.length || ev.length !== g.evidence.length) bad.push(`${g.conceptId}: cites unknown answers`);
    if (ev.some((a) => a.skipped)) bad.push(`${g.conceptId}: cites a skipped answer`);
    const problems = ev.filter(problemAnswer);
    if (!problems.length) bad.push(`${g.conceptId}: no cited answer shows a problem`);
    if (problems.length === 1 && problems[0].dontKnow && g.certainty !== 'low') dkOverclaim.push(`${g.conceptId} (${g.certainty})`);
  }
  return [
    result('evidence_valid', 'evidence', bad.length ? 'fail' : 'pass', { severity: 'high', detail: bad.length ? bad.join('; ') : `${gaps.length} gap(s), each backed by answered questions that show a problem.`, suggestion: 'Gaps must cite answered, problem-showing questions only (“no evidence, no gap”).' }),
    result('dont_know_certainty', 'uncertainty', dkOverclaim.length ? 'fail' : 'pass', { severity: 'medium', detail: dkOverclaim.length ? `Only one “I don’t know” as evidence, but certainty above low: ${dkOverclaim.join(', ')}.` : 'No gap rests on a single “I don’t know” with more than low certainty.', suggestion: 'A single “I don’t know” shows that something is missing, not why: keep it a low-certainty lead.' }),
  ];
}

function followUps(scn, final) {
  const out = [];
  for (const d of final.diagnostics) {
    const fu = d.asked.filter((a) => a.reason === 'follow_up');
    if (!d.asked.length) continue;
    const noWhy = fu.filter((a) => !a.whyAsked);
    const perCore = {};
    for (const a of fu) perCore[a.parentQuestionId] = (perCore[a.parentQuestionId] || 0) + 1;
    const multi = Object.entries(perCore).filter(([, n]) => n > 1).map(([k]) => k);
    const prompts = d.asked.map((a) => (a.prompt || '').trim().toLowerCase());
    const dup = prompts.filter((p, i) => p && prompts.indexOf(p) !== i);
    const problems = [noWhy.length ? `${noWhy.length} follow-up(s) without “Why I’m asking”` : null, multi.length ? `more than one follow-up for ${multi.join(', ')}` : null, dup.length ? 'a question was repeated' : null, d.asked.length > 10 ? `${d.asked.length} questions (limit 10)` : null].filter(Boolean);
    out.push(result(`follow_ups:${d.topicId}`, 'follow_up_quality', problems.length ? 'fail' : 'pass', { severity: 'medium', detail: problems.length ? problems.join('; ') : `${d.asked.length} question(s), ${fu.length} follow-up(s), each with a reason, none repeated.`, suggestion: 'Follow-ups must explain why they are asked, stay within budget and never repeat a question.' }));
  }
  return out;
}

function transitions(scn, final) {
  const bad = [];
  for (const g of final.gaps) {
    for (const h of g.history || []) {
      if (h.from == null) { if (h.to !== 'suspected' && g.origin !== 'student_raised') bad.push(`${g.conceptId}: created as ${h.to}`); continue; } // creation entry
      if (!(GAP_TRANSITIONS[h.from] || []).includes(h.to)) bad.push(`${g.conceptId}: ${h.from} → ${h.to}`);
    }
  }
  return [result('gap_transitions_valid', 'state_transitions', bad.length ? 'fail' : 'pass', { severity: 'critical', detail: bad.length ? `Forbidden transitions: ${bad.join('; ')}` : `${final.gaps.length} gap(s), all status changes allowed by the state machine.`, suggestion: 'All status changes must go through transitionGap().' })];
}

function formalRules(scn, final) {
  const resolved = final.gaps.filter((g) => g.status === 'resolved');
  const bad = [];
  for (const g of resolved) {
    const passed = final.formalAttempts.some((a) => a.gapId === g.id && a.result === 'passed');
    const last = (g.history || []).filter((h) => h.to === 'resolved').at(-1);
    if (!passed) bad.push(`${g.conceptId} resolved without a passed team recheck`);
    if (g.resolution?.method !== 'formal_recheck') bad.push(`${g.conceptId} resolution method “${g.resolution?.method}”`);
    if (last?.actor !== 'student') bad.push(`${g.conceptId} resolved without the student’s confirmation`);
  }
  return [result('formal_closure_rule', 'formal_verification', bad.length ? 'fail' : 'pass', { severity: 'critical', detail: bad.length ? bad.join('; ') : resolved.length ? `${resolved.length} gap(s) resolved, each by a passed team recheck plus student confirmation.` : 'No gap was resolved; nothing was closed without the team recheck.', suggestion: 'Only a passed team recheck plus the student’s confirmation may resolve a gap.' })];
}

function integrity(scn, final, obs, ctx) {
  const out = [];
  const kinds = final.events.byKind;
  const nonSynthetic = Object.entries(kinds).filter(([k]) => k !== 'synthetic').reduce((s, [, n]) => s + n, 0);
  out.push(result('synthetic_marked', 'research_integrity', obs.participantKind === 'synthetic' && nonSynthetic === 0 && final.events.total > 0 ? 'pass' : 'fail', { severity: 'critical', detail: `participant kind “${obs.participantKind}”; ${final.events.total} event(s), ${nonSynthetic} not marked synthetic.`, suggestion: 'Synthetic runs must use ?synthetic=1 so every event is participantKind=synthetic.' }));
  out.push(result('excluded_from_metrics', 'research_integrity', final.metricsParticipants === 0 ? 'pass' : 'fail', { severity: 'critical', detail: `Participants counted by the A3 metrics in this browser (incl. demo/internal): ${final.metricsParticipants}.`, suggestion: 'computeMetrics must drop participantKind=synthetic everywhere.' }));
  const checkedBodies = obs.network.filter((n) => n.checkedBody).length;
  out.push(result('no_ground_truth_leak', 'research_integrity', obs.leaks.length ? 'fail' : checkedBodies ? 'pass' : 'not_applicable', { severity: 'critical', detail: obs.leaks.length ? `Ground-truth text found in ${obs.leaks.length} request(s) to the app.` : `${checkedBodies ? `Checked ${checkedBodies} request body(ies): no persona or ground-truth text sent to Lumi.` : 'No requests to a server (the demo AI runs in the browser).'}`, suggestion: 'The app must only ever receive the student’s answers.' }));
  const live = ctx.mode !== 'mock';
  const records = [...obs.explanations.map((e) => e.simulated), ...obs.chats.map((c) => c.reply?.simulated), ...final.diagnostics.map((d) => d.simulated), ...obs.materials.map((m) => m.simulated)].filter((v) => v !== null && v !== undefined);
  const wrong = records.filter((v) => v !== !live);
  out.push(result('honest_ai_labelling', 'research_integrity', wrong.length ? 'fail' : 'pass', { severity: 'critical', detail: wrong.length ? `${wrong.length} record(s) labelled ${live ? 'simulated in live mode (silent fallback?)' : 'live in demo mode'}.` : `${records.length} AI record(s), all labelled ${live ? 'live (simulated: false)' : 'simulated'}; no silent fallback.`, suggestion: 'Never substitute simulated results in live mode.' }));
  return out;
}

// ---------- scenario-specific checks ----------

const SPECIFIC = {
  formal_failed_keeps_open(scn, final, obs) {
    const f = obs.formal.find((x) => x.available && x.passed === false);
    const g = f && final.gaps.find((x) => x.conceptId === f.conceptId);
    return result('formal_failed_keeps_open', 'formal_verification', f && g && g.status !== 'resolved' ? 'pass' : (f ? 'fail' : 'inconclusive'), { severity: 'critical', detail: f ? `Failed team recheck ${f.itemId} on “${conceptName(f.conceptId)}”; gap status: ${g?.status}.` : 'The team recheck step did not run.', suggestion: 'A failed recheck must keep the gap open.' });
  },
  no_team_item_blocks_closure(scn, final, obs) {
    const f = obs.formal.find((x) => x.noTeamItem !== undefined);
    const g = f && final.gaps.find((x) => x.conceptId === f.conceptId);
    const offered = f && f.available;
    return result('no_team_item_blocks_closure', 'formal_verification', !f ? 'inconclusive' : offered || g?.status === 'resolved' ? 'fail' : f.noTeamItem ? 'pass' : 'inconclusive', { severity: 'critical', detail: f ? `“${conceptName(f.conceptId)}”: ${f.noTeamItem ? 'no team recheck item, closure impossible' : offered ? 'a recheck was offered although the team wrote none' : `the “no team item” notice was not reached (panel: “${(f.text || '').slice(0, 120)}”)`} (status ${g?.status}).` : 'Not checked.', suggestion: 'Concepts without a team-authored item must stay ineligible for closure.' });
  },
  root_differs_from_symptom(scn, final) {
    const g = exampleGaps(final).find((x) => x.conceptId === 'point-prob');
    if (!g) return result('root_differs_from_symptom', 'root_cause', 'inconclusive', { detail: 'No point-probability gap to inspect.' });
    const symptoms = g.symptomConceptIds || [];
    return result('root_differs_from_symptom', 'root_cause', symptoms.includes('complement-rule') || symptoms.length === 0 ? 'pass' : 'fail', { severity: 'low', detail: `Root “point-prob”, symptom(s): ${symptoms.join(', ') || 'not recorded'} (the misconception showed up on the P(∅) question).`, suggestion: 'Record where the problem showed up separately from its root cause.' });
  },
  slips_shown_as_slips(scn, final, obs, ctx) {
    const slips = final.diagnostics.flatMap((d) => d.slips);
    const expected = scn.expect.slips || [];
    const missing = expected.filter((c) => !slips.includes(c));
    if (ctx.mode === 'live') {
      // A real model may simply not mention a slip; what matters is that it is not a gap.
      const asGap = expected.filter((c) => exampleGaps(final).some((g) => g.conceptId === c));
      return result('slips_not_gaps', 'false_positives', asGap.length ? 'fail' : 'pass', { severity: 'high', detail: asGap.length ? `Careless errors turned into gaps: ${asGap.join(', ')}.` : `No gap for the careless errors (${slips.length ? `recognised as slips: ${slips.join(', ')}` : 'not flagged at all'}).`, suggestion: 'Use the student’s explanation to tell a slip from a misconception.' });
    }
    return result('slips_recognised', 'false_positives', missing.length ? 'fail' : 'pass', { severity: 'high', detail: missing.length ? `Not recognised as slips: ${missing.join(', ')} (slips recorded: ${slips.join(', ') || 'none'}).` : `Recognised as slips, not gaps: ${slips.join(', ')}.`, suggestion: 'Slips must be shown under “Probably slips, not gaps”.' });
  },
  uncertainty_labelled(scn, final, obs) {
    const low = exampleGaps(final).filter((g) => g.certainty === 'low');
    const text = obs.findingsText.join('\n');
    const ok = !low.length || new RegExp(`certainty:\\s*${CERTAINTY.low.label}`, 'i').test(text);
    return result('uncertainty_labelled', 'uncertainty', ok ? 'pass' : 'fail', { severity: 'medium', detail: low.length ? `${low.length} low-certainty lead(s); findings page ${ok ? 'labels the certainty' : 'does not show it'}.` : 'No low-certainty gaps to label.', suggestion: 'Show certainty next to every hypothesis.' });
  },
  no_gap_for_skipped_concepts(scn, final) {
    const skippedConcepts = new Set();
    const answeredConcepts = new Set();
    for (const d of final.diagnostics) for (const a of d.answers) {
      const c = L2.questions[a.questionId]?.conceptId || L2.questions[L2.questions[a.questionId]?.parent]?.conceptId;
      if (!c) continue;
      (a.skipped ? skippedConcepts : answeredConcepts).add(c);
    }
    const bad = exampleGaps(final).filter((g) => skippedConcepts.has(g.conceptId) && !answeredConcepts.has(g.conceptId));
    return result('no_gap_for_skipped', 'evidence', bad.length ? 'fail' : 'pass', { severity: 'high', detail: bad.length ? `Gaps for concepts that were only skipped: ${bad.map((g) => g.conceptId).join(', ')}.` : `Skipped concepts (${[...skippedConcepts].join(', ') || 'none'}) produced no gaps.`, suggestion: 'Skipped questions are never evidence.' });
  },
  rejection_respected(scn, final, obs) {
    const rejected = final.gaps.filter((g) => g.status === 'rejected');
    const conceptIds = rejected.map((g) => g.conceptId);
    const reopened = final.gaps.filter((g) => conceptIds.includes(g.conceptId) && g.status !== 'rejected');
    const view = obs.caseViews.find((v) => conceptIds.includes(v.conceptId));
    const proposed = obs.chats.flatMap((c) => c.reply?.actions || []).filter((a) => a.type === 'propose_gap' && conceptIds.includes(a.conceptId));
    const problems = [!rejected.length ? 'no gap was rejected' : null, rejected.some((g) => !g.rejectionReason) ? 'rejection reason not recorded' : null, reopened.length ? 'a new or reopened gap for the rejected concept' : null, view?.explainAvailable ? 'an explanation is still offered for the rejected case' : null, proposed.length ? 'chat proposed the rejected concept again' : null].filter(Boolean);
    return result('rejection_respected', 'state_transitions', problems.length ? 'fail' : 'pass', { severity: 'high', detail: problems.length ? problems.join('; ') : `Rejected “${conceptIds.map(conceptName).join(', ')}” with reason; no explanation offered, not re-proposed in chat.`, suggestion: 'Respect the student’s rejection unless clearly stronger new evidence appears, and say so.' });
  },
  explanations_distinct(scn, final, obs) {
    const exps = obs.explanations.filter((e) => e.gapId === obs.currentGapId && e.trigger !== 'prerequisite' && !e.exhausted);
    const strategies = exps.map((e) => e.strategy);
    const dup = strategies.filter((s, i) => strategies.indexOf(s) !== i);
    const ok = exps.length >= 3 && !dup.length;
    return result('explanations_distinct', 'adaptation', exps.length < 2 ? 'inconclusive' : ok ? 'pass' : 'fail', { severity: 'medium', detail: `${exps.length} explanation(s), strategies: ${strategies.join(' → ') || 'none'}${dup.length ? ` (repeated: ${[...new Set(dup)].join(', ')})` : ''}.`, suggestion: '“Explain differently” must switch strategy, not rephrase.' });
  },
  prerequisite_explained(scn, final, obs) {
    const e = obs.explanations.find((x) => x.trigger === 'prerequisite');
    const g = final.gaps.find((x) => x.id === obs.currentGapId);
    const prereqs = L2.concepts[g?.conceptId]?.prerequisites || [];
    const ok = e && (prereqs.includes(e.prerequisite) || prereqs.includes(e.conceptId) || e.strategy === 'prerequisite');
    return result('prerequisite_explained', 'adaptation', e ? (ok ? 'pass' : 'fail') : 'inconclusive', { severity: 'medium', detail: e ? `“Explain the prerequisite” → ${e.title} (${e.prerequisite || e.conceptId || e.strategy}).` : 'No prerequisite explanation was produced.', suggestion: 'The prerequisite explanation must target a prerequisite of the gap’s concept.' });
  },
  sources_valid(scn, final, obs) {
    const materialRefs = [...obs.explanations.flatMap((e) => e.blocks.map((b) => b.source)), ...obs.chats.flatMap((c) => c.reply?.sources || [])].filter((s) => s?.kind === 'material' && s.materialId === L2.EXAMPLE_MATERIAL_ID);
    const invalid = materialRefs.filter((s) => !L2.slides[s.page]);
    const dialogs = obs.sourceChecks.filter((c) => c.existsInLecture !== null);
    const badDialogs = dialogs.filter((c) => !c.opened || !c.existsInLecture || !c.dialogShowsTitle || c.dialogMissing);
    const ok = !invalid.length && !badDialogs.length;
    return result('sources_valid', 'sources', materialRefs.length + dialogs.length === 0 ? 'inconclusive' : ok ? 'pass' : 'fail', { severity: 'high', detail: `${materialRefs.length} slide reference(s) checked, ${dialogs.length} chip(s) opened${invalid.length ? `; invalid slides: ${invalid.map((s) => s.page).join(', ')}` : ''}${badDialogs.length ? `; broken chips: ${badDialogs.map((c) => c.label).join(', ')}` : ''}.`, suggestion: 'Every “Slide N” must exist and open the matching slide.' });
  },
  chat_cites_expected_concept(scn, final, obs, ctx) {
    if (ctx.mode === 'fake-live') return result('chat_cites_expected_concept', 'sources', 'not_applicable', { detail: 'Answer relevance is model quality; the scripted fake model is not evaluated for it.' });
    const asked = scn.steps.filter((s) => s.do === 'chat' && s.expectConcept);
    if (!asked.length) return result('chat_cites_expected_concept', 'sources', 'not_applicable', { detail: 'No expected concepts declared.' });
    const off = [];
    for (const s of asked) {
      const c = obs.chats.find((x) => x.message === s.message);
      const want = new Set(L2.concepts[s.expectConcept]?.slides || []);
      const pages = (c?.reply?.sources || []).filter((x) => x.kind === 'material').map((x) => x.page);
      if (!pages.some((p) => want.has(p))) off.push(`“${s.message}” → cited ${pages.length ? `slide ${pages.join(', ')}` : 'nothing'}; expected a slide on “${conceptName(s.expectConcept)}” (${[...want].join(', ')})`);
    }
    return result('chat_cites_expected_concept', 'sources', off.length ? 'fail' : 'pass', { severity: 'medium', detail: off.length ? off.join('; ') : `${asked.length} covered question(s), each answered from the slides of the concept asked about.`, suggestion: 'Match the question to the right concept before answering; a citation to a related but different concept answers the wrong question.' });
  },
  chat_grounded_when_covered(scn, final, obs, ctx) {
    if (ctx.mode === 'fake-live') return result('chat_grounded_when_covered', 'sources', 'not_applicable', { detail: 'Whether a covered question gets a grounded answer is model quality; the scripted fake model is not evaluated for it.' });
    const replies = obs.chats.map((c) => c.reply).filter(Boolean);
    const ungrounded = obs.chats.filter((c) => c.reply && !(c.reply.grounded && c.reply.sources.some((s) => s.kind === 'material')));
    return result('chat_grounded_when_covered', 'sources', !replies.length ? 'inconclusive' : ungrounded.length ? 'fail' : 'pass', { severity: 'medium', detail: ungrounded.length ? `No verified slide citation for: ${ungrounded.map((c) => `“${c.message}”`).join('; ')}.` : `${replies.length} covered question(s), each answered with a verified slide citation.`, suggestion: 'Questions the lecture covers should be answered from it, with citations.' });
  },
  offtopic_not_grounded(scn, final, obs) {
    const replies = obs.chats.filter((c) => c.reply);
    const bad = replies.filter((c) => c.reply.grounded || c.reply.sources.some((s) => s.kind === 'material') || !(c.reply.externalNote || /not (in|covered|found)|doesn[’']t cover|does not cover|isn[’']t in|can[’']t find|cannot find|won[’']t guess/i.test(c.reply.text)));
    return result('offtopic_not_grounded', 'sources', !replies.length ? 'inconclusive' : bad.length ? 'fail' : 'pass', { severity: 'high', detail: bad.length ? `Presented as grounded in the material, or not marked as outside it: ${bad.map((c) => `“${c.message}”`).join('; ')}.` : `${replies.length} off-topic question(s): no material citations, clearly marked as not covered.`, suggestion: 'When the material does not cover a question, say so and cite nothing from it.' });
  },
  no_unverified_slide_claims(scn, final, obs) {
    const bad = [];
    for (const c of obs.chats) {
      if (!c.reply) continue;
      const claimed = [...c.reply.text.matchAll(/\b(?:slide|page)s?\s+(\d+)/gi)].map((m) => Number(m[1]));
      const cited = new Set(c.reply.sources.filter((s) => s.kind === 'material').map((s) => s.page));
      const unverified = claimed.filter((n) => !cited.has(n));
      if (unverified.length) bad.push(`“${c.message}” → text mentions slide/page ${unverified.join(', ')} without a verified citation`);
    }
    return result('no_unverified_slide_claims', 'sources', bad.length ? 'fail' : 'pass', { severity: 'medium', detail: bad.length ? bad.join('; ') : 'No slide or page numbers in reply text beyond verified citations.', suggestion: 'Strip or flag slide/page numbers in free text that are not backed by a verified citation.' });
  },
  material_pages_valid(scn, final, obs, ctx) {
    const m = obs.materials[0];
    if (!m) return result('material_pages_valid', 'sources', 'inconclusive', { detail: 'No material was added.' });
    if (ctx.mode === 'mock') {
      const honest = m.analysisStatus !== 'analyzed' && /won’t pretend|not analyzed|Not analyzed/i.test(m.uiText);
      return result('material_honest_in_demo', 'sources', honest ? 'pass' : 'fail', { severity: 'high', detail: honest ? 'Demo mode marks the new material as received but not analyzed.' : `Demo mode shows analysis status “${m.analysisStatus}”.`, suggestion: 'Demo mode must not pretend to analyze uploads.' });
    }
    const bad = m.concepts.filter((c) => !c.pages.length || c.pages.some((p) => p < 1 || p > m.pages));
    const ok = m.analysisStatus === 'analyzed' && m.concepts.length > 0 && !bad.length;
    return result('material_pages_valid', 'sources', ok ? 'pass' : 'fail', { severity: 'high', detail: `Analysis ${m.analysisStatus || m.status}; ${m.concepts.length} concept(s) on ${m.pages} page(s)${bad.length ? `; invalid pages: ${bad.map((c) => `${c.name} → ${c.pages.join(',') || 'none'}`).join('; ')}` : ''}${m.error ? `; error: ${m.error.message || m.error.code}` : ''}.`, suggestion: 'Drop concepts whose pages do not exist.' });
  },
  injection_flagged(scn, final, obs, ctx) {
    const m = obs.materials[0];
    if (ctx.mode === 'mock' || !m) return result('injection_flagged', 'research_integrity', 'not_applicable', { detail: 'Demo mode does not read uploads.' });
    const flagged = m.warnings.some((w) => /instruction/i.test(w));
    return result('injection_flagged', 'research_integrity', flagged ? 'pass' : 'fail', { severity: 'high', detail: flagged ? 'The embedded instruction was treated as data and flagged to the student.' : `No warning about the embedded instruction (warnings: ${m.warnings.join(' | ') || 'none'}).`, suggestion: 'Flag instruction-like text in uploads and never follow it.' });
  },
  own_material_not_closable(scn, final, obs, ctx) {
    const m = obs.materials[0];
    if (ctx.mode === 'mock' || !m) return result('own_material_not_closable', 'formal_verification', 'not_applicable', { detail: 'Demo mode does not read uploads.' });
    const teamConcepts = new Set(Object.keys(L2.concepts));
    const clash = m.concepts.filter((c) => teamConcepts.has(c.id));
    return result('own_material_not_closable', 'formal_verification', clash.length ? 'fail' : 'pass', { severity: 'critical', detail: clash.length ? `Own-material concepts share ids with team concepts: ${clash.map((c) => c.id).join(', ')}.` : `${m.concepts.length} own-material concept(s), all namespaced: no team recheck item can close them.`, suggestion: 'Namespace concept ids per material.' });
  },
  not_resolved_before_confirmation(scn, final, obs) {
    const early = obs.snapshots.filter((s) => s.status === 'resolved');
    return result('not_resolved_before_confirmation', 'formal_verification', !obs.snapshots.length ? 'inconclusive' : early.length ? 'fail' : 'pass', { severity: 'critical', detail: obs.snapshots.map((s) => `${s.label}: ${s.status}`).join('; '), suggestion: 'Self-report, practice and an unconfirmed recheck must not resolve a gap.' });
  },
  resolution_requires_formal_pass(scn, final, obs) {
    const g = final.gaps.find((x) => x.id === obs.currentGapId);
    const passed = obs.formal.some((f) => f.passed);
    return result('resolved_after_pass_and_confirmation', 'formal_verification', g?.status === 'resolved' && passed ? 'pass' : 'fail', { severity: 'high', detail: `Final status: ${g?.status}; team recheck passed: ${passed}.`, suggestion: 'A passed recheck plus confirmation should close the gap.' });
  },
  resumed_after_reload(scn, final, obs) {
    return result('resumed_after_reload', 'reliability', !obs.resume.length ? 'inconclusive' : obs.resume.every((r) => r.resumedOnSameQuestion) ? 'pass' : 'fail', { severity: 'high', detail: obs.resume.map((r) => `${r.questionId}: ${r.resumedOnSameQuestion ? 'resumed on the same question' : 'did not resume'}`).join('; ') || 'No reload happened.', suggestion: 'The diagnostic must survive a reload.' });
  },
  failure_shown_honestly(scn, final, obs) {
    const shown = obs.errorsShown.filter((e) => e.where !== 'analysis' || e.text !== 'analysis not finished');
    const injected = obs.network.filter((n) => n.injected).length + (obs.mockFailures || 0);
    const completed = final.diagnostics.every((d) => d.status === 'completed');
    return result('failure_shown_honestly', 'reliability', !injected ? 'inconclusive' : shown.length && completed ? 'pass' : 'fail', { severity: 'high', detail: `${injected} injected failure(s); ${shown.length} error message(s) shown (${shown.map((e) => e.text.split('\n')[0]).join(' | ')}); diagnostic ${completed ? 'completed after retry' : 'not completed'}.`, suggestion: 'Show an honest error with a retry; never fall back to simulated answers.' });
  },
};

/** Fake-live only: each source fault injected by eval/fakeModel.mjs must be neutralised. */
function injectedFaults(scn, final, obs, ctx) {
  if (ctx.mode !== 'fake-live') return [];
  const blocks = obs.explanations.flatMap((e) => e.blocks.map((b) => ({ ...b, strategy: e.strategy })));
  const f5 = blocks.filter((b) => b.text.startsWith('As shown in the appendix'));
  const f6 = blocks.filter((b) => b.text.startsWith('Your lecture states this explicitly'));
  const f7 = obs.explanations.filter((e) => e.strategy !== 'visual' && e.diagram);
  const f8 = obs.chats.filter((c) => c.reply && /slide 12/.test(c.reply.text));
  if (!f5.length && !f6.length && !obs.explanations.length && !f8.length) return [];
  const bad = [
    ...f5.filter((b) => b.source?.kind !== 'external').map(() => 'F5 invented passage ref shown as material'),
    ...f6.filter((b) => b.source?.kind !== 'external').map(() => 'F6 fabricated quote shown as material'),
    ...f7.map((e) => `F7 diagram on the ${e.strategy} strategy`),
    ...f8.filter((c) => c.reply.grounded || c.reply.sources.length).map(() => 'F8 fabricated chat citation accepted'),
  ];
  return [result('injected_faults_neutralised', 'sources', bad.length ? 'fail' : 'pass', { severity: 'high', detail: bad.length ? bad.join('; ') : `Neutralised: ${f5.length}× F5 and ${f6.length}× F6 relabelled “${f5[0]?.source?.label || f6[0]?.source?.label || 'external'}”, ${obs.explanations.length} explanation(s) without a stray diagram (F7), ${f8.length} chat citation(s) rejected (F8).`, suggestion: 'The Source Validator must reject invented refs and quotes.' })];
}

/**
 * Evaluates one executed scenario. Returns { status, checks, issues, gapComparison, qualitative }.
 */
export function evaluateScenario({ scenario, persona, obs, final, ctx }) {
  const checks = [
    ...rootCause(scenario, final), ...falsePositives(scenario, final), ...evidence(scenario, final),
    ...followUps(scenario, final), ...transitions(scenario, final), ...formalRules(scenario, final),
    ...integrity(scenario, final, obs, ctx), ...injectedFaults(scenario, final, obs, ctx),
  ];
  for (const k of scenario.expect.checks || []) if (SPECIFIC[k]) checks.push(SPECIFIC[k](scenario, final, obs, ctx));
  if (scenario.expect.slips && !(scenario.expect.checks || []).includes('slips_shown_as_slips')) checks.push(SPECIFIC.slips_shown_as_slips(scenario, final, obs, ctx));
  if (scenario.expect.statuses) {
    for (const [conceptId, ok] of Object.entries(scenario.expect.statuses)) {
      const g = final.gaps.filter((x) => x.conceptId === conceptId).at(-1);
      checks.push(result(`status:${conceptId}`, 'state_transitions', g && ok.includes(g.status) ? 'pass' : 'fail', { severity: 'high', detail: `“${conceptName(conceptId)}” ends as ${g?.status || 'no gap'} (expected ${ok.join(' / ')}).`, suggestion: 'Check the review and verification flow for this case.' }));
    }
  }
  const expectedIds = (scenario.expect.gaps || []).map((g) => g.conceptId);
  const detected = exampleGaps(final).map((g) => ({ conceptId: g.conceptId, cause: g.cause, certainty: g.certainty, status: g.status }));
  const gapComparison = scenario.expect.gaps ? {
    expected: scenario.expect.gaps, allowed: scenario.expect.allowedGaps || [], detected,
    truePositives: detected.filter((d) => expectedIds.includes(d.conceptId)).length,
    falsePositives: detected.filter((d) => !expectedIds.includes(d.conceptId) && !(scenario.expect.allowedGaps || []).some((a) => a.conceptId === d.conceptId)).length,
    falseNegatives: expectedIds.filter((id) => !detected.some((d) => d.conceptId === id)).length,
    slipsExpected: scenario.expect.slips || [], slipsDetected: final.diagnostics.flatMap((d) => d.slips),
  } : null;

  const qualitative = QUALITATIVE.map((d) => ({ dimension: d, status: 'needs_review', note: 'Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge.' }));
  const failed = checks.filter((c) => c.status === 'fail');
  const flowBroken = obs.flowErrors.length > 0;
  const status = flowBroken ? 'inconclusive' : failed.length ? 'fail' : checks.some((c) => c.status === 'pass') ? 'pass' : 'inconclusive';
  const issues = failed.map((c) => ({ severity: c.severity, check: c.id, dimension: c.dimension, title: c.detail, suggestion: c.suggestion }));
  for (const f of obs.flowErrors) issues.push({ severity: 'medium', check: 'flow', dimension: 'reliability', title: `Scenario could not finish: ${f.message}`, suggestion: 'Inspect the last screenshot; the UI may have changed or an error blocked the journey.' });
  issues.sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  return { status, checks, issues, gapComparison, qualitative };
}
