// Live provider: talks ONLY to our own server-side endpoint (/api/ai), never to OpenAI from the
// browser. API keys live on the server. Failures are surfaced as errors; there is no silent
// fallback to simulated results.

import { AIServiceError } from '../service.js';

export function createRemoteProvider({ config, getParticipantCode, fetchImpl = globalThis.fetch }) {
  return {
    describe: () => ({ kind: 'live', label: 'Live AI (server)', simulated: false }),
    async invoke(operation, payload) {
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
        const map = { 401: 'unauthorized', 403: 'unauthorized', 429: 'rate_limited', 501: 'not_configured', 503: 'not_configured' };
        const known = ['unsupported_in_demo', 'not_configured', 'rate_limited', 'unauthorized', 'invalid_request'];
        throw new AIServiceError(known.includes(code) ? code : (map[res.status] || 'provider_error'), body?.error?.message || `AI service error (HTTP ${res.status}).`, { retryable: res.status >= 500 || res.status === 429 });
      }
      return { data: body.data, meta: { provider: 'live', simulated: false, ...(body.meta || {}) } };
    },
  };
}
