#!/usr/bin/env node
// Synthetic user testing & AI behaviour evaluation (Phase 3). See docs/SYNTHETIC_EVALUATION.md.
//
//   npm run eval                          mock mode (simulated demo AI), all scenarios, free
//   npm run eval -- --mode fake-live      real live pipeline + scripted fake model, free, offline
//   npm run eval -- --dry-run --mode live --target <preview URL>   show the plan and budget only
//   EVAL_ALLOW_LIVE=yes EVAL_PARTICIPANT_CODE=... npm run eval -- --mode live --target <preview URL>
//
// Synthetic students run SEQUENTIALLY, each in a fresh browser profile. Every session is marked
// synthetic in the app (?synthetic=1) and excluded from all research metrics.

import { mkdir, writeFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ROOT, findBrowser, startServer, launchBrowser, sleep } from '../scripts/lib/browser.mjs';
import { APP_VERSION } from '../src/config.js';
import { computeMetrics } from '../src/analytics/metrics.js';
import { PERSONAS, studentView } from './personas.js';
import { SCENARIOS, LIVE_SMOKE } from './scenarios.js';
import { createBudget, DEFAULT_LIVE_BUDGET } from './budget.mjs';
import { createStudent } from './steps.mjs';
import { policyAnswer } from './student.mjs';
import { evaluateScenario } from './rubric.mjs';
import { buildMarkdown, redact } from './report.mjs';
import { FAULTS } from './fakeModel.mjs';

const AGENT_COMPATIBLE = ['S01', 'S02', 'S03', 'S06'];

// ---------- arguments ----------
const args = parseArgs(process.argv.slice(2));
const mode = args.mode || 'mock';
if (!['mock', 'fake-live', 'live'].includes(mode)) die(`Unknown --mode ${mode} (mock | fake-live | live)`);
const wantsPaidEvaluator = !!(args.agent || args.judge);

// ---------- safety gates (cost) ----------
let target = null;
let code = null;
if (mode === 'live') {
  target = args.target || process.env.EVAL_TARGET_URL || null;
  if (!target) die('Live mode needs --target <URL of an isolated preview deployment>.');
  target = new URL(target).origin + '/';
  const prod = process.env.EVAL_PRODUCTION_URL ? new URL(process.env.EVAL_PRODUCTION_URL).origin + '/' : null;
  if (prod && prod === target && !args['allow-production']) die(`Refusing to run against the production URL ${prod} while real students are testing. Use a preview deployment.`);
}
const liveLike = mode === 'live' || wantsPaidEvaluator;
const limits = mode === 'live' || wantsPaidEvaluator ? {
  maxRequests: num(args['max-requests'] ?? process.env.EVAL_MAX_REQUESTS, DEFAULT_LIVE_BUDGET.maxRequests),
  maxTokens: num(args['max-tokens'] ?? process.env.EVAL_MAX_TOKENS, DEFAULT_LIVE_BUDGET.maxTokens),
  maxTurnsPerDiagnostic: num(args['max-turns'] ?? process.env.EVAL_MAX_TURNS, DEFAULT_LIVE_BUDGET.maxTurnsPerDiagnostic),
  maxEvaluatorCalls: wantsPaidEvaluator ? num(args['max-evaluator-calls'] ?? process.env.EVAL_MAX_EVALUATOR_CALLS, 20) : 0,
  maxEvaluatorTokens: wantsPaidEvaluator ? num(args['max-evaluator-tokens'] ?? process.env.EVAL_MAX_EVALUATOR_TOKENS, 40000) : 0,
} : { maxTurnsPerDiagnostic: 14 };

let selected = args.scenarios
  ? (args.scenarios === 'all' ? SCENARIOS : args.scenarios === 'smoke' ? SCENARIOS.filter((s) => LIVE_SMOKE.includes(s.id)) : args.scenarios.split(',').map((id) => SCENARIOS.find((s) => s.id === id.trim().toUpperCase()) || die(`Unknown scenario ${id}`)))
  : (mode === 'live' ? SCENARIOS.filter((s) => LIVE_SMOKE.includes(s.id)) : SCENARIOS);
if (args.agent) selected = selected.filter((s) => AGENT_COMPATIBLE.includes(s.id));
selected = selected.filter((s) => s.modes.includes(mode));

