// Server-side AI endpoint (Vercel serverless function) — SCAFFOLD, not yet connected to OpenAI.
//
// What already works here:
//   • method / body-size / operation allow-list checks
//   • request contract validation (same contracts as the browser)
//   • participant access check against a server-side allow-list
//   • explicit 501 "not configured" until the team enables live mode
//
// What must be added before going live (see docs/AI_INTEGRATION.md):
//   rate limiting + per-participant quotas, the OpenAI call with structured outputs,
//   response validation, source validation, research persistence, timeouts and logging.
//
// It never returns simulated data: the browser shows an honest error instead.

import { OPERATIONS, validateRequest } from '../src/ai/contracts.js';

const MAX_BODY_BYTES = 64 * 1024;

function fail(res, status, code, message) {
  res.status(status).json({ ok: false, error: { code, message } });
}

function allowedCodes() {
  return new Set(String(process.env.PARTICIPANT_CODES || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed', 'Use POST.');

  const body = typeof req.body === 'string' ? safeParse(req.body) : req.body;
  if (!body || typeof body !== 'object') return fail(res, 400, 'invalid_request', 'JSON body required.');
  if (JSON.stringify(body).length > MAX_BODY_BYTES) return fail(res, 413, 'invalid_request', 'Request too large.');

  const { operation, payload } = body;
  if (!Object.hasOwn(OPERATIONS, operation)) return fail(res, 400, 'invalid_request', 'Unknown operation.');
  const errors = validateRequest(operation, payload);
  if (errors.length) return fail(res, 400, 'invalid_request', errors.slice(0, 3).join('; '));

  // Access control: only invited participants (codes configured on the server).
  const code = String(req.headers['x-participant-code'] || '').trim().toUpperCase();
  const codes = allowedCodes();
  if (!codes.size || !codes.has(code)) return fail(res, 401, 'unauthorized', 'Participant code not accepted.');

  if (process.env.AI_LIVE_ENABLED !== 'true' || !process.env.OPENAI_API_KEY) {
    return fail(res, 501, 'not_configured', 'The live AI backend is not configured yet. Use demo mode.');
  }

  // TODO(live): rate limit per participant (e.g. Upstash/Vercel KV), enforce daily quota,
  // build the prompt from src/ai/skills.js for OPERATIONS[operation].skill, call OpenAI with a
  // JSON schema response format and a timeout, validate with validateResponse(), run the
  // Source Validator, persist research events, then return { ok: true, data, meta }.
  return fail(res, 501, 'not_configured', 'Live AI operations are not implemented yet.');
}

function safeParse(s) {
  try { return JSON.parse(s); } catch { return null; }
}
