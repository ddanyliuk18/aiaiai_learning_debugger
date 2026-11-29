// Shared, dependency-free browser automation over the Chrome DevTools Protocol.
// Used by the browser QA (scripts/qa-browser.mjs) and the synthetic evaluation (eval/run.mjs).
// Every browser gets its own throw-away profile directory: separate localStorage, cookies and
// cache, i.e. an isolated context per run or per synthetic student.

import { spawn } from 'node:child_process';
import { createServer as createNetServer } from 'node:net';
import { existsSync } from 'node:fs';
import { writeFile, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

export const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function findBrowser() {
  const candidates = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
  return candidates.find((p) => existsSync(p)) || null;
}

/** A port nobody listens on right now (asked from the OS). */
export function freePort() {
  return new Promise((res, rej) => {
    const srv = createNetServer();
    srv.once('error', rej);
    srv.listen(0, () => { const { port } = srv.address(); srv.close(() => res(port)); });
  });
}

/**
 * Starts scripts/serve.mjs with `env` (merged over process.env) and waits until it answers.
 * `port: 0` picks a free port, so a server left over from an interrupted run is never reused.
 */
export async function startServer({ port = 0, env = {} }) {
  if (!port) port = await freePort();
  const proc = spawn(process.execPath, [join(ROOT, 'scripts/serve.mjs')], { env: { ...process.env, PORT: String(port), ...env }, stdio: 'ignore' });
  const base = `http://localhost:${port}/`;
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(base); if (r.ok) break; } catch { /* not up yet */ }
    await sleep(100);
  }
  return { proc, base, stop: () => { try { proc.kill(); } catch { /* ignore */ } } };
}

// In-page helpers: find visible, enabled elements by their text, like a person would.
export const UI_HELPERS = `window.__qa = {
  vis(e){ const r=e.getBoundingClientRect(); return r.width>0 && r.height>0; },
  find(text, sel){ sel = sel || 'button, a, label, summary'; const norm=(s)=>s.replace(/\\s+/g,' ').trim();
    return [...document.querySelectorAll(sel)].filter(e=>__qa.vis(e) && !e.disabled).find(e=>norm(e.textContent).includes(text)); },
  click(text, sel){ const e=__qa.find(text, sel); if(!e) throw new Error('No clickable: '+text); e.click(); return true; },
  type(sel, value){ const e=document.querySelector(sel); if(!e) throw new Error('No input '+sel); e.value=value; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); return true; },
  text(){ return document.querySelector('main')?.innerText || ''; },
  has(t){ return __qa.text().includes(t); },
};`;

/**
 * Launches a headless browser with a fresh profile and attaches to its first page.
 * Returns a Page with protocol access and UI helpers; `close()` kills it and deletes the profile.
 */
export async function launchBrowser({ debugPort, width = 1280, height = 900, browserPath = findBrowser() } = {}) {
  if (!browserPath) throw new Error('No Chrome/Edge found. Set CHROME=/path/to/browser.');
  const profile = join(tmpdir(), `ald-browser-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  // Port 0: Chrome picks a free port and writes it to <profile>/DevToolsActivePort. A fixed port
  // could attach to a stale browser left over from an interrupted run.
  void debugPort;
  const proc = spawn(browserPath, ['--remote-debugging-port=0', '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
  let wsUrl = null;
  let port = null;
  for (let i = 0; i < 100 && !wsUrl; i++) {
    try {
      port = port || Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl || null;
    } catch { /* not up yet */ }
    if (!wsUrl) await sleep(200);
  }
  if (!wsUrl) { proc.kill(); throw new Error('Browser did not start'); }
  const page = await connectPage(wsUrl);
  page.close = async () => {
    try { page.ws.close(); } catch { /* ignore */ }
    try { proc.kill(); } catch { /* ignore */ }
    await sleep(300);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  };
  return page;
}

async function connectPage(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', j, { once: true }); });
  let seq = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
      return;
    }
    if (msg.method) for (const fn of listeners) { try { fn(msg); } catch { /* listener errors never break the session */ } }
  });

  const send = (method, params = {}) => {
    const id = ++seq;
    ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => pending.set(id, { res, rej }));
  };
  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expr, label, timeout = 8000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { if (await evaluate(expr)) return true; } catch { /* retry */ }
      await sleep(100);
    }
    throw new Error(`Timed out waiting for: ${label}`);
  };
  const page = {
    ws, send, evaluate, waitFor,
    /** Subscribes to protocol events; returns an unsubscribe function. */
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    async click(text, sel) { await evaluate(UI_HELPERS + `__qa.click(${JSON.stringify(text)}, ${JSON.stringify(sel || '')})`); await sleep(120); },
    async type(sel, value) { await evaluate(UI_HELPERS + `__qa.type(${JSON.stringify(sel)}, ${JSON.stringify(value)})`); },
    has: (t) => evaluate(UI_HELPERS + `__qa.has(${JSON.stringify(t)})`),
    exists: (text, sel) => evaluate(UI_HELPERS + `!!__qa.find(${JSON.stringify(text)}, ${JSON.stringify(sel || '')})`),
    mainText: () => evaluate(UI_HELPERS + '__qa.text()'),
    waitText: (t, timeout) => waitFor(UI_HELPERS + `__qa.has(${JSON.stringify(t)})`, `text "${t}"`, timeout),
    waitHash: (re, timeout) => waitFor(`/${re}/.test(location.hash)`, `hash ${re}`, timeout),
    async navigate(url) { await send('Page.navigate', { url }); },
    async shot(path) {
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      await writeFile(path, Buffer.from(data, 'base64'));
    },
    async fullShot(path) {
      const metrics = await send('Page.getLayoutMetrics');
      const h = Math.min(4000, Math.ceil(metrics.cssContentSize.height));
      const w = Math.ceil(metrics.cssLayoutViewport.clientWidth);
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
      await writeFile(path, Buffer.from(data, 'base64'));
    },
  };
  return page;
}

/** Minimal valid PDF (Helvetica text, one page per entry of `pagesText`, each a list of lines). */
export function makePdf(pagesText) {
  const objs = [];
  const add = (body) => { objs.push(body); return objs.length; };
  const catalog = add(null); const pagesObj = add(null); const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids = [];
  for (const lines of pagesText) {
    const esc = (t) => t.replace(/[\\()]/g, (c) => '\\' + c);
    const stream = `BT /F1 14 Tf 72 720 Td ${lines.map((l, i) => `${i ? '0 -22 Td ' : ''}(${esc(l)}) Tj`).join(' ')} ET`;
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