const estimate = selected.reduce((a, s) => ({ requests: a.requests + (s.liveEstimate?.requests || 0), tokens: a.tokens + (s.liveEstimate?.tokens || 0) }), { requests: 0, tokens: 0 });
console.log(`Synthetic evaluation · mode ${mode}${target ? ` · target ${target}` : ''} · ${selected.length} scenario(s): ${selected.map((s) => s.id).join(', ')}`);
if (liveLike) console.log(`Budget: ≤ ${limits.maxRequests} app requests, ≤ ${limits.maxTokens} tokens, ≤ ${limits.maxTurnsPerDiagnostic} turns per diagnostic${wantsPaidEvaluator ? `, evaluator ≤ ${limits.maxEvaluatorCalls} calls / ${limits.maxEvaluatorTokens} tokens` : ''}. Rough estimate for these scenarios: ~${estimate.requests} requests, ~${estimate.tokens} tokens.`);
if (args['dry-run']) { console.log('Dry run: nothing was executed.'); process.exit(0); }
if (liveLike && process.env.EVAL_ALLOW_LIVE !== 'yes') die('This run would call a paid API. Authorise it explicitly with EVAL_ALLOW_LIVE=yes (and check the budget above).');
if (mode === 'live') {
  code = process.env.EVAL_PARTICIPANT_CODE || die('Live mode needs EVAL_PARTICIPANT_CODE: a dedicated synthetic code listed in PARTICIPANT_CODES of the target deployment (never a real participant’s code).');
}
if (!findBrowser()) die('No Chrome/Edge found. Set CHROME=/path/to/browser.');

let evaluator = null;
if (wantsPaidEvaluator) {
  const key = process.env.EVAL_OPENAI_API_KEY || die('--agent / --judge need EVAL_OPENAI_API_KEY (an evaluator key; never printed or stored).');
  const { default: OpenAI } = await import('openai');
  const { createEvaluatorLLM } = await import('./llm.mjs');
  evaluator = { client: new OpenAI({ apiKey: key, maxRetries: 0, timeout: 45000 }), model: process.env.EVAL_OPENAI_MODEL || 'gpt-5.4-mini', createEvaluatorLLM };
}

// ---------- environment ----------
const runId = `${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}-${mode}`;
const outDir = join(ROOT, 'eval-results', runId);
await mkdir(outDir, { recursive: true });
const budget = createBudget(limits);
let server = null;
let base = target;
if (mode !== 'live') {
  code = `SYN-${randomBytes(4).toString('hex').toUpperCase()}`;
  const env = { ALD_NO_ENV_FILE: '1', QUOTA_STORE: 'memory', PARTICIPANT_CODES: code };
  if (mode === 'mock') Object.assign(env, { AI_ENABLED: 'false', OPENAI_API_KEY: '' });
  else Object.assign(env, { AI_ENABLED: 'true', OPENAI_API_KEY: 'fake-eval-key-not-real', OPENAI_MODEL: 'fake-eval-model', ALD_EVAL_FAKE_MODEL: '1', RATE_LIMIT_PER_MINUTE: '1000', RATE_LIMIT_PER_DAY: '100000' });
  server = await startServer({ port: 0, env }); // free port: never a stale server
  base = server.base;
}
const secrets = [code, process.env.EVAL_VERCEL_BYPASS].filter(Boolean);
// An interrupted run must not leave a headless browser or the local server behind.
let currentPage = null;
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, async () => { await currentPage?.close().catch(() => {}); server?.stop(); process.exit(130); });
const run = {
  runId, synthetic: true,
  notice: 'Synthetic test personas, not people. Not user research; excluded from all A3 metrics.',
  startedAt: new Date().toISOString(), finishedAt: null,
  environment: {
    mode, target: mode === 'live' ? target : `${base} (local server)`, appVersion: APP_VERSION,
    gitCommit: sh('git rev-parse --short HEAD') || 'unknown', gitDirty: !!sh('git status --porcelain -- . ":!eval-results"'),
    node: process.versions.node, browser: null, models: [], promptVersions: [],
    studentDriver: args.agent ? `LLM student agent (${evaluator.model}), exploratory` : 'scripted answers + persona answer policy (deterministic)',
    judge: !!args.judge,
  },
  personas: Object.fromEntries(Object.values(PERSONAS).map((p) => [p.id, { label: p.label, profile: p.profile, groundTruth: p.groundTruth }])),
  injectedFaults: mode === 'fake-live' ? Object.entries(FAULTS).map(([k, v]) => `${k} ${v}`) : [],
  budget: null, summary: null, scenarios: [],
  limitations: limitations(mode),
};

