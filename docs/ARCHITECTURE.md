# Architecture

Vanilla ES modules, no framework, no build. The browser code has no npm dependencies (pdf.js
is vendored); the server function uses the official `openai` SDK. The product rules live in
plain functions that run in Node tests, and the UI is a thin layer on top. Live AI is described
in [AI_INTEGRATION.md](AI_INTEGRATION.md).

```
 UI screens (src/ui/screens)          ← render state, collect input, no business rules
        │ calls
 Workflow (src/app/workflow.js)       ← one method per user action
        │ uses
 ┌──────┼───────────────┬──────────────────┬───────────────┐
 Domain rules        AI service          Analytics         Persistence
 (src/domain)        (src/ai)            (src/analytics)   (src/core/storage)
 gap state machine   contracts+validation track/dedupe      localStorage + memory
 dedupe/guardrails   providers: mock |   A3 metrics         fallback
 completion rule     remote (server)     export
 verification
```

## Layers

| Concern | Where | Notes |
|---|---|---|
| Presentation | `src/ui/` | `h()` builds DOM nodes; strings are always text nodes. No `innerHTML` anywhere. |
| Application state | `src/domain/model.js` (`emptyState`) | One JSON object, persisted under `ald:v1:state`. Schema-versioned; corrupt data is reset with a notice. |
| Learning workflow | `src/app/workflow.js` | DOM-free, so the whole journey is tested in `tests/journey-metrics.test.js`. |
| Knowledge gap model | `src/domain/gaps.js` | Structured entity, validated transitions, dedupe, guardrails. |
| Diagnostic logic | `src/domain/diagnostic.js` + AI | The AI chooses questions; the domain records them and enforces the budget. |
| Research verification | `src/domain/verification.js` | Practice and formal recheck are separate tracks. |
| AI communication | `src/ai/` | Single service, two providers, contracts. |
| Analytics | `src/analytics/` | Event catalog, dedupe, privacy filter, A3 formulas, export. |
| Companion | `src/companion/` | Sprite grids rendered to SVG, scene, local preferences. |
| Configuration | `src/config.js` | All tunables plus developer overrides. |

## Knowledge gap entity

```js
{
  id, projectId, topicIds[], conceptId /* ROOT cause concept */, symptomConceptIds[],
  misconceptionId, cause /* taxonomy below */, statement, certainty: 'low'|'medium'|'high',
  evidence: [{ answerId, questionId, observation }], sources: [SourceRef],
  alternativeHypotheses[], origin: 'diagnostic'|'chat'|'student_raised',
  status, history: [{ at, from, to, actor, reason }], relatedGapIds[],
  reviewedAt, rejectionReason, formalPassedAt, practicePassedAt, resolvedAt, resolution
}
```

Cause taxonomy: `missing_prerequisite`, `conceptual_misconception`, `procedural_mistake`,
`misunderstood_terminology`, `incorrect_mental_model`, `careless_mistake` (reported as a *slip*,
not a gap), `insufficient_evidence`.

### State machine

```
suspected ──confirm──▶ confirmed ──explanation viewed──▶ under_investigation ◀──┐
    │                    │  ▲                              │        ▲           │
  reject              reject│ change of mind      practice/self-report │ practice fail /
    ▼                    ▼  │                              ▼        │ formal fail / unclear
 rejected ───────────────────┘                    ready_for_verification
                                                           │
                         formal team recheck PASSED + student confirms
                                                           ▼
                                                        resolved
```

Anything else throws `InvalidTransitionError`. Only a passed **team-authored** recheck plus the
student's confirmation reaches `resolved`.

### Guardrails enforced in code (regardless of AI output)

1. Hypotheses need evidence from an *answered* question. Skipped questions never create gaps.
2. One active gap per root concept per project: new evidence is merged.
3. Rejected or resolved gaps are never silently reopened. New evidence creates a linked new gap.
4. Careless mistakes become slips. The student can "look into it anyway", which creates a `student_raised` gap that is excluded from the tutor-accuracy metrics.
5. Question budget: at most `maxCoreQuestions` (5) core questions and `maxFollowUpsPerCore` (1) follow-ups each, and no question is repeated.
6. If an AI call fails while answering, the answer is rolled back so the student can retry.

## AI contracts

All operations go through `createAIService()` (`src/ai/service.js`), which validates the
request, calls the provider, validates the response (`src/ai/contracts.js`), and normalizes
errors into `AIServiceError` codes: `unsupported_in_demo`, `not_configured`, `network`,
`timeout`, `invalid_request`, `invalid_response`, `provider_error`, `rate_limited`,
`unauthorized`.

