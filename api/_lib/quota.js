// Durable rate limits and usage quotas for the live AI endpoint.
//
// Production uses Upstash Redis over its REST API (free tier is enough; available from the
// Vercel Marketplace, which sets KV_REST_API_URL / KV_REST_API_TOKEN automatically).
// There is deliberately NO in-memory fallback in production: serverless instances don't share
// memory, so such counters would not be enforceable. If the store is missing or failing, the
// endpoint fails closed.
//
// Limits (all overridable through environment variables, see .env.example):
//   per participant: requests per minute, requests per day, tokens per day
//   global: tokens per day, tokens in total (a hard spend ceiling for the project)
// Tokens are reserved before the model call (estimate = input estimate + max output tokens) and
// settled afterwards with the real usage, so concurrent requests cannot overshoot by much.

import { createHash } from 'node:crypto';
import { ApiError } from './errors.js';

const PREFIX = 'ald:';

export function quotaLimits(env) {
  const n = (k, d) => { const v = Number.parseInt(env[k], 10); return Number.isFinite(v) && v >= 0 ? v : d; };
  return {
    perMinute: n('RATE_LIMIT_PER_MINUTE', 10),
    perDay: n('RATE_LIMIT_PER_DAY', 250),
    participantDailyTokens: n('PARTICIPANT_DAILY_TOKENS', 250000),
    globalDailyTokens: n('GLOBAL_DAILY_TOKENS', 2000000),
    globalTotalTokens: n('GLOBAL_TOTAL_TOKENS', 20000000),
  };
}

/** Pseudonymous id for counters and logs: participant codes are never stored in clear text. */
export function participantKey(code, salt = '') {
  return createHash('sha256').update(`${salt}|${code}`).digest('hex').slice(0, 16);
}

function stamp(now) {
  const iso = now.toISOString();
  return { day: iso.slice(0, 10).replace(/-/g, ''), minute: iso.slice(0, 16).replace(/[-:T]/g, '') };
}

/** Upstash Redis REST client (pipeline endpoint). */
export function createUpstashStore({ url, token, fetchImpl = globalThis.fetch, timeoutMs = 4000 }) {
  const base = url.replace(/\/+$/, '');
  async function pipeline(commands) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(`${base}/pipeline`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(commands),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`quota store HTTP ${res.status}`);
      const out = await res.json();
      if (!Array.isArray(out) || out.some((r) => r?.error)) throw new Error('quota store command failed');
      return out.map((r) => r.result);
    } finally { clearTimeout(t); }
  }
  return { kind: 'upstash', pipeline };
}

/**
 * In-memory store with the same interface. ONLY for automated tests and local development
 * (QUOTA_STORE=memory outside Vercel). It is not enforceable across serverless instances.
 */
export function createMemoryStore() {
  const data = new Map();
  const get = (k) => data.get(k) ?? null;
  return {
    kind: 'memory',
    data,
    async pipeline(commands) {
      return commands.map(([cmd, key, ...args]) => {
        switch (cmd) {
          case 'GET': return get(key);
          case 'SET': data.set(key, String(args[0])); return 'OK';
          case 'DEL': data.delete(key); return 1;
          case 'INCR': { const v = Number(get(key) || 0) + 1; data.set(key, String(v)); return v; }
          case 'INCRBY': { const v = Number(get(key) || 0) + Number(args[0]); data.set(key, String(v)); return v; }
          case 'DECRBY': { const v = Number(get(key) || 0) - Number(args[0]); data.set(key, String(v)); return v; }
          case 'EXPIRE': return 1;
          case 'HINCRBY': { const m = data.get(key) || {}; m[args[0]] = (m[args[0]] || 0) + Number(args[1]); data.set(key, m); return m[args[0]]; }
          default: throw new Error(`memory store: unsupported ${cmd}`);
        }
      });
    },
  };
}

/** Chooses the store from the environment. Returns null when none is configured (fail closed). */
export function storeFromEnv(env, fetchImpl) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  if (url && token) return createUpstashStore({ url, token, fetchImpl });
  if (env.QUOTA_STORE === 'memory' && !env.VERCEL) return createMemoryStore(); // local development only
  return null;
}

/**
 * Counter namespace. QUOTA_PREFIX lets environments that share one Redis database (e.g. Vercel
 * Preview and Production) keep separate request and token counters. The kill switch `ald:kill`
 * is always global, so one SET stops every environment.
 */
