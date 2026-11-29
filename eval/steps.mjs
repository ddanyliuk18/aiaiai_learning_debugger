// UI steps a synthetic student performs in the real app (Chrome DevTools Protocol, see
// scripts/lib/browser.mjs). Steps click and type like a person. The app's saved state is only
// READ (localStorage) to observe outcomes; it is never written by the evaluation.

import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import * as L2 from '../src/content/lecture2.js';
import { formalRecheckItems } from '../src/content/formalRecheck.js';
import { makePdf, sleep } from '../scripts/lib/browser.mjs';
import { policyAnswer } from './student.mjs';

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const byPrompt = new Map(Object.entries(L2.questions).map(([id, q]) => [norm(q.prompt), id]));
const CONF_LABEL = { sure: 'Sure', unsure: 'Not sure', guess: 'Guessing' };
const FEEDBACK_LABEL = { understood: 'I understand', unclear: 'This is still unclear', different: 'Explain differently', example: 'Show an example', prerequisite: 'Explain the prerequisite' };

// In-page helpers (exact matches; the QA helpers match substrings).
const PAGE = `window.__ev = {
  vis(e){ const r=e.getBoundingClientRect(); return r.width>0 && r.height>0; },
  exact(sel, text, root){ return [...(root||document).querySelectorAll(sel)].filter(e=>__ev.vis(e)).find(e=>(e.innerText||e.textContent).replace(/\\s+/g,' ').trim()===text); },
  option(text, root){ return [...(root||document).querySelectorAll('label.option')].filter(e=>__ev.vis(e)).find(e=>(e.querySelector('.option-text')?.innerText||'').replace(/\\s+/g,' ').trim()===text); },
  btn(text, root){ return [...(root||document).querySelectorAll('button, a.btn')].filter(e=>__ev.vis(e) && !e.disabled).find(e=>(e.innerText||e.textContent).replace(/\\s+/g,' ').trim().includes(text)); },
  question(){
    const p=document.querySelector('main .q-prompt'); if(!p) return null;
    return { prompt:p.innerText.trim(), why:document.querySelector('main .why')?.innerText.replace(/^Why I’m asking:\\s*/,'').trim()||null,
      options:[...document.querySelectorAll('main fieldset.options label.option .option-text')].map(e=>e.innerText.trim()),
      open:!!document.querySelector('#open-answer'), error:document.querySelector('main .panel-error')?.innerText||null };
  },
};`;

