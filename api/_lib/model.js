// OpenAI Responses API wrapper: one structured-output call per skill invocation.
// - The key is read only from the server environment (OPENAI_API_KEY).
// - store: false, so requests are not kept as stored responses on OpenAI's side.
// - No automatic retries (maxRetries: 0); the student retries explicitly from the UI.
// - The parsed JSON is validated against the same schema before anything else sees it.

import OpenAI from 'openai';
import { checkSchema } from './jsonSchema.js';
import { ApiError, invalidResponse } from './errors.js';

export const DEFAULT_MODEL = 'gpt-5.4-mini';

export function modelSettings(env) {
  const effort = String(env.OPENAI_REASONING_EFFORT ?? 'low').trim();
  return {
    model: String(env.OPENAI_MODEL || DEFAULT_MODEL).trim(),
    reasoningEffort: ['', 'off', 'omit'].includes(effort) ? null : effort,
    timeoutMs: clampInt(env.OPENAI_TIMEOUT_MS, 5000, 55000, 45000),
  };
}

function clampInt(v, min, max, dflt) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
}

/** Real SDK client. Tests pass a fake with the same `create(params)` shape instead. */
export function createOpenAIClient(env) {
  const settings = modelSettings(env);
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY, maxRetries: 0, timeout: settings.timeoutMs });
  return { create: (params) => client.responses.create(params) };
}

/**
 * Runs one structured call.
 * @returns {Promise<{ data: any, usage: { input: number, output: number, total: number } }>}
 */
export async function callStructured(client, settings, { name, instructions, input, schema, maxOutputTokens }) {
  const params = {
    model: settings.model,
    instructions,
    input,
    store: false,
    max_output_tokens: maxOutputTokens,
    text: { format: { type: 'json_schema', name, schema, strict: true } },
  };
  if (settings.reasoningEffort) params.reasoning = { effort: settings.reasoningEffort };

  let res;
  try {
    res = await client.create(params);
  } catch (err) {
    throw mapProviderError(err);
  }
  const usage = {
    input: res?.usage?.input_tokens ?? 0,
    output: res?.usage?.output_tokens ?? 0,
    total: res?.usage?.total_tokens ?? ((res?.usage?.input_tokens ?? 0) + (res?.usage?.output_tokens ?? 0)),
  };
  if (res?.status === 'incomplete') {
    const why = res.incomplete_details?.reason === 'max_output_tokens' ? 'the answer was too long' : 'the answer was incomplete';
    throw Object.assign(invalidResponse(why), { usage });
  }
  const refusal = findRefusal(res);
  if (refusal) throw Object.assign(new ApiError(422, 'invalid_response', 'The AI declined to answer this request.', { retryable: false }), { usage });
  const text = res?.output_text ?? collectText(res);
  let data;
  try { data = JSON.parse(text); } catch { throw Object.assign(invalidResponse('not valid JSON'), { usage }); }
  const errors = checkSchema(schema, data);
  if (errors.length) throw Object.assign(invalidResponse(`shape mismatch: ${errors.slice(0, 2).join('; ')}`), { usage });
  return { data, usage };
}

function collectText(res) {
  const parts = [];
  for (const item of res?.output || []) {
    for (const c of item?.content || []) if (c?.type === 'output_text' && typeof c.text === 'string') parts.push(c.text);
  }
  return parts.join('');
}

function findRefusal(res) {
  for (const item of res?.output || []) for (const c of item?.content || []) if (c?.type === 'refusal') return c.refusal || 'refused';
  return null;
}

function mapProviderError(err) {
  if (err instanceof ApiError) return err;
  const name = err?.constructor?.name || err?.name || '';
  if (name === 'APIConnectionTimeoutError' || err?.name === 'AbortError') return new ApiError(504, 'timeout', 'The AI took too long to answer.', { retryable: true });
  if (name === 'APIConnectionError') return new ApiError(502, 'provider_error', 'Could not reach the AI provider.', { retryable: true });
  const status = err?.status;
  if (status === 401 || status === 403) return new ApiError(503, 'not_configured', 'The AI provider rejected the server credentials. The team needs to check the API key.');
  if (status === 404) return new ApiError(503, 'not_configured', 'The configured AI model is not available for this API account.');
  if (status === 429) {
    const quota = /quota|billing|insufficient/i.test(err?.message || '') || err?.code === 'insufficient_quota';
    return quota
      ? new ApiError(503, 'quota_exceeded', 'The project’s AI budget is used up. The team has been notified via usage logs.')
      : new ApiError(429, 'rate_limited', 'The AI provider is busy. Please wait a minute and try again.', { retryable: true });
  }
  if (status === 400) return new ApiError(502, 'provider_error', 'The AI provider rejected the request.', { retryable: false });
  return new ApiError(502, 'provider_error', 'The AI provider failed to answer.', { retryable: true });
}
