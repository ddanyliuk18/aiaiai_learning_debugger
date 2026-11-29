// End-to-end browser QA without dependencies: starts the local server, launches headless
// Chrome/Edge via the DevTools protocol, walks the full student journey by clicking the real UI,
// and reports console errors, CSP violations and failed checks. Screenshots → qa-artifacts/.
//
//   npm run qa            (CHROME=/path/to/chrome to override the browser)

import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const out = join(root, 'qa-artifacts');
const PORT = 5199; const DPORT = 9339;
const BASE = `http://localhost:${PORT}/`;
const CANDIDATES = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const browserPath = CANDIDATES.find((p) => existsSync(p));
if (!browserPath) { console.error('No Chrome/Edge found. Set CHROME=/path/to/browser.'); process.exit(2); }

await mkdir(out, { recursive: true });
// Live mode is exercised WITHOUT an OpenAI key: the server is enabled but must answer honestly
// with "not configured". No request ever leaves this machine. .env.local is ignored on purpose.
const server = spawn(process.execPath, [join(root, 'scripts/serve.mjs')], {
  env: { ...process.env, PORT: String(PORT), ALD_NO_ENV_FILE: '1', AI_ENABLED: 'true', OPENAI_API_KEY: '', PARTICIPANT_CODES: 'T5-QA01', QUOTA_STORE: 'memory' },
  stdio: 'ignore',
});
const profile = join(tmpdir(), `ald-qa-${Date.now()}`);
const chrome = spawn(browserPath, [`--remote-debugging-port=${DPORT}`, '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const problems = [];
const checks = [];
let ws; let seq = 0; const pending = new Map();

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${DPORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Browser did not start');
}
function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function waitFor(expr, label, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await evaluate(expr)) return true; } catch { /* retry */ }
    await sleep(100);
  }
  throw new Error(`Timed out waiting for: ${label}`);
}
async function shot(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(join(out, `${name}.png`), Buffer.from(data, 'base64'));
}
async function fullShot(name) {
  const metrics = await send('Page.getLayoutMetrics');
  const h = Math.min(4000, Math.ceil(metrics.cssContentSize.height));
  const w = Math.ceil(metrics.cssLayoutViewport.clientWidth);
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  await writeFile(join(out, `${name}.png`), Buffer.from(data, 'base64'));
}
const HELPERS = `window.__qa = {
  vis(e){ const r=e.getBoundingClientRect(); return r.width>0 && r.height>0; },
  find(text, sel){ sel = sel || 'button, a, label, summary'; const norm=(s)=>s.replace(/\\s+/g,' ').trim();
    return [...document.querySelectorAll(sel)].filter(e=>__qa.vis(e) && !e.disabled).find(e=>norm(e.textContent).includes(text)); },
  click(text, sel){ const e=__qa.find(text, sel); if(!e) throw new Error('No clickable: '+text); e.click(); return true; },
  type(sel, value){ const e=document.querySelector(sel); if(!e) throw new Error('No input '+sel); e.value=value; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); return true; },
  text(){ return document.querySelector('main')?.innerText || ''; },
  has(t){ return __qa.text().includes(t); },
};`;
async function click(text, sel) { await evaluate(HELPERS + `__qa.click(${JSON.stringify(text)}, ${JSON.stringify(sel || '')})`); await sleep(120); }
async function type(sel, value) { await evaluate(HELPERS + `__qa.type(${JSON.stringify(sel)}, ${JSON.stringify(value)})`); }
async function has(t) { return evaluate(HELPERS + `__qa.has(${JSON.stringify(t)})`); }
async function waitText(t, timeout) { return waitFor(HELPERS + `__qa.has(${JSON.stringify(t)})`, `text "${t}"`, timeout); }
async function waitHash(re) { return waitFor(`/${re}/.test(location.hash)`, `hash ${re}`); }
function check(name, ok, detail = '') { checks.push({ name, ok: !!ok, detail }); if (!ok) problems.push(`CHECK FAILED: ${name} ${detail}`); }
async function answer(optionText) { await click(optionText, 'label.option'); await click('Submit answer'); await sleep(200); }