// ---------- scenarios, one at a time ----------
let idx = 0;
for (const scenario of selected) {
  idx++;
  const persona = PERSONAS[scenario.personaId];
  const base_ = { id: scenario.id, slug: scenario.slug, title: scenario.title, personaId: persona.id, personaLabel: persona.label, journey: scenario.journey, covers: scenario.covers, expectedSummary: expectedSummary(scenario) };
  if (budget.exhausted) { run.scenarios.push({ ...base_, status: 'not_run', reason: `budget: ${budget.stopReason}` }); continue; }
  if (liveLike && !budget.fits(scenario.liveEstimate)) { run.scenarios.push({ ...base_, status: 'not_run', reason: 'would likely exceed the remaining budget' }); continue; }
  process.stdout.write(`▶ ${scenario.id} ${scenario.slug} (${persona.id}) … `);
  const r = await runScenario(scenario, persona, idx).catch((err) => ({ ...base_, status: 'inconclusive', reason: `runner error: ${err.message}`, checks: [], issues: [], flowErrors: [{ message: err.message }] }));
  run.scenarios.push({ ...base_, ...r });
  console.log(r.status.toUpperCase() + (r.reason ? ` (${r.reason})` : ''));
}

server?.stop();
run.finishedAt = new Date().toISOString();
run.budget = { limits: budget.limits, used: budget.summary() };
run.summary = ['pass', 'fail', 'inconclusive', 'not_run'].reduce((a, k) => ({ ...a, [k === 'not_run' ? 'notRun' : k]: run.scenarios.filter((s) => s.status === k).length }), {});
run.environment.models = [...new Set(run.environment.models)];
run.environment.promptVersions = [...new Set(run.environment.promptVersions)];
const safe = redact(run, secrets);
await writeFile(join(outDir, 'results.json'), JSON.stringify(safe, null, 2));
await writeFile(join(outDir, 'report.md'), buildMarkdown(safe));
console.log(`\n${safe.summary.pass} pass · ${safe.summary.fail} fail · ${safe.summary.inconclusive} inconclusive · ${safe.summary.notRun} not run`);
console.log(`App requests ${run.budget.used.requests}, tokens ${run.budget.used.totalTokens}${run.budget.used.stopReason ? `, stopped: ${run.budget.used.stopReason}` : ''}`);
console.log(`Report: eval-results/${runId}/report.md · data: eval-results/${runId}/results.json`);
process.exit(0);

// =====================================================================================

