// Cost guard for evaluation runs. Every request to /api/ai from a synthetic student's browser is
// intercepted (Chrome DevTools Fetch domain) and only continues while the budget allows it; after
// that the browser blocks it and the run stops. The server's own participant limits and global
// quotas still apply on top, unchanged.

export const DEFAULT_LIVE_BUDGET = Object.freeze({ maxRequests: 30, maxTokens: 120000, maxTurnsPerDiagnostic: 12, maxEvaluatorCalls: 0, maxEvaluatorTokens: 0 });

export function createBudget({ maxRequests = Infinity, maxTokens = Infinity, maxTurnsPerDiagnostic = 14, maxEvaluatorCalls = 0, maxEvaluatorTokens = 0 } = {}) {
  const used = { requests: 0, blocked: 0, inputTokens: 0, outputTokens: 0, evaluatorCalls: 0, evaluatorTokens: 0 };
  let stopReason = null;
  const tokens = () => used.inputTokens + used.outputTokens;
  return {
    limits: { maxRequests, maxTokens, maxTurnsPerDiagnostic, maxEvaluatorCalls, maxEvaluatorTokens },
    used,
    get exhausted() { return !!stopReason; },
    get stopReason() { return stopReason; },
    /** Called before an app request leaves the browser. False = block it. */
    allowRequest() {
      if (stopReason) { used.blocked++; return false; }
      if (used.requests >= maxRequests) { stopReason = `request budget reached (${maxRequests})`; used.blocked++; return false; }
      if (tokens() >= maxTokens) { stopReason = `token budget reached (${maxTokens})`; used.blocked++; return false; }
      used.requests++;
      return true;
    },
    recordUsage(usage) {
      if (!usage) return;
      used.inputTokens += Number(usage.input) || 0;
      used.outputTokens += Number(usage.output) || 0;
      if (tokens() >= maxTokens && !stopReason) stopReason = `token budget reached (${maxTokens})`;
    },
    /** Evaluator-side LLM calls (student agent, judge) have their own, separate budget. */
    allowEvaluatorCall() {
      if (used.evaluatorCalls >= maxEvaluatorCalls || used.evaluatorTokens >= maxEvaluatorTokens) return false;
      used.evaluatorCalls++;
      return true;
    },
    recordEvaluatorUsage(n) { used.evaluatorTokens += Number(n) || 0; },
    /** Would a scenario with this estimate still fit? Used to skip, not to start and abort. */
    fits(estimate = {}) {
      return used.requests + (estimate.requests || 0) <= maxRequests && tokens() + (estimate.tokens || 0) <= maxTokens;
    },
    stop(reason) { if (!stopReason) stopReason = reason; },
    summary() { return { ...used, totalTokens: tokens(), stopReason }; },
  };
}