export function quotaPrefix(env) {
  const p = String(env.QUOTA_PREFIX || '').trim().toLowerCase();
  return /^[a-z0-9-]{1,24}$/.test(p) ? `ald:${p}:` : PREFIX;
}

export function createQuota({ store, limits, now = () => new Date(), prefix = PREFIX }) {
  const unavailable = () => new ApiError(503, 'unavailable', 'Usage limits can’t be checked right now, so live AI is paused. Try again later.', { retryable: true });

  async function run(commands) {
    try { return await store.pipeline(commands); } catch { throw unavailable(); }
  }

  /** Checks the kill switch and limits, and reserves `estimate` tokens. */
  async function reserve({ pid, estimate }) {
    const { day, minute } = stamp(now());
    const k = {
      kill: `${PREFIX}kill`, // global on purpose
      minute: `${prefix}rl:m:${pid}:${minute}`,
      day: `${prefix}rl:d:${pid}:${day}`,
      pTok: `${prefix}tok:p:${pid}:${day}`,
      gTok: `${prefix}tok:g:${day}`,
      total: `${prefix}tok:total`,
    };
    const r = await run([
      ['GET', k.kill],
      ['INCR', k.minute], ['EXPIRE', k.minute, 120],
      ['INCR', k.day], ['EXPIRE', k.day, 172800],
      ['INCRBY', k.pTok, estimate], ['EXPIRE', k.pTok, 172800],
      ['INCRBY', k.gTok, estimate], ['EXPIRE', k.gTok, 172800],
      ['INCRBY', k.total, estimate],
    ]);
    const [kill, perMinute, , perDay, , pTok, , gTok, , total] = r.map((x) => (x == null ? x : (Number.isNaN(Number(x)) ? x : Number(x))));
    const refund = () => run([['DECRBY', k.pTok, estimate], ['DECRBY', k.gTok, estimate], ['DECRBY', k.total, estimate]]).catch(() => {});

    if (String(kill) === '1') { await refund(); throw new ApiError(503, 'ai_disabled', 'Live AI is switched off by the team right now. Demo mode still works.'); }
    if (perMinute > limits.perMinute) { await refund(); throw new ApiError(429, 'rate_limited', 'Too many requests in a minute. Please wait a moment and try again.', { retryable: true }); }
    if (perDay > limits.perDay) { await refund(); throw new ApiError(429, 'quota_exceeded', 'You’ve reached today’s limit for AI requests. It resets tomorrow (UTC).'); }
    if (pTok > limits.participantDailyTokens) { await refund(); throw new ApiError(429, 'quota_exceeded', 'You’ve reached today’s AI usage limit. It resets tomorrow (UTC).'); }
    if (gTok > limits.globalDailyTokens) { await refund(); throw new ApiError(503, 'quota_exceeded', 'The study’s AI budget for today is used up. Please try again tomorrow.'); }
    if (total > limits.globalTotalTokens) { await refund(); throw new ApiError(503, 'quota_exceeded', 'The study’s total AI budget is used up. The team has to raise the limit.'); }
    return { keys: k, estimate, day };
  }

  /** Replaces the reservation with the real usage and records per-operation counters. */
  async function settle(reservation, { operation, usage, ok }) {
    const { keys, estimate, day } = reservation;
    const actual = usage ? usage.total : null;
    const cmds = [];
    if (actual != null) {
      const diff = actual - estimate;
      if (diff !== 0) for (const key of [keys.pTok, keys.gTok, keys.total]) cmds.push(diff > 0 ? ['INCRBY', key, diff] : ['DECRBY', key, -diff]);
      const h = `${prefix}usage:${day}`;
      cmds.push(['HINCRBY', h, `${operation}:requests`, 1], ['HINCRBY', h, `${operation}:input`, usage.input], ['HINCRBY', h, `${operation}:output`, usage.output]);
      if (!ok) cmds.push(['HINCRBY', h, `${operation}:failed`, 1]);
      cmds.push(['EXPIRE', h, 60 * 60 * 24 * 90]);
    }
    // Without usage numbers (e.g. timeout) the reservation is kept: conservative on purpose.
    if (cmds.length) await run(cmds).catch(() => {});
  }

  /** Releases a reservation when the model was never called. */
  async function release(reservation) {
    const { keys, estimate } = reservation;
    await run([['DECRBY', keys.pTok, estimate], ['DECRBY', keys.gTok, estimate], ['DECRBY', keys.total, estimate]]).catch(() => {});
  }

  return { reserve, settle, release };
}