| Operation | Skill | Request (abridged) | Response |
|---|---|---|---|
| `analyzeMaterial` | Material Analyzer | `{ material: {id, kind, title} }` | `{ materialId, status, note, concepts: ExtractedConcept[] }` |
| `extractConcepts` | Material Analyzer | `{ materialId }` | `{ concepts }` |
| `startDiagnostic` | Diagnostic Interviewer | `{ topicId, studentContext }` | `{ coreQuestionIds, first: NextStep }` |
| `submitDiagnosticAnswer` | Diagnostic Interviewer | `{ topicId, coreQuestionIds, askedQuestionIds, question, answer, followUpBudget }` | `{ evaluation: AnswerEvaluation, next: NextStep }` |
| `generateFollowUpQuestion` | Diagnostic Interviewer | `{ topicId, parentQuestionId, trigger }` | `{ next }` |
| `identifyGaps` | Root Cause Debugger | `{ topicId, answers[], studentContext }` | `{ hypotheses: GapHypothesis[] }` |
| `generateExplanation` | Explanation Strategist | `{ gap, strategy?, previousStrategies, studentContext }` | `Explanation` |
| `generateAlternativeExplanation` | Explanation Strategist | `{ gap, previousStrategies, request }` | `Explanation` |
| `generatePracticeTask` | Practice Evaluator | `{ gap, triedTaskIds }` | `{ task: PracticeTask \| null, reason }` |
| `evaluatePracticeAnswer` | Practice Evaluator | `{ taskId, choiceId }` | `{ taskId, correct, correctChoiceId, feedback }` |
| `sendChatMessage` | Explanation Strategist | `{ projectId, isExampleProject, message, recent[], studentContext }` | `{ text, grounded, sources, externalNote, actions: ChatAction[] }` |

Key shapes (full definitions in `contracts.js`):

- `SourceRef = { kind: 'material'|'external', materialId?, page?, label }`. External knowledge is always labelled.
- `DiagnosticQuestion` never contains the answer key. Practice tasks are delivered without it too.
- `AnswerEvaluation.assessedBy: 'answer_key'|'keyword_rubric'|'model'|'none'` makes visible how each answer was judged.
- `GapHypothesis = { type: 'gap'|'slip'|'note', conceptId, symptomConceptId, misconceptionId, cause, statement, certainty, evidence[], sources[] }`.
- `Explanation = { strategy, title, focus, blocks (1–4, each with a SourceRef), diagram, prerequisite, furtherReading, availableStrategies, exhausted }`.
- `ChatAction.type: open_gap | propose_gap | clarify | start_topic | recommend_verification | open_builder`. These structured actions let the chat drive the workflow.

The response envelope from the live server is `{ ok: true, data, meta }` or
`{ ok: false, error: { code, message } }`.

### Providers

- **Mock** (`providers/mock.js`): deterministic rules over `src/content/lecture2.js`. Every response carries `meta.simulated = true`. It refuses to analyze unknown material (`unsupported_in_demo`) rather than pretend. Latency is simulated so loading states are exercised.
- **Remote** (`providers/remote.js`): `POST /api/ai` with an `X-Participant-Code` header and a timeout. It never calls OpenAI from the browser, never retries by itself and never falls back to mock data. Practice operations are served locally from the authored bank (`providers/practiceBank.js`), never by a model.
- In live mode the workflow adds an optional `knowledge` context to requests (`src/app/knowledge.js`): the relevant concepts, a few source passages within a character budget, and for diagnostics the question bank with answer keys. All of it is validated by the shared contracts on both sides.

## Specialized AI skills

`src/ai/skills.js` defines the seven responsibilities (Material Analyzer, Diagnostic
Interviewer, Root Cause Debugger, Explanation Strategist, Practice Evaluator, Source Validator,
Student State Manager): their operations, draft instructions, output schemas, slots for
few-shot examples, and the guardrails enforced in code. They are prompt modules for one shared
model, not separate agents. The Student State Manager is already implemented deterministically
(`src/domain/studentState.js`), and the Source Validator is a server-side post-processing step.

## Persistence

| Key (`ald:v1:` prefix) | Contents |
|---|---|
| `state` | projects, materials (metadata), topics, diagnostics, gaps, explanations, practice/formal attempts, formal bank, chats, surveys, ratings |
| `events`, `eventKeys` | analytics events and dedupe keys |
| `participant`, `session`, `sessionCount` | pseudonymous participant and session tracking |
| `companion`, `prefs`, `devConfig`, `manualResearch` | preferences and research imports |

Uploaded PDFs are **not stored**, only their name and size. In demo mode pasted text is stored
only if the student ticks "keep a copy". In live mode the **extracted text** of each material
(PDF pages or parts of pasted text) is kept in the browser so answers can cite and show it.
Settings → *Reset demo data* clears everything.

Server persistence is not implemented. The participant export (Settings → *Download my
data*) and the Research view import bridge the gap during testing.

## Security

- No `innerHTML`; user input and AI output are always text nodes. QA checks an `<img onerror>` payload.
- Strict CSP (`script-src 'self'`, `style-src 'self'`, no inline scripts or styles; dynamic styles use the CSSOM).
- CSV export escapes formula injection (`=`, `+`, `-`, `@`).
- No secrets in the client. `api/ai.js` reads keys from server environment variables only, checks an allow-list of participant codes, validates requests and caps body size.
- Analytics drops free-text properties (`text`, `message`, `reasoning`, `content`, …) by construction.
