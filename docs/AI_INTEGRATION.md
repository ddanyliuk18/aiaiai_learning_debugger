# Real AI integration: prioritized checklist

The frontend already talks to a provider-agnostic service with validated contracts. Going live
means implementing `api/ai.js` (and siblings) **without changing the UI**. Never call OpenAI from
the browser and never ship keys in client code.

## P0: before any student touches live AI

- [ ] **Access control.** Keep the participant allow-list (`PARTICIPANT_CODES`), or move to signed, per-participant tokens issued by the team. Reject unknown codes with `401 unauthorized`.
- [ ] **Rate limiting and quotas** per participant and globally (e.g. Vercel KV / Upstash): requests per minute, tokens per day, and a monthly spend cap that returns `429 rate_limited`.
- [ ] **OpenAI call** in `api/ai.js` per operation, using **structured outputs** (JSON schema) derived from `src/ai/contracts.js`. Model name from `OPENAI_MODEL`. Add a timeout (≤ 25 s) and at most one retry.
- [ ] **Response validation** with `validateResponse()`. Invalid output returns `invalid_response`, never partial data.
- [ ] **Prompts per skill** from `src/ai/skills.js`. Replace the draft instructions with the team's pedagogical rules and few-shot examples, and keep them server-side.
- [ ] **Domain guardrails stay in code.** The question budget, "no evidence, no gap", dedupe and the state machine already run client-side. Mirror the critical ones on the server once state moves there.
- [ ] **Material pipeline**: PDF upload with a size limit (20 MB), server-side text extraction with page numbers, chunking, then `analyzeMaterial`/`extractConcepts`. Store extracted text, not raw files, and add a retention policy.
- [ ] **Source Validator**: verify each cited page exists and its text supports the claim; otherwise relabel the block as external or drop it.
- [ ] **No silent fallback.** On any failure return an error envelope; the UI already shows it.
- [ ] **Secrets** only in Vercel environment variables (`.env.example`); rotate if ever exposed.

## P1: needed for valid multi-device research

- [ ] **Server persistence** for participants, sessions, gaps, attempts and events (Postgres / Supabase / Neon). Add an `analytics.sink` that POSTs events (with `eventId` for idempotency).
- [ ] **Protected research dashboard** behind real authentication for the team (not a hidden URL or client-side password). Reuse `computeMetrics()` on the server.
- [ ] **Formal recheck bank on the server**, so items are not shipped to the client before they are asked. Researcher review for open items happens there.
- [ ] **Consent text** reviewed by the team; data retention and deletion on request.
- [ ] **Logging and monitoring** without content: operation, latency, status, token usage.

## P2: quality

- [ ] Evaluate the Root Cause Debugger against tutor judgements on real transcripts (A2 riskiest assumption #3). Compare with the Wizard-of-Oz results.
- [ ] Prompt and version tracking (`meta.promptVersion`) recorded with each AI-produced item.
- [ ] Streaming for chat replies.
- [ ] AI-generated practice only if the team lifts the A2 scope cut (`config.practice.allowAIGenerated`).

## Request flow (live)

```
browser ── POST /api/ai {operation, payload} + X-Participant-Code ──▶ api/ai.js
  1 method/body-size/operation allow-list     (done)
  2 validateRequest(operation, payload)        (done)
  3 participant allow-list                     (done)
  4 rate limit + quota                         (TODO P0)
  5 build prompt: skill + studentContext + material chunks
  6 OpenAI structured output, timeout
  7 validateResponse + Source Validator
  8 persist research data (P1)
  ◀── { ok: true, data, meta: { provider: 'live', simulated: false, model, promptVersion } }
```