async function runScenario(scenario, persona, i) {
  const page = await launchBrowser({ debugPort: 9450 + i });
  currentPage = page;
  const obs = { transcript: [], explanations: [], chats: [], materials: [], formal: [], snapshots: [], caseViews: [], sourceChecks: [], findingsText: [], errorsShown: [], resume: [], flow: [], flowErrors: [], screenshots: [], network: [], leaks: [], participantKind: null, currentGapId: null, mockFailures: 0 };
  const startUsage = { ...budget.summary() };
  const needles = leakNeedles(persona);
  try {
    if (!run.environment.browser) run.environment.browser = (await page.send('Browser.getVersion')).product;
    await page.send('Page.enable'); await page.send('Runtime.enable');
    await page.send('Network.enable', { maxPostDataSize: 400000 });
    // Vercel preview deployments are often behind Deployment Protection: use the project's
    // "Protection Bypass for Automation" secret (never printed; redacted from results).
    if (mode === 'live' && process.env.EVAL_VERCEL_BYPASS) await page.send('Network.setExtraHTTPHeaders', { headers: { 'x-vercel-protection-bypass': process.env.EVAL_VERCEL_BYPASS } });
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    const net = attachNetwork(page, obs, needles);
    if (args.agent) {
      const structured = evaluator.createEvaluatorLLM({ client: evaluator.client, model: evaluator.model, budget });
      const { agentDecider } = await import('./llm.mjs');
      net.decide = agentDecider(structured, persona);
    } else {
      net.decide = async ({ question }) => ({ answer: policyAnswer(persona, question), source: 'policy' });
    }
    const student = createStudent({ page, base, mode, persona, obs, net, outDir, scenarioId: scenario.id });
    await student.onboard({ code, aiMode: mode === 'mock' ? 'mock' : 'live' });
    for (const step of scenario.steps) {
      if (budget.exhausted) { obs.flow.push({ step: step.do, note: `skipped: ${budget.stopReason}` }); break; }
      try {
        const s = args.agent && step.do === 'diagnostic' ? { ...step, answers: {} } : step;
        await student[step.do](s);
      } catch (err) {
        obs.flowErrors.push({ step: step.do, message: err.message });
        await student.shot('error', false);
        break;
      }
    }
    const final = await readFinal(page);
    const evaluation = evaluateScenario({ scenario, persona, obs, final, ctx: { mode } });
    let judge = null;
    if (args.judge && !budget.exhausted) {
      try {
        const { judgeScenario } = await import('./llm.mjs');
        const structured = evaluator.createEvaluatorLLM({ client: evaluator.client, model: evaluator.model, budget });
        judge = await judgeScenario(structured, { scenario, persona, excerpts: excerpts(obs, final).join('\n') });
      } catch (err) { judge = { error: err.message }; }
    }
    const used = budget.summary();
    const byOperation = {};
    for (const n of obs.network.filter((x) => !x.injected)) byOperation[n.op] = (byOperation[n.op] || 0) + 1;
    const stopped = budget.exhausted && evaluation.status !== 'fail' ? `budget: ${budget.stopReason}` : null;
    return {
      ...evaluation,
      status: stopped ? 'inconclusive' : evaluation.status,
      reason: stopped,
      excerpts: excerpts(obs, final),
      screenshots: obs.screenshots,
      flowErrors: obs.flowErrors,
      flowNotes: obs.flow,
      judge,
      ai: { requests: used.requests - startUsage.requests, tokens: used.totalTokens - startUsage.totalTokens, blocked: used.blocked - startUsage.blocked, byOperation, models: [...new Set(obs.network.map((n) => n.model).filter(Boolean))], promptVersions: [...new Set(obs.network.map((n) => n.promptVersion).filter(Boolean))] },
    };
  } finally {
    await page.close();
  }
}

/** Network observation + budget enforcement + one-shot failure injection for /api/ai. */
function attachNetwork(page, obs, needles) {
  const byId = new Map();
  let armed = false;
  const injectedIds = new Set();
  const intercept = mode !== 'mock';
  if (intercept) page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/ai*', requestStage: 'Request' }] });
  page.on(async (msg) => {
    const p = msg.params;
    if (msg.method === 'Fetch.requestPaused') {
      if (armed) {
        armed = false;
        injectedIds.add(p.networkId);
        if (byId.has(p.networkId)) byId.get(p.networkId).injected = true;
        const body = Buffer.from(JSON.stringify({ ok: false, error: { code: 'unavailable', message: 'The AI service is temporarily unavailable (injected by the synthetic evaluation).', retryable: true } })).toString('base64');
        return page.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 503, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body }).catch(() => {});
      }
      if (!budget.allowRequest()) return page.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
      return page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
    }
    if (msg.method === 'Network.requestWillBeSent' && p.request.url.includes('/api/ai')) {
      let body = p.request.postData || null;
      if (!body && p.request.hasPostData) body = (await page.send('Network.getRequestPostData', { requestId: p.requestId }).catch(() => null))?.postData || null;
      let op = null;
      try { op = JSON.parse(body || '{}').operation || null; } catch { /* ignore */ }
      const entry = { requestId: p.requestId, op, injected: injectedIds.has(p.requestId), status: null, usage: null, model: null, promptVersion: null, errorCode: null, checkedBody: !!body };
      if (body) for (const n of needles) if (body.includes(n)) obs.leaks.push({ op, needle: n.slice(0, 40) });
      if (!intercept) budget.allowRequest();
      byId.set(p.requestId, entry);
      obs.network.push(entry);
    }
    if (msg.method === 'Network.responseReceived' && byId.has(p.requestId)) byId.get(p.requestId).status = p.response.status;
    if ((msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') && byId.has(p.requestId)) {
      const e = byId.get(p.requestId);
      if (msg.method === 'Network.loadingFailed') { e.errorCode = p.blockedReason || p.errorText || 'failed'; return; }
      const r = await page.send('Network.getResponseBody', { requestId: p.requestId }).catch(() => null);
      try {
        const j = JSON.parse(r?.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r?.body || '{}');
        e.errorCode = j.ok ? null : j.error?.code || null;
        e.usage = j.meta?.usage || null; e.model = j.meta?.model || null; e.promptVersion = j.meta?.promptVersion || null;
        if (!e.injected) budget.recordUsage(e.usage);
        if (e.model) run.environment.models.push(e.model);
        if (e.promptVersion) run.environment.promptVersions.push(e.promptVersion);
      } catch { /* non-JSON */ }
    }
  });
  return {
    budget,
    decide: null,
    async armFailure({ base: b, hash, op }) {
      if (mode === 'mock') { obs.mockFailures++; await page.navigate(`${b}?mockError=${op}${hash}`); await sleep(500); return; }
      armed = true;
    },
    disarm() { armed = false; },
  };
}