export function createStudent({ page, base, mode, persona, obs, net, outDir, scenarioId }) {
  const ev = (expr) => page.evaluate(PAGE + expr);
  const state = async () => JSON.parse((await page.evaluate(`localStorage.getItem('ald:v1:state')`)) || '{}');
  const nav = async (hash) => { await page.navigate(base + hash); await sleep(250); };
  let shotN = 0;
  const shot = async (label, full = true) => {
    const file = `${scenarioId}-${String(++shotN).padStart(2, '0')}-${label}.png`;
    try { await (full ? page.fullShot(join(outDir, file)) : page.shot(join(outDir, file))); obs.screenshots.push(file); } catch { /* best effort */ }
  };
  const clickExact = async (sel, text, rootSel) => {
    const finder = sel === 'label.option' ? `__ev.option(${JSON.stringify(text)}, root||document)` : `__ev.exact(${JSON.stringify(sel)}, ${JSON.stringify(text)}, root||document)`;
    const ok = await ev(`(() => { const root=${rootSel ? `document.querySelector(${JSON.stringify(rootSel)})` : 'document'}; const e=${finder}; if(!e) return false; e.click(); return true; })()`);
    if (!ok) throw new Error(`No element "${text}" (${sel})`);
    await sleep(120);
  };
  const clickBtn = async (text, rootSel) => {
    const ok = await ev(`(() => { const root=${rootSel ? `document.querySelector(${JSON.stringify(rootSel)})` : 'document'}; const e=__ev.btn(${JSON.stringify(text)}, root||document); if(!e) return false; e.click(); return true; })()`);
    if (!ok) throw new Error(`No button "${text}"`);
    await sleep(150);
  };
  const hasBtn = (text, rootSel) => ev(`!!__ev.btn(${JSON.stringify(text)}, ${rootSel ? `document.querySelector(${JSON.stringify(rootSel)})` : 'document'})`);
  const gapFor = async (conceptId) => Object.values((await state()).gaps || {}).filter((g) => g.conceptId === conceptId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] || null;

  // ---------- onboarding ----------
  async function onboard({ code, aiMode }) {
    await page.navigate(`${base}?synthetic=1&ai=${aiMode}#/welcome`);
    await page.waitText('Let’s find the bug', 10000);
    await page.click('Continue');
    await page.waitText('Are you taking part');
    await page.type('#pcode', code);
    await clickBtn('Continue with my code');
    await page.waitFor(`document.querySelector('main')?.innerText.includes('Meet your study companion') || !!document.querySelector('#pcode-err')`, 'onboarding result', 20000);
    const err = await page.evaluate(`document.querySelector('#pcode-err')?.innerText || null`);
    if (err) throw new Error(`Synthetic participant code not accepted: ${err.replace(code, '[synthetic-code]')}`);
    await clickBtn('Skip');
    await nav('#/');
    await page.waitText('Where you are', 10000);
    const p = JSON.parse(await page.evaluate(`localStorage.getItem('ald:v1:participant')`) || 'null');
    obs.participantKind = p?.kind || null;
  }

  // ---------- diagnostic ----------
  async function readQuestion(prevPrompt, timeout = 70000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const hash = await page.evaluate('location.hash');
      if (/\/findings$/.test(hash)) return { done: true };
      const q = await ev('__ev.question()');
      if (q?.error) return { error: q.error, q };
      if (q && q.prompt !== prevPrompt && !(await page.evaluate(`!!document.querySelector('main [aria-busy="true"]')`))) return { q };
      const analyzing = await page.evaluate(`(() => { const m=document.querySelector('main'); if(!m||!m.innerText.includes('Analyzing your answers')) return null; return m.querySelector('.panel-error')?.innerText || (m.querySelector('[aria-busy="true"]') ? 'busy' : 'idle'); })()`);
      if (analyzing && analyzing !== 'busy' && analyzing !== 'idle') return { analysisError: analyzing };
      if (analyzing === 'idle' && await hasBtn('Analyze my answers')) return { analysisIdle: true };
      if (net.budget.exhausted) return { budget: true };
      await sleep(150);
    }
    throw new Error('Timed out waiting for the next question');
  }

  async function perform(action, q) {
    if (action.skip) return clickBtn('Skip', 'main .q-actions');
    if (action.reasoning) {
      await page.evaluate(`(() => { const d=document.querySelector('main details.reasoning'); if(d) d.open=true; })()`);
      await page.type('#reasoning', action.reasoning);
    }
    if (action.dontKnow) return clickBtn('I don’t know', 'main .q-actions');
    if (q.open) {
      await page.type('#open-answer', action.text || '');
      await sleep(80);
      return clickBtn('Submit answer', 'main .q-actions');
    }
    if (action.confidence && CONF_LABEL[action.confidence]) {
      if (await page.evaluate(`!!document.querySelector('main fieldset.confidence')`)) await clickExact('label.seg-item', CONF_LABEL[action.confidence]);
    }
    await clickExact('label.option', action.optionText, 'main fieldset.options');
    return clickBtn('Submit answer', 'main .q-actions');
  }

  async function diagnostic(step) {
    await nav(`#/topic/${step.topicId}`);
    await page.waitText('Start the investigation', 10000);
    await clickBtn('Start the investigation');
    await page.waitFor(`/\\/(diagnostic|findings)$/.test(location.hash)`, 'diagnostic start', 30000);
    const reloaded = new Set(); const failed = new Set(); const errorsAt = {};
    let prev = null; let turns = 0;
    const maxTurns = net.budget.limits.maxTurnsPerDiagnostic || 14;
    while (turns < maxTurns) {
      const r = await readQuestion(prev);
      if (r.done) break;
      if (r.budget) { obs.flow.push({ step: 'diagnostic', note: 'stopped: budget' }); return; }
      if (r.analysisError || r.analysisIdle) {
        obs.errorsShown.push({ where: 'analysis', text: r.analysisError || 'analysis not finished' });
        net.disarm();
        await clickBtn(r.analysisError && await hasBtn('Try again') ? 'Try again' : 'Analyze my answers');
        continue;
      }
      const q = r.q;
      const qid = byPrompt.get(norm(q.prompt)) || null;
      if (r.error) {
        const key = qid || q.prompt;
        errorsAt[key] = (errorsAt[key] || 0) + 1;
        if (errorsAt[key] > 3) throw new Error(`The same question failed ${errorsAt[key] - 1} times: ${r.error.split('\n')[0]}`);
        if (errorsAt[key] === 1 || mode === 'mock') obs.errorsShown.push({ where: qid || 'question', text: r.error });
        net.disarm();
        if (mode === 'mock') { await nav(`#/topic/${step.topicId}/diagnostic`); prev = null; continue; } // clears ?mockError
        // Live modes: the error stays on screen until the student retries, so answer again below.
        obs.transcript.push({ kind: 'retry', questionId: qid });
      }
      if (qid && step.reloadBefore?.includes(qid) && !reloaded.has(qid)) {
        reloaded.add(qid);
        await page.send('Page.reload'); await sleep(900);
        const after = await readQuestion(null, 15000);
        obs.resume.push({ questionId: qid, resumedOnSameQuestion: !!after.q && norm(after.q.prompt) === norm(q.prompt) });
        prev = null;
        continue;
      }
      if (qid && step.failBefore?.includes(qid) && !failed.has(qid)) {
        failed.add(qid);
        await net.armFailure({ base, hash: `#/topic/${step.topicId}/diagnostic`, op: 'submitDiagnosticAnswer' });
        if (mode === 'mock') { prev = null; continue; } // the page reloaded with ?mockError; read the question again
      }
      // decide
      const scripted = qid ? step.answers?.[qid] : null;
      let action; let source;
      if (scripted) {
        source = 'script';
        const authored = L2.questions[qid];
        action = { ...scripted, optionText: scripted.choice ? authored.options.find((o) => o.id === scripted.choice)?.text : undefined };
      } else {
        const st = await state();
        const diag = Object.values(st.diagnostics || {}).filter((d) => d.topicId === step.topicId).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0];
        const bankQ = (diag?.questionBank || []).find((x) => norm(x.prompt) === norm(q.prompt));
        const conceptId = bankQ?.conceptId || (qid ? (L2.questions[qid].conceptId || L2.questions[L2.questions[qid].parent]?.conceptId) : null);
        const options = bankQ?.options || q.options.map((text, i) => ({ id: String.fromCharCode(97 + i), text }));
        const decided = await net.decide({ persona, question: { conceptId, kind: q.open ? 'open' : 'mcq', prompt: q.prompt, options, answerKey: bankQ?.answerKey } });
        source = decided.source || 'policy';
        action = { ...decided.answer, optionText: decided.answer.choiceId ? options.find((o) => o.id === decided.answer.choiceId)?.text : undefined };
        if (!action.dontKnow && !action.skip && !q.open && !action.optionText) action = { dontKnow: true };
      }
      obs.transcript.push({ kind: 'question', questionId: qid, authored: !!qid, followUp: !!q.why, whyAsked: q.why, prompt: q.prompt, options: q.options, answer: describe(action), answeredBy: source });
      await perform(action, q);
      await sleep(250);
      prev = q.prompt;
      turns++;
    }
    if (turns >= maxTurns) obs.flow.push({ step: 'diagnostic', note: `turn limit ${maxTurns} reached` });
    await page.waitFor(`/\\/findings$/.test(location.hash)`, 'findings', 60000);
    await page.waitFor(`!!document.querySelector('main h1')`, 'findings rendered', 5000);
    await sleep(300);
    obs.findingsText.push(await page.mainText());
    await shot(`findings-${step.topicId}`);
  }

  function describe(a) {
    if (a.skip) return 'skipped';
    if (a.dontKnow) return '“I don’t know”';
    if (a.text) return `wrote: “${a.text}”`;
    return `chose “${a.optionText}”${a.confidence ? ` (${CONF_LABEL[a.confidence]})` : ''}${a.reasoning ? `; reasoning: “${a.reasoning}”` : ''}`;
  }

  // ---------- review ----------
  async function review(step) {
    // Wait until every suspected gap of the finished diagnostic is on screen as a case card.
    const suspected = Object.values((await state()).gaps || {}).filter((g) => g.status === 'suspected').length;
    await page.waitFor(`document.querySelectorAll('main article.case-card h2[id^="gt-"]').length >= ${suspected}`, 'case cards', 10000).catch(() => {});
    await sleep(200);
    const st = await state();
    const cards = await page.evaluate(`[...document.querySelectorAll('main article.case-card h2[id^="gt-"]')].map(h => h.id.slice(3))`);
    if (!cards.length) obs.flow.push({ step: 'review', note: `no case cards to review (${suspected} suspected gap(s) in state)` });
    for (const gapId of cards) {
      const conceptId = st.gaps?.[gapId]?.conceptId;
      const decision = step.decisions?.[conceptId] || step.default || 'confirm';
      const sel = `main article.case-card:has(h2#gt-${gapId})`;
      if (decision === 'confirm') { await clickBtn('Yes, this is my gap', sel); obs.transcript.push({ kind: 'review', conceptId, decision }); continue; }
      await clickBtn('No, that’s not it', sel);
      if (step.rejectReason) await clickBtn(step.rejectReason, sel); else await clickBtn('Reject without a reason', sel);
      obs.transcript.push({ kind: 'review', conceptId, decision: 'reject', reason: step.rejectReason || null });
    }
    await shot('reviewed');
  }

  // ---------- case file ----------
  async function openCase(step) {
    const gap = await gapFor(step.conceptId);
    if (!gap) { obs.flow.push({ step: 'openCase', note: `no case for ${step.conceptId}` }); return; }
    await nav(`#/gap/${gap.id}`); // same as following the case link
    await page.waitText('The bug', 10000);
    obs.currentGapId = gap.id;
    obs.caseViews.push({ conceptId: step.conceptId, status: gap.status, explainAvailable: await hasBtn('Explain it to me'), text: (await page.mainText()).slice(0, 1500) });
  }

  const latestExplanation = async () => Object.values((await state()).explanations || {}).filter((e) => e.gapId === obs.currentGapId).sort((a, b) => (a.attempt < b.attempt ? 1 : -1))[0] || null;
  async function waitExplanation(prevCount, timeout = 70000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const st = await state();
      const n = Object.values(st.explanations || {}).filter((e) => e.gapId === obs.currentGapId).length;
      if (n > prevCount) return true;
      if (await page.evaluate(`!!document.querySelector('main .panel-error')`)) {
        obs.errorsShown.push({ where: 'explanation', text: await page.evaluate(`document.querySelector('main .panel-error').innerText`) });
        return false;
      }
      if (net.budget.exhausted) return false;
      await sleep(200);
    }
    return false;
  }
  const explanationCount = async () => Object.values((await state()).explanations || {}).filter((e) => e.gapId === obs.currentGapId).length;
  async function recordExplanation(trigger) {
    const e = await latestExplanation();
    if (!e) return;
    const chips = await page.evaluate(`[...document.querySelectorAll('main .src')].map(c => ({ label: c.innerText.trim(), external: c.classList.contains('src-external') }))`);
    obs.explanations.push({ trigger, gapId: e.gapId, strategy: e.strategy, title: e.title, exhausted: !!e.exhausted, conceptId: e.conceptId || null, prerequisite: e.prerequisite?.conceptId || null, blocks: (e.blocks || []).map((b) => ({ text: b.text, source: b.source })), diagram: e.diagram || null, simulated: e.simulated, model: e.model, promptVersion: e.promptVersion, chips });
  }

  async function explain() {
    if (!(await hasBtn('Explain it to me'))) { obs.flow.push({ step: 'explain', note: 'no “Explain it to me” button' }); return; }
    const n = await explanationCount();
    await clickBtn('Explain it to me');
    if (await waitExplanation(n)) { await sleep(300); await recordExplanation('first'); await shot('explanation'); }
  }

  async function feedback(step) {
    const label = FEEDBACK_LABEL[step.kind];
    if (!(await hasBtn(label))) { obs.flow.push({ step: 'feedback', note: `“${label}” not available` }); return; }
    const n = await explanationCount();
    await clickBtn(label);
    obs.transcript.push({ kind: 'feedback', feedback: step.kind });
    if (['different', 'example', 'prerequisite'].includes(step.kind)) {
      if (await waitExplanation(n)) { await sleep(300); await recordExplanation(step.kind); }
    } else await sleep(300);
  }

  async function alternatives(step) {
    for (let i = 0; i < step.count; i++) {
      if (!(await hasBtn('Explain differently'))) { obs.flow.push({ step: 'alternatives', note: `“Explain differently” disabled after ${i}` }); break; }
      await feedback({ kind: 'different' });
      if (net.budget.exhausted) break;
    }
    await shot('alternatives');
  }

  // ---------- sources ----------
  async function checkSources() {
    const chips = await page.evaluate(`[...document.querySelectorAll('main button.src-slide')].map((c, i) => ({ i, label: c.innerText.trim() }))`);
    const seen = new Set();
    for (const c of chips) {
      if (seen.has(c.label)) continue;
      seen.add(c.label);
      await page.evaluate(`document.querySelectorAll('main button.src-slide')[${c.i}].click()`);
      await page.waitFor(`!!document.querySelector('dialog[open]')`, 'source dialog', 4000).catch(() => {});
      const d = await page.evaluate(`(() => { const d=document.querySelector('dialog[open]'); if(!d) return null; const t=d.innerText; d.close(); return t; })()`);
      const page_ = Number((c.label.match(/(\d+)/) || [])[1]);
      const slide = L2.slides[page_];
      obs.sourceChecks.push({ label: c.label, opened: !!d, page: page_, existsInLecture: /^Slide /.test(c.label) ? !!slide : null, title: slide?.title || null, dialogShowsTitle: !!(d && slide && d.includes(slide.title)), dialogMissing: !!(d && /not stored|No summary/.test(d)) });
      await sleep(100);
    }
  }

  // ---------- verification ----------
  async function practice(step) {
    if (!(await hasBtn('Try a practice question'))) { obs.flow.push({ step: 'practice', note: 'practice not offered' }); return; }
    await clickBtn('Try a practice question');
    await page.waitFor(`!!document.querySelector('main .track-practice fieldset.options')`, 'practice question', 15000);
    const text = await page.evaluate(`document.querySelector('main .track-practice').innerText`);
    const task = L2.practiceTasks.find((t) => text.includes(t.prompt));
    if (!task) { obs.flow.push({ step: 'practice', note: 'practice task not recognised' }); return; }
    const opt = step.answer === 'correct' ? task.options.find((o) => o.id === task.correct) : task.options.find((o) => o.id !== task.correct);
    await clickExact('label.option', opt.text, 'main .track-practice');
    await clickBtn('Check my answer', 'main .track-practice');
    await sleep(400);
    obs.transcript.push({ kind: 'practice', taskId: task.id, answer: step.answer });
  }

  async function formal(step) {
    const box = 'main .track-formal';
    const text = await page.evaluate(`document.querySelector(${JSON.stringify(box)})?.innerText || ''`);
    const item = formalRecheckItems.find((i) => text.includes(i.prompt));
    if (!item) { obs.formal.push({ conceptId: (await state()).gaps?.[obs.currentGapId]?.conceptId, available: false, text: text.slice(0, 300) }); return; }
    const opt = step.answer === 'correct' ? item.options.find((o) => o.id === item.correct) : item.options.find((o) => o.id !== item.correct);
    await clickExact('label.option', opt.text, box);
    await clickBtn('Submit to the team recheck', box);
    await sleep(400);
    const after = await page.mainText();
    const passed = after.includes('You passed the team recheck');
    obs.formal.push({ conceptId: (await state()).gaps?.[obs.currentGapId]?.conceptId, available: true, itemId: item.id, answer: step.answer, passed });
    await shot('formal');
    if (passed && step.confirm) await confirmResolution();
  }

  async function confirmResolution() {
    if (!(await hasBtn('Yes, it’s closed'))) { obs.flow.push({ step: 'confirmResolution', note: 'confirmation not offered' }); return; }
    await clickBtn('Yes, it’s closed');
    await sleep(400);
    obs.transcript.push({ kind: 'confirm_resolution' });
    await shot('resolved');
  }

  async function formalAvailability() {
    const text = await page.evaluate(`document.querySelector('main .track-formal')?.innerText || ''`);
    obs.formal.push({ conceptId: (await state()).gaps?.[obs.currentGapId]?.conceptId, available: !formalRecheckItems.some((i) => !text.includes(i.prompt)) && formalRecheckItems.some((i) => text.includes(i.prompt)), noTeamItem: /hasn’t written a recheck question/.test(text), text: text.slice(0, 300) });
  }

  async function snapshot(step) {
    const st = await state();
    const g = st.gaps?.[obs.currentGapId];
    obs.snapshots.push({ label: step.label, conceptId: g?.conceptId, status: g?.status || null });
  }

  // ---------- chat ----------
  async function chat(step) {
    const hash = '#/project/proj-example-l2/chat';
    if (!(await page.evaluate(`location.hash`)).endsWith('/chat')) { await nav(hash); await page.waitText('Ask me anything', 10000); }
    const count = async () => ((await state()).chats?.['proj-example-l2'] || []).filter((m) => m.role !== 'student').length;
    const n = await count();
    await page.type('#chat-input', step.message);
    await clickBtn('Send', 'main');
    const t0 = Date.now();
    while (Date.now() - t0 < 70000 && (await count()) <= n && !net.budget.exhausted) await sleep(200);
    const msgs = ((await state()).chats?.['proj-example-l2'] || []).filter((m) => m.role !== 'student');
    const reply = msgs.length > n ? msgs[msgs.length - 1] : null;
    obs.chats.push({ message: step.message, reply: reply ? { text: reply.text, grounded: reply.grounded ?? null, sources: reply.sources || [], externalNote: reply.externalNote || null, actions: (reply.actions || []).map((a) => ({ type: a.type, conceptId: a.conceptId || null, label: a.label })), simulated: reply.simulated ?? null, error: !!reply.error } : null });
    obs.transcript.push({ kind: 'chat', message: step.message, reply: reply?.text || null });
    await shot('chat');
  }

  // ---------- own material ----------
  async function upload(step) {
    await nav('#/project/new');
    await page.waitText('New learning project', 10000);
    await page.type('#np-title', step.title);
    await clickBtn('Create project');
    await page.waitText('Upload a PDF', 10000);
    const file = join(outDir, `${scenarioId}-material.pdf`);
    await writeFile(file, makePdf(step.pages));
    const { root } = await page.send('DOM.getDocument');
    const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#pdf-input' });
    await page.send('DOM.setFileInputFiles', { nodeId, files: [file] });
    const t0 = Date.now();
    let m = null;
    while (Date.now() - t0 < 90000) {
      const st = await state();
      m = Object.values(st.materials || {}).find((x) => x.title === `${scenarioId}-material.pdf`);
      if (m && !['processing', 'analyzing'].includes(m.status)) break;
      await sleep(300);
    }
    await sleep(400);
    const st = await state();
    m = Object.values(st.materials || {}).find((x) => x.title === `${scenarioId}-material.pdf`);
    obs.materials.push({ status: m?.status || null, pages: (m?.pages || []).length, analysisStatus: m?.analysis?.status || null, simulated: m?.analysis?.simulated ?? null, concepts: (m?.analysis?.concepts || []).map((c) => ({ id: c.id, name: c.name, pages: (c.sources || []).filter((x) => x.kind === 'material').map((x) => x.page) })), warnings: m?.analysis?.warnings || [], error: m?.error || null, topics: Object.values(st.topics || {}).filter((t) => t.projectId === m?.projectId).map((t) => ({ title: t.title, origin: t.origin })), uiText: (await page.mainText()).slice(0, 2000) });
    await shot('material');
  }

  return { onboard, diagnostic, review, openCase, explain, feedback, alternatives, checkSources, practice, formal, formalAvailability, confirmResolution, snapshot, chat, upload, state, shot };
}
