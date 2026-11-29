// Human-readable Markdown report from the machine-readable results (results.json).
// Never invents results: scenarios that did not run are listed as "not run" with the reason.

import { SEVERITY_ORDER, DIMENSIONS } from './rubric.mjs';

/** Replaces every occurrence of the given secrets (participant codes) in any JSON value. */
export function redact(value, secrets) {
  const list = secrets.filter((s) => s && s.length >= 3);
  if (!list.length) return value;
  const re = new RegExp(list.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi');
  return JSON.parse(JSON.stringify(value).replace(re, '[synthetic-code]'));
}

const ICON = { pass: 'PASS', fail: 'FAIL', inconclusive: 'INCONCLUSIVE', not_run: 'NOT RUN', not_applicable: 'n/a', needs_review: 'needs review' };
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function buildMarkdown(run) {
  const L = [];
  const env = run.environment;
  L.push(`# Synthetic evaluation report: ${run.runId}`);
  L.push('');
  L.push('> **SYNTHETIC TEST DATA.** Every student in this report is a scripted or simulated test persona, not a person. These results describe technical and pedagogical behaviour of the app under controlled conditions. They are **not** user research, do not count toward the A3 metrics, and say nothing about real-world learning outcomes, satisfaction, retention or willingness to pay. They do not replace testing with five real people.');
  L.push('');
  L.push('## Environment');
  L.push('');
  L.push('| | |');
  L.push('|---|---|');
  L.push(`| Mode | **${env.mode}**${env.mode === 'mock' ? ' (simulated demo AI; no model involved)' : env.mode === 'fake-live' ? ' (real live pipeline and guardrails, scripted fake model; no OpenAI calls)' : ' (real OpenAI model)'} |`);
  L.push(`| Target | ${esc(env.target)} |`);
  L.push(`| App version | ${env.appVersion} |`);
  L.push(`| Git commit | \`${env.gitCommit}\`${env.gitDirty ? ' (with uncommitted changes)' : ''} |`);
  L.push(`| Model(s) seen | ${env.models.length ? env.models.map((m) => `\`${m}\``).join(', ') : 'none (no model call)'} |`);
  L.push(`| Prompt version(s) seen | ${env.promptVersions.length ? env.promptVersions.map((m) => `\`${m}\``).join(', ') : 'none'} |`);
  L.push(`| Student answers | ${env.studentDriver} |`);
  L.push(`| LLM judge | ${env.judge ? 'yes (opinions reported separately)' : 'no'} |`);
  L.push(`| Browser | ${esc(env.browser)} · Node ${env.node} |`);
  L.push(`| Started / finished | ${run.startedAt} / ${run.finishedAt} |`);
  L.push('');
  const b = run.budget;
  L.push('## AI usage and budget');
  L.push('');
  L.push(`App requests to /api/ai: **${b.used.requests}** (limit ${fmtLimit(b.limits.maxRequests)}), blocked by the budget: ${b.used.blocked}. Tokens reported by the server: **${b.used.totalTokens}** (input ${b.used.inputTokens}, output ${b.used.outputTokens}; limit ${fmtLimit(b.limits.maxTokens)}). Evaluator LLM calls: ${b.used.evaluatorCalls} (${b.used.evaluatorTokens} tokens).${b.used.stopReason ? ` **Run stopped: ${b.used.stopReason}.**` : ''}`);
  if (env.mode !== 'live') L.push('', 'No paid API was used: token counts in fake-live mode are estimates produced by the fake model.');
  L.push('');
  const s = run.summary;
  L.push('## Summary');
  L.push('');
  L.push(`**${s.pass} pass · ${s.fail} fail · ${s.inconclusive} inconclusive · ${s.notRun} not run** (of ${run.scenarios.length} scenarios).`);
  L.push('');
  L.push('| Scenario | Persona | Journey | Status | Expected gaps | Detected gaps | Requests | Tokens |');
  L.push('|---|---|---|---|---|---|---|---|');
  for (const r of run.scenarios) {
    const gc = r.gapComparison;
    L.push(`| ${r.id} ${esc(r.title)} | ${r.personaId} | ${r.journey} | **${ICON[r.status]}** | ${gc ? gc.expected.map((g) => g.conceptId).join(', ') || 'none' : '—'} | ${gc ? gc.detected.map((g) => `${g.conceptId} (${g.certainty})`).join(', ') || 'none' : '—'} | ${r.ai?.requests ?? '—'} | ${r.ai?.tokens ?? '—'} |`);
  }
  L.push('');

  const issues = run.scenarios.flatMap((r) => (r.issues || []).map((i) => ({ ...i, scenario: r.id })));
  L.push('## Issues found');
  L.push('');
  if (!issues.length) L.push('No failed checks.');
  else {
    issues.sort((x, y) => SEVERITY_ORDER.indexOf(x.severity) - SEVERITY_ORDER.indexOf(y.severity));
    L.push('| Severity | Scenario | Dimension | Finding | Suggested improvement |');
    L.push('|---|---|---|---|---|');
    for (const i of issues) L.push(`| ${i.severity} | ${i.scenario} | ${DIMENSIONS[i.dimension] || i.dimension} | ${esc(i.title)} | ${esc(i.suggestion)} |`);
  }
  L.push('');
  if (run.injectedFaults?.length) {
    L.push('## Faults injected by the fake model');
    L.push('');
    L.push('In fake-live mode the scripted model deliberately returns typical model errors; a passing guardrail check means the pipeline neutralised them before the student saw anything.');
    L.push('');
    for (const f of run.injectedFaults) L.push(`- ${f}`);
    L.push('');
  }

  L.push('## Scenarios');
  for (const r of run.scenarios) {
    L.push('');
    L.push(`### ${r.id}: ${r.title}`);
    L.push('');
    L.push(`Persona: **${esc(r.personaLabel)}** · journey: ${r.journey} · status: **${ICON[r.status]}**${r.reason ? ` (${esc(r.reason)})` : ''}`);
    if (r.status === 'not_run') continue;
    L.push('');
    L.push(`Expected outcome: ${esc(r.expectedSummary)}`);
    L.push('');
    if (r.gapComparison) {
      const gc = r.gapComparison;
      L.push(`Gaps: expected ${gc.expected.map((g) => `${g.conceptId} [${g.causes.join('/')}]`).join(', ') || 'none'}${gc.allowed.length ? `; allowed as low-certainty leads: ${gc.allowed.map((a) => a.conceptId).join(', ')}` : ''}. Detected: ${gc.detected.map((g) => `${g.conceptId} [${g.cause}, ${g.certainty}, ${g.status}]`).join(', ') || 'none'}. True positives ${gc.truePositives}, false positives ${gc.falsePositives}, false negatives ${gc.falseNegatives}.${gc.slipsExpected.length || gc.slipsDetected.length ? ` Slips expected: ${gc.slipsExpected.join(', ') || 'none'}; detected: ${gc.slipsDetected.join(', ') || 'none'}.` : ''}`);
      L.push('');
    }
    L.push('| Check | Dimension | Result | Detail |');
    L.push('|---|---|---|---|');
    for (const c of r.checks) L.push(`| ${c.id} | ${DIMENSIONS[c.dimension] || c.dimension} | ${ICON[c.status] || c.status}${c.severity ? ` (${c.severity})` : ''} | ${esc(c.detail)} |`);
    for (const q of r.qualitative || []) {
      const j = r.judge?.scores?.find((x) => x.dimension === q.dimension);
      L.push(`| ${q.dimension} | ${DIMENSIONS[q.dimension]} | ${j ? `LLM opinion ${j.score}/4` : ICON.needs_review} | ${esc(j ? `${j.justification} (“${j.evidence}”)` : q.note)} |`);
    }
    L.push('');
    if (r.excerpts?.length) {
      L.push('<details><summary>Conversation excerpts</summary>');
      L.push('');
      for (const e of r.excerpts) L.push(`- ${esc(e)}`);
      L.push('');
      L.push('</details>');
      L.push('');
    }
    if (r.screenshots?.length) L.push(`Evidence: ${r.screenshots.map((f) => `[${f}](${f})`).join(', ')}`);
    if (r.flowErrors?.length) L.push('', `Flow errors: ${r.flowErrors.map((f) => esc(f.message)).join('; ')}`);
  }
  L.push('');
  L.push('## Limitations of this evaluation');
  L.push('');
  for (const l of run.limitations) L.push(`- ${l}`);
  L.push('');
  return L.join('\n');
}

function fmtLimit(n) { return Number.isFinite(n) ? String(n) : 'none'; }