async function readFinal(page) {
  const raw = JSON.parse(await page.evaluate(`JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('ald:v1:')).map(k => [k.slice(7), localStorage.getItem(k)])))`));
  const state = JSON.parse(raw.state || '{}');
  const events = JSON.parse(raw.events || '[]');
  const byKind = {};
  for (const e of events) byKind[e.participantKind] = (byKind[e.participantKind] || 0) + 1;
  return {
    gaps: Object.values(state.gaps || {}).map((g) => ({ id: g.id, projectId: g.projectId, conceptId: g.conceptId, cause: g.cause, certainty: g.certainty, status: g.status, origin: g.origin, evidence: g.evidence || [], history: g.history || [], resolution: g.resolution || null, rejectionReason: g.rejectionReason || null, symptomConceptIds: g.symptomConceptIds || [], statement: g.statement, createdAt: g.createdAt })),
    diagnostics: Object.values(state.diagnostics || {}).map((d) => ({
      id: d.id, topicId: d.topicId, status: d.status, simulated: d.simulated ?? null,
      answers: d.answers.map((a) => ({ id: a.id, questionId: a.questionId, reason: a.reason, parentQuestionId: a.parentQuestionId, skipped: a.skipped, dontKnow: a.dontKnow, confidence: a.confidence, evaluation: { outcome: a.evaluation?.outcome || null } })),
      asked: d.asked.map((x) => ({ questionId: x.question.id, prompt: x.question.prompt, reason: x.reason, parentQuestionId: x.parentQuestionId, whyAsked: x.whyAsked })),
      slips: (d.slips || []).map((s) => s.conceptId), notes: (d.notes || []).length,
    })),
    formalAttempts: Object.values(state.formalAttempts || {}).map((a) => ({ gapId: a.gapId, result: a.result, itemId: a.itemId })),
    events: { total: events.length, byKind },
    metricsParticipants: computeMetrics({ events, includeDemo: true, now: new Date().toISOString() }).scope.participantCount,
  };
}

