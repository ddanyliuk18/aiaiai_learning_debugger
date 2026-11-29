// Centralized AI service. UI and workflow code only talk to this object.
// It validates requests, calls the configured provider, validates responses and normalizes
// errors. It NEVER falls back from the live provider to simulated results.

import { OPERATIONS, validateRequest, validateResponse } from './contracts.js';

export class AIServiceError extends Error {
  /**
   * @param {'unsupported_in_demo'|'not_configured'|'network'|'timeout'|'invalid_request'|'invalid_response'|'provider_error'|'rate_limited'|'unauthorized'|'quota_exceeded'|'ai_disabled'|'unavailable'} code
   */
  constructor(code, message, { retryable = false, details = null } = {}) {
    super(message);
    this.name = 'AIServiceError';
    this.code = code;
    this.retryable = retryable;
    this.details = details;
  }
}

export function createAIService({ provider }) {
  async function call(operation, payload) {
    const reqErrors = validateRequest(operation, payload);
    if (reqErrors.length) throw new AIServiceError('invalid_request', `Invalid ${operation} request`, { details: reqErrors });
    let res;
    try {
      res = await provider.invoke(operation, payload);
    } catch (err) {
      if (err instanceof AIServiceError) throw err;
      throw new AIServiceError('provider_error', err?.message || 'AI provider failed', { retryable: true });
    }
    const resErrors = validateResponse(operation, res?.data);
    if (resErrors.length) {
      console.warn(`[ai] ${operation} returned an invalid response`, resErrors);
      throw new AIServiceError('invalid_response', 'The AI returned a response we could not use.', { retryable: true, details: resErrors });
    }
    return { data: res.data, meta: { ...res.meta, operation } };
  }

  const api = { provider: provider.describe() };
  for (const op of Object.keys(OPERATIONS)) api[op] = (payload) => call(op, payload);
  // Live only: is this participant code accepted by the server? (no model call)
  api.checkAccess = provider.checkAccess
    ? async (code) => {
      try { return await provider.checkAccess(code); } catch (err) {
        if (err instanceof AIServiceError) throw err;
        throw new AIServiceError('provider_error', err?.message || 'Access check failed', { retryable: true });
      }
    }
    : null;
  return api;
}

export function describeAIError(err) {
  if (!(err instanceof AIServiceError)) return { title: 'Something went wrong', body: 'An unexpected error occurred. Your progress is saved.', retryable: true };
  switch (err.code) {
    case 'unsupported_in_demo':
      return { title: 'Not available in demo mode', body: err.message, retryable: false };
    case 'not_configured':
      return { title: 'Live AI is not connected', body: err.message, retryable: false };
    case 'timeout':
      return { title: 'The AI took too long', body: 'Nothing was lost. You can try again.', retryable: true };
    case 'network':
      return { title: 'No connection to the AI service', body: 'Check your connection and try again. Your progress is saved.', retryable: true };
    case 'rate_limited':
      return { title: 'Too many requests', body: err.message || 'Please wait a minute and try again.', retryable: true };
    case 'quota_exceeded':
      return { title: 'AI usage limit reached', body: err.message || 'The AI usage limit has been reached. Your progress is saved.', retryable: false };
    case 'ai_disabled':
      return { title: 'Live AI is switched off', body: err.message || 'The team has paused live AI. Demo mode still works: switch with the mode button at the top of the page.', retryable: false };
    case 'unavailable':
      return { title: 'Live AI is unavailable', body: err.message || 'The AI service can’t be used right now. Your progress is saved.', retryable: true };
    case 'unauthorized':
      return { title: 'Access code not accepted', body: `${err.message || 'Your participant code was not accepted by the server.'} You can check or change your code in Settings → Participation.`, retryable: false };
    case 'invalid_request':
      return { title: 'This request couldn’t be sent to the AI', body: err.message || 'Something in the request was not accepted.', retryable: false };
    case 'invalid_response':
      return { title: 'The AI answer could not be used', body: 'We received a malformed answer and did not show it. Try again.', retryable: true };
    default:
      return { title: 'The AI request failed', body: err.message || 'Try again in a moment.', retryable: err.retryable };
  }
}
