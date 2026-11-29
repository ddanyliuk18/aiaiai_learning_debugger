# Live AI integration (Phase 2)

Live mode uses the OpenAI **Responses API** with **strict structured outputs**, called only from
the serverless function `api/ai.js`. The browser never talks to OpenAI and never sees the key.
Demo mode (the default) is unchanged and costs nothing.

## What runs where

```
browser (src/)                                    server (api/)
─────────────────────────────────────────         ─────────────────────────────────────────────
workflow.js  ── builds a focused `knowledge` ──▶  _lib/handler.js
             context (app/knowledge.js):           1 method, body size, operation allow-list
             relevant concepts + a few source      2 participant code (PARTICIPANT_CODES)
             passages within a character budget    3 request contract (src/ai/contracts.js)
                                                   4 AI_ENABLED, OPENAI_API_KEY, quota store
providers/remote.js ── POST /api/ai ───────────▶   5 Redis: kill switch, rate limits, token reservation
  X-Participant-Code, timeout, no retries          6 skill prompt (api/_lib/skills/*) → ONE model call
                                                     (store:false, json_schema strict, max_output_tokens)
providers/practiceBank.js (local, no AI)           7 output schema check → guardrails + Source Validator
pdf.js in the browser (vendor/pdfjs)               8 response contract check → usage settled in Redis
  → page text, the PDF itself never uploaded      ◀── { ok, data, meta: { provider:'live', simulated:false,
                                                                          model, promptVersion, usage } }
```

The domain rules in `src/domain` (state machine, dedupe, "no evidence, no gap", question
budget, formal verification) run on every AI result exactly as in demo mode.

## Operations in live mode

| Operation | Skill module | Model call? |
|---|---|---|
| `analyzeMaterial` | `materialAnalyzer.js` | always (once per material) |
| `startDiagnostic` | `diagnosticInterviewer.js` (plan) | own material: yes. Example lecture: **no**, the team's core questions are used |
| `submitDiagnosticAnswer` | `diagnosticInterviewer.js` (answer) | only when interpretation is needed: wrong / "I don't know" / guessed / open answers with a follow-up still allowed, and open answers. Multiple choice is graded by the answer key in code. Skips never call the model |
| `identifyGaps` | `rootCauseDebugger.js` | only if at least one answer shows a problem |
| `generateExplanation`, `generateAlternativeExplanation` | `explanationStrategist.js` | yes, unless every strategy has been used (then a fixed "out of new angles" result) |
| `sendChatMessage` | `learningChat.js` | yes |
| `generatePracticeTask`, `evaluatePracticeAnswer` | none: authored bank in the browser | **never** (AI-generated practice is off, A2 scope cut) |
| `generateFollowUpQuestion`, `extractConcepts` | folded into the operations above | rejected live |
| `checkAccess` | none (handler only) | **never**: confirms the participant code, `AI_ENABLED`, key, Redis, kill switch and request limits; reserves 0 tokens. Used when a code is entered in live mode |

Shared rules: `skills/protocol.js` (the AI Learning Debugger Protocol, untrusted-data handling),
`skills/sourceValidator.js`, `skills/studentState.js`. Every response carries
`meta.promptVersion` (e.g. `ald-protocol-1/explanation-strategist-1`), which is stored with
analyses and explanations.

## Guardrails enforced in code (whatever the model returns)

- **Output shape**: strict JSON schema at OpenAI, validated again on the server; then the
  existing frontend contract. Malformed, incomplete or refused output → `invalid_response`,
  never partial data.
- **Source Validator**: every citation must reference a passage that was actually sent, and the
  quoted phrase must appear in that passage. Otherwise the block is relabelled "Not from your
  material" / "Not verified in your material". Concepts whose pages don't exist are dropped.
  Chat answers are `grounded` only with at least one verified citation. The live model never
  supplies links.
- **Untrusted material**: passages are wrapped in delimiters that the material cannot close
  (they are neutralized), the protocol tells the model to ignore instructions inside data, and
  instruction-like text in uploads is flagged to the student. Model output can't change gap
  status: there is no field for it.
- **Diagnostic**: skipped answers are never sent as evidence; hypotheses need an answer that
  shows a problem; certainty is capped by the amount of evidence ("I don't know" alone → low);
  unknown concepts or answer ids are dropped; one hypothesis per root concept; correct answers
  become notes in code. Budget: 5 core questions, at most 1 follow-up each, 10 turns, no repeats.