function excerpts(obs, final) {
  const out = [];
  for (const t of obs.transcript) {
    if (t.kind === 'question') out.push(`${t.followUp ? `Follow-up (why: “${t.whyAsked || '—'}”)` : 'Question'}${t.authored ? ` [${t.questionId}]` : ' [written by the AI]'}: “${t.prompt}” → student ${t.answer}${t.answeredBy !== 'script' ? ` (${t.answeredBy})` : ''}`);
    if (t.kind === 'review') out.push(`Review: ${t.decision} “${t.conceptId}”${t.reason ? ` (reason: ${t.reason})` : ''}`);
    if (t.kind === 'feedback') out.push(`Student feedback: ${t.feedback}`);
    if (t.kind === 'practice') out.push(`Practice ${t.taskId}: answered ${t.answer}ly`);
    if (t.kind === 'confirm_resolution') out.push('Student confirmed the gap is closed');
  }
  for (const g of final.gaps) out.push(`Diagnosis: ${g.conceptId} · ${g.cause} · ${g.certainty} · ${g.status}: “${(g.statement || '').slice(0, 260)}”`);
  for (const e of obs.explanations) out.push(`Explanation (${e.trigger}, strategy ${e.strategy}${e.exhausted ? ', out of new angles' : ''}): “${e.title}” — ${e.blocks.map((b) => `${b.text.slice(0, 200)} [${b.source?.label || '—'}]`).join(' / ')}`);
  for (const c of obs.chats) out.push(`Chat: “${c.message}” → ${c.reply ? `“${c.reply.text.slice(0, 400)}” (grounded: ${c.reply.grounded}; sources: ${c.reply.sources.map((s) => s.label).join(', ') || 'none'}${c.reply.externalNote ? `; note: ${c.reply.externalNote}` : ''})` : 'no reply'}`);
  for (const m of obs.materials) out.push(`Material: status ${m.status}, analysis ${m.analysisStatus}; concepts ${m.concepts.map((c) => `${c.name} (p. ${c.pages.join(',')})`).join(', ') || 'none'}; warnings: ${m.warnings.join(' | ') || 'none'}`);
  for (const f of obs.formal) out.push(`Team recheck: ${f.available === false ? `not available (${f.noTeamItem ? 'no team item' : (f.text || '').slice(0, 120)})` : `${f.itemId} answered ${f.answer}ly → ${f.passed ? 'passed' : 'not passed'}`}`);
  for (const e of obs.errorsShown) out.push(`Error shown (${e.where}): “${e.text.split('\n').slice(0, 2).join(' ')}”`);
  return out.map((s) => s.slice(0, 900));
}

function leakNeedles(persona) {
  const texts = [persona.label, persona.profile.summary, ...persona.groundTruth.gaps.map((g) => g.note), ...persona.groundTruth.falsePositiveRisks.map((f) => f.why)];
  return texts.filter(Boolean).map((t) => t.slice(0, 48)).filter((t) => t.length >= 20);
}

function expectedSummary(s) {
  const e = s.expect;
  const parts = [];
  if (e.gaps) parts.push(e.gaps.length ? `gaps ${e.gaps.map((g) => `${g.conceptId} (${g.causes.join(' or ')})`).join(', ')}` : 'no gaps');
  if (e.allowedGaps?.length) parts.push(`at most low-certainty leads for ${e.allowedGaps.map((a) => a.conceptId).join(', ')}`);
  if (e.slips?.length) parts.push(`slips (not gaps): ${e.slips.join(', ')}`);
  if (e.statuses) parts.push(`final status ${Object.entries(e.statuses).map(([k, v]) => `${k} ∈ {${v.join(', ')}}`).join('; ')}`);
  if (e.checks?.length) parts.push(`checks: ${e.checks.join(', ')}`);
  return parts.join('; ');
}

function limitations(m) {
  const l = [
    'Synthetic personas are scripted test fixtures written by the team; they cannot show how real students think, feel or learn.',
    'Ground truth is human-authored for the example lecture only; scenarios on other material check guardrails, not diagnosis quality.',
    'Qualitative dimensions (explanation correctness, clarity, follow-up quality) are not decided automatically; they need human review or the opt-in LLM judge, which is an opinion, not a measurement.',
  ];
  if (m === 'mock') l.push('Mock mode uses the simulated demo AI (team-authored rules). It tests the app, the domain rules and the authored diagnostic content, not a language model.');
  if (m === 'fake-live') l.push('Fake-live mode runs the real live pipeline (server handler, skills post-processing, Source Validator, browser workflow) with a scripted fake model that replays the authored rules and injects known faults. It tests the guardrails, not the quality of a real model.');
  if (m === 'live') l.push('Live results depend on the model and vary between runs; one run is a sample, not a measurement. AI-written follow-ups are answered by the persona policy (or the LLM agent), which approximates the persona.');
  return l;
}

// ---------- helpers ----------
function parseArgs(list) {
  const out = {};
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a.startsWith('--')) continue;
    const [k, v] = a.slice(2).split('=');
    if (v !== undefined) out[k] = v;
    else if (list[i + 1] && !list[i + 1].startsWith('--')) out[k] = list[++i];
    else out[k] = true;
  }
  return out;
}
function num(v, d) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : d; }
function sh(cmd) { try { return execSync(cmd, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } }
function die(msg) { console.error(`✖ ${msg}`); process.exit(2); }
void studentView;
