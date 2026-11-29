# AI Learning Debugger: MVP

**Find out why you're stuck, not just what you got wrong.**

AI Learning Debugger is an adaptive learning diagnostic for university students in quantitative
courses. It treats a misunderstanding the way an engineer treats a bug:

**Observe** (short diagnostic) → **Investigate** (clarifying follow-ups) → **Hypothesize** (suspected
root cause, with evidence) → **Confirm** (the student decides) → **Fix** (targeted explanation
grounded in their slides) → **Verify** (practice, then a formal recheck written by the team).

The student works with a small pixel-art companion (a "debug moth") in a cozy study corner. The
game-like elements reflect only real state and never reward answers, confirmations or ratings.

> Status: **MVP for internal testing**. Two modes:
> - **Demo** (default, free): the AI is *simulated* with team-prepared content for Lecture 2 of
>   *Probability Theory for CS* (KSE). Everything simulated is labelled in the UI.
> - **Live AI**: OpenAI (Responses API, structured outputs) through the server endpoint
>   `api/ai.js`, for invited participant codes only, with durable rate limits and quotas.
>   Students can upload their own PDFs or paste text. See [docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md).

The original teammate prototype is kept unchanged at [`prototype2.html`](prototype2.html).

---

## Quick start

Requirements: Node.js ≥ 20. Run `npm install` once (one runtime dependency: the official
`openai` SDK, used only by the server function; pdf.js is vendored in `vendor/pdfjs/`).

```bash
npm start          # http://localhost:5173  (static server + /api functions, reads .env.local)
npm test           # 79 unit/integration tests (node:test), incl. live mode with a fake OpenAI client
npm run qa         # headless-browser journey: 36 checks + screenshots in qa-artifacts/
npm run eval       # synthetic students (5 personas, 13 scenarios) → eval-results/ (docs/SYNTHETIC_EVALUATION.md)
```

To try live AI locally: copy `.env.example` to `.env.local`, fill in `OPENAI_API_KEY`, set
`AI_ENABLED=true`, `PARTICIPANT_CODES=T5-DEV01`, `QUOTA_STORE=memory`, run `npm start` and open
`http://localhost:5173`, enter code `T5-DEV01` and switch to **Live AI** with the mode button in
the header.

`npm run qa` needs Chrome or Edge installed (`CHROME=/path/to/browser` to override).

### First run

1. Open the app. Onboarding asks for an optional **participant code** (e.g. `T5-K7Q2`). Without
   one, activity is recorded as *demo* data and excluded from study metrics.
2. Open the **Example project** and investigate *Geometric probability & randomized testing*.
3. Answer, confirm or reject the suspected gaps, read the explanation, try practice, and take
   the team recheck.
4. Wrap up the topic and (optionally) answer the post-session research questions.

Researchers: open **Research view** (footer link, `#/research`).

## Deploying to Vercel

The app is static ES modules with no build step, plus one serverless function in `api/`.

1. Import the repository in Vercel. Framework preset: **Other**. Leave the build command empty;
   the output directory is the repository root. Vercel installs the `openai` dependency for
   the function automatically.
2. Deploy. The app runs in demo mode with **no environment variables**.
3. Security headers (strict CSP, `nosniff`, no framing, `no-referrer`) come from
   [`vercel.json`](vercel.json). `prototype2.html` is excluded from the CSP because it loads
   Google Fonts and inline scripts.
4. Share the deployment URL and hand out participant codes.

**Live AI**: connect a free Upstash Redis (Vercel Marketplace), set the server-side variables
from [`.env.example`](.env.example) in Vercel (never in client code), redeploy, and switch to
**Live AI** with the mode button in the header (or open the app with `?ai=live`). Step by step, plus how to switch it off instantly:
[docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md). If anything is missing, `/api/ai` answers
with an honest error and the UI shows it. It **never** falls back to simulated answers.

### Switching modes

| How | Effect |
|---|---|
| default | Demo mode: simulated AI, no key required |
| Mode button in the header (“Switch”), or Settings → AI mode | Switches between demo and live AI (remembered in this browser; the page reloads, progress stays) |
| `?ai=live` / `?ai=mock` in the URL | Same, for links sent to testers (remembered; the switch removes the parameter so an old link can’t override a later choice) |
| `?mockError=generateExplanation` (any operation name) | Demo mode with one operation forced to fail, to test error states |

## Repository layout

```
index.html               entry point (no build)
styles/main.css          visual system (light "paper" and dark "night" themes)
assets/favicon.svg
src/
  main.js                bootstrap: storage, config, AI provider, analytics, workflow, UI
  config.js              all tunables (question caps, practice policy, upload limits…)
  core/                  storage (localStorage + memory fallback), ids
  domain/                pure product rules: gaps (state machine, dedupe), diagnostic,
                         topics (completion rule), verification (practice vs formal),
                         student state
  app/workflow.js        orchestrates AI ↔ domain ↔ persistence ↔ analytics (DOM-free)
  ai/                    contracts (schemas), service (validation + errors), skills registry,
                         providers/mock.js (demo), providers/remote.js (server only)
  analytics/             event tracking, A3 metric calculations, CSV/JSON export
  companion/             sprite (pixel moth), study-corner scene, preferences and lines
  content/               Lecture 2 demo content + team-authored formal recheck bank
  ui/                    safe DOM builder, pixel font, icons, components, screens/
api/ai.js                live AI endpoint (Vercel function)
api/_lib/                handler (checks, quota, model call), OpenAI wrapper, Redis quotas,
  skills/                prompt modules: protocol, material analyzer, diagnostic interviewer,
                         root cause debugger, explanation strategist, chat, source validator,
                         student state
src/app/knowledge.js     focused context for live requests (concepts + a few passages)
src/materials/pdfText.js page-aware PDF text extraction in the browser (pdf.js)
vendor/pdfjs/            pdf.js browser build (Apache-2.0), see `npm run vendor:pdfjs`
scripts/                 serve.mjs (local server), qa-browser.mjs (browser QA), vendor-pdfjs.mjs
tests/                   node:test suites
docs/                    architecture, research & metrics, requirement mapping, AI
                         integration checklist, testing
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): layers, state, AI contracts, skills, security
- [docs/RESEARCH_AND_METRICS.md](docs/RESEARCH_AND_METRICS.md): A3 cards → events → formulas, operational definitions to confirm, research workflow
- [docs/REQUIREMENTS_MAPPING.md](docs/REQUIREMENTS_MAPPING.md): requirement → implementation, conflicts and decisions, limitations and assumptions
- [docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md): live AI: request flow, guardrails, cost limits, setup, kill switch
- [docs/TESTING.md](docs/TESTING.md): automated coverage and the manual test script

## Key limitations (short version)

- Demo mode: the AI is simulated; only the example lecture can be diagnosed, and uploaded material is marked "not analyzed".
- Live mode: AI output can be wrong (it's labelled and its page references are verified). Gaps in a student's own material can't be formally closed until the team writes recheck questions for them. Scanned PDFs (images only) are not supported. Material and answers are sent to OpenAI; students are told so.
- Data lives in the browser (localStorage). Cross-device research needs participant exports (Settings → *Download my data*) or the future server persistence.
- The Research view is a local developer tool with **no access control**. Don't keep real participant data in it on shared devices.
- Practice questions and follow-up probes were drafted for the demo and need team review. The formal recheck items are the team's own (from the prototype).

Full list: [docs/REQUIREMENTS_MAPPING.md#limitations-and-assumptions](docs/REQUIREMENTS_MAPPING.md#limitations-and-assumptions).