- **Explanations**: the strategy is chosen in code, so "explain differently" is always a new
  strategy, never a rephrasing.
- **Chat actions**: gap, concept and topic ids are checked against the student's real state;
  rejected hypotheses are not re-proposed; chat can only propose a low-certainty lead.
- **Formal verification**: AI never writes, sees, grades or approves recheck items, and never
  resolves a gap. Concepts from the student's own material get namespaced ids, so a team item
  for the example lecture can never close them: they show "no team item yet".

## Cost and abuse protection

| Control | Where | Default |
|---|---|---|
| Participant allow-list | `PARTICIPANT_CODES` | empty = nobody |
| Requests per participant per minute / day | Redis | 10 / 250 |
| Tokens per participant per day | Redis | 250 000 |
| Tokens per day / in total for the deployment | Redis | 2 000 000 / 20 000 000 |
| Output tokens per call | code | 2 500–8 000 depending on the skill |
| Source text per request | code + server check | analysis ≤ 64 000 chars once per material; other requests ≤ 16 000 (browser budgets 5 000–12 000) |
| Request body | server | 320 KB analysis, 96 KB otherwise |
| Automatic retries | SDK `maxRetries: 0`, browser none | none |
| Model timeout / function limit | `OPENAI_TIMEOUT_MS`, `vercel.json` | 45 s / 60 s |

Tokens are **reserved** before each call (estimated input + max output) and settled with the
real `usage` afterwards, so parallel requests can't overshoot much. If usage is unknown
(timeout), the reservation is kept. If Redis isn't configured or doesn't respond, live AI
**fails closed** (`503 unavailable`). In-memory counters are allowed only for local
development (`QUOTA_STORE=memory`, ignored on Vercel).

Usage is logged per request as one JSON line without content:
`{"evt":"ai_request","op":"sendChatMessage","status":200,"ms":2400,"pid":"<hash>","in":1830,"out":420}`,
and aggregated per day and operation in Redis (`ald:usage:YYYYMMDD`).

## Setup

1. **Redis (free)**: Vercel → Storage (Marketplace) → *Upstash for Redis* → create and connect
   it to this project. It adds `KV_REST_API_URL` / `KV_REST_API_TOKEN`. (Or create a database
   at upstash.com and set `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`.)
2. **OpenAI**: create a project API key. In the OpenAI dashboard, set a **monthly budget limit**
   for the project: it's the outer safety net.
3. **Vercel env vars** (see `.env.example`): `OPENAI_API_KEY`, `OPENAI_MODEL=gpt-5.4-mini`,
   `PARTICIPANT_CODES`, `AI_ENABLED=true`, optional limits. Then **redeploy**.
4. **Testers** enter their participant code during onboarding (choosing *Internal team testing*
   or *Formal research session*), then press the mode button in the header → **Switch to live AI**
   (remembered in the browser; Settings → AI mode switches back). A link with `?ai=live` does the
   same. In live mode a new code is checked with the server before it is saved; codes can be
   added or changed later in Settings → Participation.

## Switching it off

| How | Effect | Speed |
|---|---|---|
| Upstash console: `SET ald:kill 1` (`DEL ald:kill` to resume) | every live request → `503 ai_disabled` | immediate |
| Vercel env `AI_ENABLED=false` + redeploy | same | ~1 minute |
| Remove codes from `PARTICIPANT_CODES` + redeploy | those testers get `401` | ~1 minute |
| Revoke the key in the OpenAI dashboard | provider calls fail → honest error | immediate |

## Not done yet (next steps)

- **Server persistence** of research data and a **protected** research dashboard (P1 from the
  previous checklist; unchanged).
- **OCR** for scanned PDFs (they're rejected with a clear message).
- **Formal recheck items** for concepts from the student's own material: the team has to author
  them (the bank import accepts only `authoredBy: "team"`).
- **Evaluation** of diagnosis quality against tutor judgements (A2 riskiest assumption #3), and
  few-shot examples from the team in the skill prompts.
- **Streaming** chat replies.
- The example lecture is represented in live mode by the team's slide **summaries** (the PDF
  itself is not in the repository). Adding its extracted text would make answers richer.
