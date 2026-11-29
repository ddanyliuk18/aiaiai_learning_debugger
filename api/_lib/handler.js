// The live AI endpoint as a testable factory. api/ai.js wires it to the real environment;
// tests inject a fake model client and an in-memory quota store.
//
// Order of checks (every one fails closed):
//   method → JSON body → size → operation allow-list → participant code → request contract →
//   server switch (AI_ENABLED) → OpenAI configuration → quota store → kill switch + rate limits +
//   token reservation → one structured model call → output schema → post-processing (guardrails,
//   Source Validator) → response contract → usage settlement.

import { OPERATIONS, validateRequest, validateResponse } from '../../src/ai/contracts.js';
import { ApiError } from './errors.js';
import { LIVE_OPERATIONS } from './operations.js';
import { PROTOCOL_VERSION } from './skills/protocol.js';
import { callStructured, createOpenAIClient, modelSettings } from './model.js';
import { createQuota, quotaLimits, quotaPrefix, storeFromEnv, participantKey } from './quota.js';
import { normalizeParticipantCode } from '../../src/domain/participantCode.js';

const MAX_BODY = { analyzeMaterial: 320 * 1024, default: 96 * 1024 };

export function allowedCodes(env) {
  return new Set(String(env.PARTICIPANT_CODES || '').split(',').map(normalizeParticipantCode).filter(Boolean));
}

export function aiEnabled(env) {
  const v = String(env.AI_ENABLED ?? env.AI_LIVE_ENABLED ?? '').trim().toLowerCase();
  return v === 'true' || v === '1';
}

const defaultLog = (entry) => console.log(JSON.stringify({ evt: 'ai_request', ...entry }));

export function createHandler({ env = process.env, modelClient = null, store, now = () => new Date(), log = defaultLog, fetchImpl } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const started = Date.now();
    let operation = null;
    let pid = null;
    let usage = null;
    const synthetic = req.headers?.['x-ald-synthetic'] === '1'; // logging only; grants nothing
    const send = (status, body) => {
      log({ op: operation, status, ms: Date.now() - started, pid, ...(synthetic ? { syn: true } : {}), ...(usage ? { in: usage.input, out: usage.output } : {}), ...(body.ok ? {} : { code: body.error.code }) });
      res.status(status).json(body);
    };
    const fail = (err) => send(err.status || 500, { ok: false, error: { code: err.code || 'provider_error', message: err.message || 'The AI request failed.', retryable: !!err.retryable } });

    try {
      if (req.method !== 'POST') throw new ApiError(405, 'method_not_allowed', 'Use POST.');
      const body = typeof req.body === 'string' ? safeParse(req.body) : req.body;
      if (!body || typeof body !== 'object') throw new ApiError(400, 'invalid_request', 'JSON body required.');
      operation = typeof body.operation === 'string' ? body.operation.slice(0, 40) : null;
      const size = JSON.stringify(body).length;
      if (size > (MAX_BODY[operation] || MAX_BODY.default)) throw new ApiError(413, 'invalid_request', 'Request too large.');
      // `checkAccess` lets the app confirm a participant code (and that live AI is on) without a
      // model call. It passes every check below except the request contract and costs no tokens.
      const isCheck = operation === 'checkAccess';
      if (!isCheck && !Object.hasOwn(OPERATIONS, operation)) throw new ApiError(400, 'invalid_request', 'Unknown operation.');
      if (!isCheck && !Object.hasOwn(LIVE_OPERATIONS, operation)) {
        throw new ApiError(400, 'invalid_request', ['generatePracticeTask', 'evaluatePracticeAnswer'].includes(operation)
          ? 'Practice is served from the team-authored bank; AI-generated practice is turned off.'
          : 'This operation is not available in live mode.');
      }

      // Access: only invited participants. No configured codes = nobody (fail closed).
      const code = normalizeParticipantCode(req.headers?.['x-participant-code']);
      const codes = allowedCodes(env);
      if (!codes.size || !code || !codes.has(code)) throw new ApiError(401, 'unauthorized', 'Live AI needs a participant code from the team. Your code was not accepted.');
      pid = participantKey(code, env.PARTICIPANT_HASH_SALT || '');

      const payload = body.payload;
      const errors = isCheck ? [] : validateRequest(operation, payload);
      if (errors.length) throw new ApiError(400, 'invalid_request', errors.slice(0, 3).join('; '));

      if (!aiEnabled(env)) throw new ApiError(503, 'ai_disabled', 'Live AI is switched off on the server. Demo mode still works.');
      if (!env.OPENAI_API_KEY) throw new ApiError(501, 'not_configured', 'The live AI backend has no API key configured yet.');
      const quotaStore = store === undefined ? storeFromEnv(env, fetchImpl) : store;
      if (!quotaStore) throw new ApiError(503, 'unavailable', 'Usage limits are not configured on the server, so live AI stays off.');
      const quota = createQuota({ store: quotaStore, limits: quotaLimits(env), now, prefix: quotaPrefix(env) });
      const settings = modelSettings(env);

      if (isCheck) {
        const reservation = await quota.reserve({ pid, estimate: 0 }); // kill switch + request limits
        await quota.release(reservation);
        return send(200, { ok: true, data: { access: 'live', model: settings.model }, meta: { provider: 'live', simulated: false, model: settings.model } });
      }

      const plan = LIVE_OPERATIONS[operation](payload);
      const estimate = plan.call ? Math.ceil((plan.call.instructions.length + plan.call.input.length) / 3) + plan.call.maxOutputTokens : 0;
      const reservation = await quota.reserve({ pid, estimate }); // also enforces the kill switch and request limits

      let data;
      if (plan.call) {
        const client = modelClient || createOpenAIClient(env);
        let raw;
        try {
          ({ data: raw, usage } = await callStructured(client, settings, plan.call));
        } catch (err) {
          usage = err.usage || null;
          if (usage) await quota.settle(reservation, { operation, usage, ok: false });
          else if (['not_configured', 'quota_exceeded'].includes(err.code) || (err.code === 'provider_error' && !err.retryable)) await quota.release(reservation);
          // timeouts / network errors keep the reservation: we can't know what was consumed
          throw err;
        }
        await quota.settle(reservation, { operation, usage, ok: true });
        data = plan.finish(raw);
      } else {
        data = plan.result;
      }

      const resErrors = validateResponse(operation, data);
      if (resErrors.length) throw new ApiError(502, 'invalid_response', 'The AI returned a response we could not use.', { retryable: true });
      send(200, {
        ok: true,
        data,
        meta: {
          provider: 'live', simulated: false, model: plan.call ? settings.model : null,
          promptVersion: `${PROTOCOL_VERSION}/${plan.version}`,
          usage: usage ? { input: usage.input, output: usage.output } : null,
        },
      });
    } catch (err) {
      if (err instanceof ApiError) return fail(err);
      console.error('[api/ai] unexpected error', err?.name, err?.message);
      return fail(new ApiError(500, 'provider_error', 'The AI request failed unexpectedly.', { retryable: true }));
    }
  };
}

function safeParse(s) {
  try { return JSON.parse(s); } catch { return null; }
}