try {
  ws = new WebSocket(await connect());
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.rej(new Error(msg.error.message)) : p.res(msg.result); return; }
    if (msg.method === 'Runtime.exceptionThrown') problems.push('EXCEPTION: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    const expected = (t) => /Simulated failure|Participant code not accepted|status of (401|501)/.test(t); // deliberately injected in the error-state steps
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(msg.params.type) && !expected(msg.params.args.map((a) => a.value ?? a.description).join(' '))) problems.push('CONSOLE: ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error' && !expected(msg.params.entry.text)) problems.push('LOG: ' + msg.params.entry.text + (msg.params.entry.url ? ` (${msg.params.entry.url})` : ''));
  });
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: process.env.QA_SCHEME || 'light' }] });

  // ----- onboarding -----
  await send('Page.navigate', { url: BASE });
  await waitHash('welcome');
  await waitText('Let’s find the bug');
  await shot('01-welcome');
  await click('Continue');
  await waitText('Are you taking part');
  await type('#pcode', 'T5/QA01');
  await click('Continue with my code');
  check('invalid participant code is rejected', await has('doesn’t look like a participant code'));
  // pasted from a chat on a Ukrainian keyboard: Cyrillic т, an en dash, spaces
  await type('#pcode', ' т5–qa01 ');
  check('pasted code is normalized (Cyrillic look-alikes, dashes, spaces)', await has('We’ll read this as T5-QA01'));
  await click('Group chat', 'label');
  await click('Continue with my code');
  check('session type must be chosen with a code', await has('Choose whether this is internal team testing or a formal research session'));
  await fullShot('01b-participation');
  await click('Formal research session', 'label');
  await click('Continue with my code');
  await waitText('Meet your study companion');
  await type('#cname', 'Pixel');
  await shot('02-companion-intro');
  await click('Start learning');
  await waitText('Where you are');
  check('companion name applied', await has('Pixel'));
  await fullShot('03-workspace');

  // ----- example project -----
  await click('Open the example');
  await waitText('Geometric probability & randomized testing');
  await fullShot('04-project-map');
  await click('Materials', 'a.tab');
  await waitText('LectureKSE_CS_2.pdf');
  await click('Show extracted concepts');
  await waitText('Buffon’s needle (Monte Carlo)', 4000);
  await fullShot('05-materials-concepts');
  await click('Topics', 'a.tab');
  await waitText('Start investigating');
  await click('Start investigating');
  await waitText('How this investigation works');
  await click('Start the investigation');
  await waitHash('diagnostic');
  await waitText('exactly on 0.5');
  await click('Sure', 'label.seg-item');
  await click('A tiny positive number', 'label.option');
  await shot('06-diagnostic');
  await click('Submit answer');
  await waitText('Why I’m asking', 4000);
  await shot('07-follow-up');
  await answer('Once you take more than 1/ε points');
  await waitText('Two people arrive at random');
  await answer('1/4');
  await waitText('what is the sample space');
  await answer('One timeline');
  await waitText('N independent tests');
  await click('I don’t know');
  await waitText('what is P(Aᶜ)');
  await answer('0.2');
  await waitHash('findings');
  await waitText('possible gap');
  await fullShot('08-findings');
  const gapCount = await evaluate('document.querySelectorAll(".case-card").length');
  check('three suspected gaps from the scripted answers', gapCount === 3, `got ${gapCount}`);
  check('evidence and hypothesis shown', (await has('What happened')) && (await has('Why we think it happened')));

  // review: confirm 2, reject 1 with reason
  await click('Yes, this is my gap'); await sleep(150);
  await click('Yes, this is my gap'); await sleep(150);
  await click('No, that’s not it'); await sleep(150);
  await click('The question was unclear'); await sleep(150);
  check('rejected hypothesis kept for the record', await has('You rejected this hypothesis'));

  // ----- case file: point probability -----
  await click('Start fixing');
  await waitHash('gap');
  await waitText('CASE FILE'.toLowerCase() === 'x' ? '' : 'The bug');
  await click('Explain it to me');
  await waitText('How is this explanation working', 5000);
  await fullShot('09-explanation');
  const firstStrategy = await evaluate('document.querySelector(".exp-strategy")?.innerText');
  await click('Explain differently');
  await waitFor(`document.querySelector(".exp-strategy")?.innerText !== ${JSON.stringify(firstStrategy)}`, 'a different strategy');
  check('alternative explanation uses a different strategy', true);
  await click('Explain the prerequisite');
  await waitText('First, the prerequisite', 5000);
  await click('I understand');
  await sleep(200);
  check('self-reported understanding does not resolve', await has('Ready to verify'));
  await click('Reliable', 'button');
  await click('Try a practice question');
  await waitText('Check my answer', 5000);
  await fullShot('10-verify');
  await click('P(0.2 ≤ X < 0.21)', 'label.option');
  await click('Check my answer');
  await waitText('Correct.', 5000);
  check('practice does not resolve the gap', !(await has('Verified. That bug is fixed')));
  await click('0', '.track-formal label.option');
  await click('Submit to the team recheck');
  await waitText('You passed the team recheck');
  await click('Yes, it’s closed');
  await waitText('Closed', 3000);
  await fullShot('11-resolved');
  check('formal recheck + confirmation resolves', await has('Resolved'));

  // ----- second gap: failed formal recheck -----
  await evaluate('history.back()'); await sleep(300);
  await send('Page.navigate', { url: BASE + '#/topic/topic-l2-geo' });
  await waitText('Cases from this topic');
  await click('Geometric probability', 'a.case-link');
  await waitText('The bug');
  await click('Explain it to me');
  await waitText('How is this explanation working', 5000);
  check('mental-model gap starts with a visual explanation', await evaluate('!!document.querySelector(".diagram svg")'));
  await click('0.25', '.track-formal label.option');
  await click('Submit to the team recheck');
  await waitText('Last recheck: not passed');
  check('failed formal recheck keeps the gap open', await has('Under investigation'));
  check('formal item is single-use', await has('You’ve used the team’s recheck question'));
  await fullShot('12-failed-recheck');

  // ----- wrap up + survey -----
  await send('Page.navigate', { url: BASE + '#/topic/topic-l2-geo' });
  await waitText('Wrap up this topic');
  const canWrap = await evaluate(HELPERS + '!__qa.find("Wrap up topic")?.disabled && !!__qa.find("Wrap up topic")');
  check('wrap-up enabled once every confirmed gap was explained and checked', canWrap);
  if (canWrap) {
    await click('Wrap up topic');
    await waitHash('summary');
    await click('Probability of a single point', 'label.check');
    await click('4', 'label.scale-item');
    await click('Yes', 'label.chip-radio');
    await type('#diff-detail', 'It found that I treat two arrival times as one timeline.');
    await click('Yes, the first explanation was enough', 'label.check');
    await fullShot('13-summary');
    await click('Send answers');
    await waitText('Thank you');
  }

  // ----- chat -----
  await send('Page.navigate', { url: BASE + '#/project/proj-example-l2/chat' });
  await waitText('Ask me anything');
  await type('#chat-input', 'why is the probability of a single point 0?');
  await click('Send', 'button');
  await waitText('uncountably many points', 5000);
  await type('#chat-input', 'I dont get it');
  await click('Send', 'button');
  await waitText('narrow it down', 5000);
  await type('#chat-input', '<img src=x onerror=alert(1)> what is a hyperbola?');
  await click('Send', 'button');
  await waitText('won’t guess', 5000);
  check('user input rendered as text, not HTML', await evaluate('!document.querySelector(".chat-log img") && document.querySelector(".chat-log").innerText.includes("<img src=x")'));
  await fullShot('14-chat');
  await click('Slide 4', 'button.src');
  await waitFor('document.querySelector("dialog[open]")', 'slide dialog');
  await shot('15-slide-dialog');
  await evaluate('document.querySelector("dialog[open]").close()');

  // ----- topic 2: start a second topic, resume after reload -----
  await send('Page.navigate', { url: BASE + '#/topic/topic-l2-axioms' });
  await waitText('Start the investigation');
  await click('Start the investigation');
  await waitText('turns an algebra into a σ-algebra');
  await answer('Closed under complements');
  await waitText('already guarantee');
  await send('Page.reload'); await sleep(800);
  await waitText('already guarantee', 6000);
  check('diagnostic resumes after a browser refresh', true);
  await click('Skip', '.q-actions button');
  await waitText('P3 (σ-additivity)');

  // ----- companion, settings, research -----
  await send('Page.navigate', { url: BASE + '#/companion' });
  await waitText('Wing colour');
  await click('Lavender', 'label.swatch-radio');
  await click('Round glasses', 'label');
  await fullShot('16-companion');
  await send('Page.navigate', { url: BASE + '#/research' });
  await waitText('Research view');
  await fullShot('17-research-metrics');
  check('research view shows measured Card #1', await has('Gap Accuracy Rate'));
  await click('Participants', 'button.tab');
  await fullShot('18-research-participants');
  await click('Formal recheck', 'button.tab');
  await fullShot('19-research-formal');

  // ----- settings: session type can be changed later (internal testing vs research) -----
  await send('Page.navigate', { url: BASE + '#/settings' });
  await waitText('Participation');
  check('settings show the formal research session', await has('Formal research session'));
  await click('Change code or session type');
  await click('Internal team testing', 'label');
  await click('Save code');
  await waitFor(`document.getElementById('set-current-kind')?.textContent.includes('Internal team testing')`, 'session type saved');
  check('header marks internal team testing', await evaluate(`document.querySelector('#mode-pill .session-tag')?.textContent === 'Internal testing'`));
  check('header renders no stray text', await evaluate(`!/\\b(null|undefined)\\b/.test(document.querySelector('header').innerText)`));
  await fullShot('26-settings-participation');

  // ----- error state (simulated AI failure) -----
  await send('Page.navigate', { url: BASE + '?mockError=sendChatMessage#/project/proj-example-l2/chat' });
  await waitText('Ask me anything');
  await type('#chat-input', 'what is a sigma algebra');
  await click('Send', 'button');
  await waitText('couldn’t be answered', 5000);
  check('AI failure shows an honest error with retry', await has('Send again'));
  await shot('20-error-state');

  // ----- custom project: material validation + honest demo limits -----
  await send('Page.navigate', { url: BASE + '#/project/new' });
  await waitText('New learning project');
  await type('#np-title', 'Linear Algebra');
  await click('Create project');
  await waitHash('materials');
  await type('#txt-body', 'too short');
  await click('Add text');
  await waitText('Paste at least 200 characters');
  await type('#txt-body', 'Vectors and matrices. '.repeat(20));
  await click('Add text');
  await waitText('Received, not analyzed', 5000);
  check('new material is honestly marked as not analyzed', await has('We won’t pretend to have read it'));
  await click('Topics', 'a.tab');
  await type('#topic-title', 'Eigenvalues');
  await click('Add topic');
  await waitText('Eigenvalues');
  await click('Start investigating');
  await click('Start the investigation');
  await waitText('Not available in demo mode', 5000);
  check('custom topic diagnostic refused in demo mode', true);
  await fullShot('24-custom-project');

  // ----- live mode, switched on with the visible header control (no URL parameter) -----
  await send('Page.navigate', { url: BASE + '#/project/proj-example-l2/chat' });
  await waitText('Ask me anything');
  await evaluate(`document.getElementById('mode-pill').click()`);
  await waitFor(`!!document.getElementById('mode-switch')`, 'mode dialog');
  check('mode dialog names the session type', await evaluate(`document.querySelector('dialog').innerText.includes('Internal team testing as T5-QA01')`));
  await shot('27-mode-dialog');
  await evaluate(`document.getElementById('mode-switch').click()`);
  await waitFor(`document.getElementById('mode-pill')?.textContent.includes('Live AI')`, 'live mode after switching', 10000);
  check('header control switches to live AI', true);
  // live mode without a configured backend: honest error, no fallback
  await waitText('Ask me anything');
  await type('#chat-input', 'what is a sigma algebra');
  await click('Send', 'button');
  await waitText('couldn’t be answered', 8000);
  check('live mode without backend shows an error, not simulated data', !(await has('closed under countable unions as well')));

  // ----- live mode: participant codes are checked with the server before they are saved -----
  await send('Page.navigate', { url: BASE + '#/settings' });
  await waitText('Participation');
  await click('Change code or session type');
  await type('#set-code', 't5-nope');
  await click('Save code');
  await waitText('doesn’t accept T5-NOPE', 8000);
  check('live mode: a code the server rejects is not saved', await evaluate(`document.getElementById('set-current-code')?.textContent === 'T5-QA01'`));
  await type('#set-code', 'T5-QA01');
  await click('Save code');
  await waitFor(`!document.getElementById('set-code') && document.body.innerText.includes('Live AI can’t be confirmed right now')`, 'code saved with an honest notice', 8000);
  check('accepted code saved; unconfigured server reported honestly', true);
  await click('Remove code');
  await waitFor(`!!document.querySelector('.live-banner')`, 'live banner');
  check('live mode without a code shows a visible prompt', await evaluate(`document.querySelector('.live-banner').innerText.includes('Live AI needs a participant code')`));
  await shot('28-live-without-code');
  await click('Add a participant code');
  await type('#set-code', 'T5-QA01');
  await click('Internal team testing', 'label');
  await click('Save code');
  await waitFor(`!document.querySelector('.live-banner') && document.getElementById('set-current-code')?.textContent === 'T5-QA01'`, 'code added back', 8000);

  // ----- live mode: PDF text extraction in the browser (pdf.js under the strict CSP) -----
  const pdfPath = join(out, 'qa-lecture.pdf');
  await writeFile(pdfPath, makePdf([
    ['Conditional probability', 'P(A | B) = P(A and B) / P(B) when P(B) > 0.'],
    ['Independence', 'A and B are independent when P(A and B) = P(A) P(B).'],
  ]));
  await send('Page.navigate', { url: BASE + '#/project/new' });
  await waitText('New learning project');
  check('live mode explains own-material limits', await has('can’t be formally closed yet'));
  await type('#np-title', 'QA live project');
  await click('Create project');
  await waitText('Upload a PDF');
  const { root: docRoot } = await send('DOM.getDocument');
  const { nodeId } = await send('DOM.querySelector', { nodeId: docRoot.nodeId, selector: '#pdf-input' });
  await send('DOM.setFileInputFiles', { nodeId, files: [pdfPath] });
  await waitText('no API key configured', 15000);
  // state is saved with a short debounce: wait until the stored copy has caught up
  await waitFor(`(() => { const st = JSON.parse(localStorage.getItem('ald:v1:state') || '{}'); return Object.values(st.materials || {}).some((x) => x.title === 'qa-lecture.pdf' && x.status !== 'processing'); })()`, 'saved material state', 5000).catch(() => {});
  const extracted = await evaluate(`(() => { const st = JSON.parse(localStorage.getItem('ald:v1:state')); const m = Object.values(st.materials).find((x) => x.title === 'qa-lecture.pdf'); return m ? { pages: (m.pages || []).length, text: (m.pages || []).map((p) => p.text).join(' | '), status: m.status } : null; })()`);
  check('PDF text extracted page by page in the browser', extracted && extracted.pages === 2 && /Conditional probability/.test(extracted.text) && /independent/.test(extracted.text), JSON.stringify(extracted));
  check('analysis failure is shown honestly, nothing simulated', extracted?.status === 'error' && !(await has('Analyzed by AI')));
  await fullShot('25-live-material-error');

  // ----- back to demo from Settings, even when the address still says ?ai=live -----
  await send('Page.navigate', { url: BASE + '?ai=live#/settings' });
  await waitText('AI mode');
  await click('Demo: simulated AI', 'label');
  await waitFor(`!location.search.includes('ai=') && document.getElementById('mode-pill')?.textContent.includes('Demo')`, 'demo mode after switching back', 10000);
  check('switching to demo removes ?ai=live so an old link cannot override the choice', true);

  // ----- dark theme & mobile -----
  await send('Page.navigate', { url: BASE + '#/' });
  await waitText('Where you are');
  await evaluate('document.documentElement.dataset.theme="dark"');
  await sleep(200);
  await fullShot('21-dark-workspace');
  await evaluate('delete document.documentElement.dataset.theme');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.reload'); await sleep(800);
  await waitText('Where you are');
  await fullShot('22-mobile-workspace');
  await send('Page.navigate', { url: BASE + '#/topic/topic-l2-axioms/diagnostic' });
  await waitText('P3 (σ-additivity)');
  await fullShot('23-mobile-diagnostic');
  const overflow = await evaluate('document.documentElement.scrollWidth > window.innerWidth + 1');
  check('no horizontal overflow on mobile', !overflow);
} catch (err) {
  problems.push('FLOW ERROR: ' + err.message);
  try { await shot('zz-failure'); } catch { /* ignore */ }
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  chrome.kill(); server.kill();
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}

/** Minimal valid PDF (Helvetica text, one page per entry) for the extraction check. */
function makePdf(pagesText) {
  const objs = [];
  const add = (body) => { objs.push(body); return objs.length; };
  const catalog = add(null); const pagesObj = add(null); const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids = [];
  for (const lines of pagesText) {
    const esc = (t) => t.replace(/[\\()]/g, (c) => '\\' + c);
    const stream = `BT /F1 18 Tf 72 720 Td ${lines.map((l, i) => `${i ? '0 -28 Td ' : ''}(${esc(l)}) Tj`).join(' ')} ET`;
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((body, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? ' — ' + c.detail : ''}`);
if (problems.length) { console.log('\nProblems:'); for (const p of problems) console.log(' • ' + p); }
console.log(`\n${checks.filter((c) => c.ok).length}/${checks.length} checks passed, ${problems.length} problem(s). Screenshots: qa-artifacts/`);
process.exit(problems.length ? 1 : 0);
