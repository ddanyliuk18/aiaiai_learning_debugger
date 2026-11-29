// Zero-dependency local server: static files + the /api functions, with the same security
// headers as vercel.json. Usage: npm start  (PORT=5173 by default)

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
// Local secrets for trying live AI on your machine: put them in .env.local (git-ignored).
// Variables already set in the environment win. QA sets ALD_NO_ENV_FILE=1 to stay offline.
if (!process.env.ALD_NO_ENV_FILE) {
  try {
    const before = { ...process.env };
    process.loadEnvFile(join(root, '.env.local'));
    for (const [k, v] of Object.entries(before)) process.env[k] = v;
    console.log('Loaded .env.local');
  } catch { /* no .env.local */ }
}
// Synthetic evaluation, "fake-live" mode only (eval/run.mjs): /api/ai runs the REAL handler with a
// scripted fake model instead of OpenAI. Local only: this file is never used on Vercel.
let evalApi = null;
if (process.env.ALD_EVAL_FAKE_MODEL === '1') {
  if (process.env.VERCEL) throw new Error('ALD_EVAL_FAKE_MODEL is for local evaluation only.');
  const { createHandler } = await import('../api/_lib/handler.js');
  const { createEvalModel } = await import('../eval/fakeModel.mjs');
  evalApi = createHandler({ modelClient: createEvalModel() });
  console.log('Synthetic evaluation: /api/ai uses a scripted fake model. No OpenAI calls.');
}
const port = Number(process.env.PORT) || 5173;
const vercel = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};
const BLOCKED = /^\/(\.git|\.env|node_modules|tests|scripts|docs|qa-artifacts|eval|eval-results)(\/|$)/;

function headersFor(path) {
  const out = {};
  for (const rule of vercel.headers || []) {
    const re = new RegExp('^' + rule.source.replace(/\(\.\*\)/g, '(.*)') + '$');
    if (re.test(path)) for (const h of rule.headers) out[h.key] = h.value;
  }
  return out;
}

async function runApi(req, res, path) {
  const name = path.replace(/^\/api\//, '').replace(/[^\w-]/g, '');
  const file = join(root, 'api', `${name}.js`);
  try { await stat(file); } catch { res.writeHead(404); res.end('Not found'); return; }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
  const shim = {
    statusCode: 200, headers: {},
    status(code) { this.statusCode = code; return this; },
    setHeader(k, v) { this.headers[k] = v; return this; },
    json(obj) { res.writeHead(this.statusCode, { 'Content-Type': 'application/json', ...this.headers }); res.end(JSON.stringify(obj)); },
    end(body) { res.writeHead(this.statusCode, this.headers); res.end(body); },
  };
  if (evalApi && name === 'ai') return evalApi(req, shim);
  const mod = await import(pathToFileURL(file).href + `?t=${Date.now()}`);
  await mod.default(req, shim);
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${port}`);
    let path = decodeURIComponent(url.pathname);
    if (path.startsWith('/api/')) return await runApi(req, res, path);
    if (BLOCKED.test(path)) { res.writeHead(404); res.end('Not found'); return; }
    if (path === '/') path = '/index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...headersFor(path) });
    res.end(body);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'EISDIR') { res.writeHead(404); res.end('Not found'); return; }
    console.error(err);
    res.writeHead(500); res.end('Server error');
  }
}).listen(port, () => console.log(`AI Learning Debugger → http://localhost:${port}`));
