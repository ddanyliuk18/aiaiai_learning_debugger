// Error type for the live AI endpoint. `status` is the HTTP status, `code` is what the browser
// maps to a user-facing message (see src/ai/service.js#describeAIError).

export class ApiError extends Error {
  constructor(status, code, message, { retryable = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export const invalidResponse = (why) => new ApiError(502, 'invalid_response', `The AI returned a response we could not use (${why}).`, { retryable: true });
