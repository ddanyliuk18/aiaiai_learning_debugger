// Live provider: talks ONLY to our own server-side endpoint (/api/ai), never to OpenAI from the
// browser. API keys live on the server. Failures are surfaced as errors; there is no silent
// fallback to simulated results, and no automatic retry (the student retries explicitly).
// Practice tasks are not an AI operation: they come from the authored bank (`local`).

import { AIServiceError } from '../service.js';
import { PRACTICE_OPERATIONS } from './practiceBank.js';

const KNOWN_CODES = ['unsupported_in_demo', 'not_configured', 'rate_limited', 'unauthorized', 'invalid_request', 'invalid_response', 'timeout', 'quota_exceeded', 'ai_disabled', 'unavailable'];

export function createRemoteProvider({ config, getParticipantCode, fetchImpl = globalThis.fetch, local = null }) {
  return {
    describe: () => ({ kind: 'live', label: 'Live AI (server)', simulated: false }),
    async invoke(operation, payload) {
      if (local && PRACTICE_OPERATIONS.includes(operation)) {
        return { data: local[operation](payload), meta: { provider: 'authored_bank', simulated: false } };
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.liveTimeoutMs);
      let res;
      try {
        res = await fetchImpl(config.liveEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Participant-Code': getParticipantCode() || '' },
          body: JSON.stringify({ operation, payload }),
          signal: controller.signal,
        });
      } catch (err) {
        if (err?.name === 'AbortError') throw new AIServiceError('timeout', 'The AI request timed out.', { retryable: true });
        throw new AIServiceError('network', 'Could not reach the AI service.', { retryable: true });
      } finally {
        clearTimeout(timer);
      }
      let body = null;
      try { body = await res.json(); } catch { /* non-JSON */ }
      if (!res.ok || !body?.ok) {
        const code = body?.error?.code;
        const map = { 401: 'unauthorized', 403: 'unauthorized', 413: 'invalid_request', 429: 'rate_limited', 501: 'not_configured', 503: 'unavailable', 504: 'timeout' };
        const finalCode = KNOWN_CODES.includes(code) ? code : (map[res.status] || 'provider_error');
        const retryable = typeof body?.error?.retryable === 'boolean' ? body.error.retryable : (res.status >= 500 || res.status === 429);
        throw new AIServiceError(finalCode, body?.error?.message || `AI service error (HTTP ${res.status}).`, { retryable });
      }
      return { data: body.data, meta: { provider: 'live', simulated: false, ...(body.meta || {}) } };
    },
  };
}
