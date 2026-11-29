# AI Learning Debugger: MVP

**Find out why you're stuck, not just what you got wrong.**

AI Learning Debugger is an adaptive learning diagnostic for university students in quantitative
courses. It treats a misunderstanding the way an engineer treats a bug:

**Observe** (short diagnostic) → **Investigate** (clarifying follow-ups) → **Hypothesize** (suspected
root cause, with evidence) → **Confirm** (the student decides) → **Fix** (targeted explanation
grounded in their slides) → **Verify** (practice, then a formal recheck written by the team).

The student works with a small pixel-art companion (a "debug moth") in a cozy study corner. The
game-like elements reflect only real state and never reward answers, confirmations or ratings.

> Status: **frontend MVP in demo mode**. The AI is *simulated* with team-prepared content for
> Lecture 2 of *Probability Theory for CS* (KSE). Everything simulated is labelled in the UI.
> The live OpenAI backend is scaffolded (`api/ai.js`) but not connected yet.

The original teammate prototype is kept unchanged at [`prototype2.html`](prototype2.html).

---

## Quick start

Requirements: Node.js ≥ 20. There are no npm dependencies.

```bash
npm start          # http://localhost:5173  (static server + /api functions)
npm test           # 32 unit/integration tests (node:test)
npm run qa         # headless-browser journey: 21 checks + screenshots in qa-artifacts/
```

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
   the output directory is the repository root.
2. Deploy. The app runs in demo mode with **no environment variables**.
3. Security headers (strict CSP, `nosniff`, no framing, `no-referrer`) come from
   [`vercel.json`](vercel.json). `prototype2.html` is excluded from the CSP because it loads
   Google Fonts and inline scripts.
4. Share the deployment URL and hand out participant codes.

Live AI later: set the server-side variables from [`.env.example`](.env.example) in Vercel
(never in client code) and follow [docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md). Until
`AI_LIVE_ENABLED=true` and the implementation are in place, `/api/ai` answers `501` and the
UI shows an honest error. It **never** falls back to simulated answers.

### Switching modes

| How | Effect |
|---|---|
| default | Demo mode: simulated AI, no key required |
| `?ai=live` in the URL, or Settings → Developer options | Live mode: calls `/api/ai` |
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
api/ai.js                serverless endpoint scaffold (validation, access check, 501)
scripts/                 serve.mjs (local server), qa-browser.mjs (browser QA)
tests/                   node:test suites
docs/                    architecture, research & metrics, requirement mapping, AI
                         integration checklist, testing
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): layers, state, AI contracts, skills, security
- [docs/RESEARCH_AND_METRICS.md](docs/RESEARCH_AND_METRICS.md): A3 cards → events → formulas, operational definitions to confirm, research workflow
- [docs/REQUIREMENTS_MAPPING.md](docs/REQUIREMENTS_MAPPING.md): requirement → implementation, conflicts and decisions, limitations and assumptions
- [docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md): prioritized checklist for the real OpenAI integration
- [docs/TESTING.md](docs/TESTING.md): automated coverage and the manual test script

## Key limitations (short version)

- The AI is simulated. Only the example lecture can be diagnosed; uploaded material is stored as metadata and explicitly marked "not analyzed".
- Data lives in the browser (localStorage). Cross-device research needs participant exports (Settings → *Download my data*) or the future server persistence.
- The Research view is a local developer tool with **no access control**. Don't keep real participant data in it on shared devices.
- Practice questions and follow-up probes were drafted for the demo and need team review. The formal recheck items are the team's own (from the prototype).

Full list: [docs/REQUIREMENTS_MAPPING.md#limitations-and-assumptions](docs/REQUIREMENTS_MAPPING.md#limitations-and-assumptions).
