# Requirements → implementation

Sources: **Team5_A1.pdf** (interviews), **Team5_A2.pdf** (value proposition, MVP slice, success
criteria), **Team5_A3.pdf** (metrics), `prototype2.html`, and the implementation brief. No team
A4 story map was available, so the A2 MVP slice is treated as the approved release scope.

## A2 MVP features

| A2 requirement | Implementation | Where |
|---|---|---|
| F1 Identification of missing prerequisite knowledge (core USP, riskiest assumption) | Adaptive diagnostic with clarifying follow-ups; Root Cause Debugger separates symptom concept from **root** concept and names the cause type; evidence and certainty shown; student confirms or rejects | `domain/gaps.js`, `ai/providers/mock.js`, `ui/screens/findings.js` |
| F2 Answers grounded in course materials with verification support | Every explanation block and chat answer cites a slide (opens a slide viewer) or is labelled "Not from your slides"; the chat refuses to guess; reliability rating per answer | `content/lecture2.js`, `ui/components.js#sourceChip`, `ui/screens/chat.js` |
| F3 Explanations adapted to the student's knowledge level | Strategy chosen from the diagnosed cause (e.g. missing prerequisite → step by step; mental model → visual); alternatives are genuinely different strategies, never rephrasings; "explain the prerequisite" | `ai/providers/mock.js#chooseStrategy` |
| Testing methodology: upload slides for one topic, short diagnostic, manually prepared gap map (Wizard of Oz), follow-up after one week | Example project = team-prepared lecture; topics of ≤ 5 core questions; participant codes + exports for the 1-week follow-up | `content/`, `config.js`, Research view |
| Success criteria 1–3 | Cards #1, #2, #3/#12 computed in the Research view | `analytics/metrics.js` |
| Scope cut: progress tracking, learning paths, visual concept maps, automatic organization, **generated quizzes/exercises**, accounts, payments | No accounts, payments, learning paths or graph visualization. The topic "map" is a list of concept tiles showing real state. AI-generated practice is **off** (see conflicts below) | `config.js` |

## Brief sections → implementation

| Brief § | Status | Notes |
|---|---|---|
| 5 Companion (states, customization, local storage, reduced motion) | ✅ | Original "debug moth" sprite; 9 moods; name, 6 palettes, 4 accessories, 4 decoration slots, quiet mode; respects `prefers-reduced-motion` plus an in-app toggle |
| 6 Lightweight gamification (1–2 polished mechanics) | ✅ | (1) Study corner: corkboard of open/closed cases and folders of completed topics, all mirroring real state. (2) Concept tiles per topic. Celebration only after verified closure. No rewards for confirmations, feedback or time |
| 7 Core journey (13 steps) | ✅ | Covered by `npm run qa` end to end |
| 8 Workspace answers 4 questions | ✅ | "Where you are": now / stuck / fixed / next |
| 9 Materials (PDF, paste, review, concepts, sources, states) | ✅ (demo limits) | Validation (type, magic bytes, size, length); new material is honestly marked "not analyzed" in demo mode |
| 10 Diagnostic (MCQ, open, reasoning, "I don't know", follow-ups, adaptivity, progress) | ✅ | Skip ≠ "I don't know"; correct + "guessing" is probed |
| 11 Gap entity + states + confirm/reject + dedupe | ✅ | See ARCHITECTURE.md |
| 12 Targeted explanations + feedback actions | ✅ | All 6 actions; ≤ 4 blocks |
| 13 Verification: practice vs formal | ✅ | Separate tracks; formal = team items, single-use, researcher review for open items |
| 14 Contextual chat with structured actions | ✅ | Clarify flow, question builder, propose gap, open case, start topic, recommend verification |
| 15–17 AI abstraction, contracts, skills, mock/live | ✅ | Live backend implemented in Phase 2 (see below) |
| 18–21 A3 analytics, events, feedback, research dashboard | ✅ | Local-only dashboard (see limitations) |
| 22–25 Architecture, persistence, UX/a11y, Vercel | ✅ | |
| 27 QA | ✅ | 63 automated tests + 35 browser checks + manual script |

## Phase 2: live AI → implementation

| Phase 2 requirement | Implementation | Where |
|---|---|---|
| OpenAI JS SDK, Responses API, model from `OPENAI_MODEL` (default `gpt-5.4-mini`), key only server-side | One structured call per request, `store: false`, `maxRetries: 0` | `api/_lib/model.js` |
| Material analysis, concepts, prerequisites (explicit vs inferred), examples, sources | Material Analyzer; page refs checked; concepts namespaced per material; suggested topics | `api/_lib/skills/materialAnalyzer.js` |
| Adaptive questions, answer interpretation, follow-ups | Diagnostic Interviewer: plan for own material, team questions for the example; MCQ graded by key in code; model only when interpretation is needed | `api/_lib/skills/diagnosticInterviewer.js` |
| Root cause investigation, hypotheses with evidence and uncertainty | Root Cause Debugger + code guardrails (evidence, certainty caps, no gap without a problem) | `api/_lib/skills/rootCauseDebugger.js` |
| Targeted explanations, substantially different alternatives | Strategy chosen in code; model writes the content; exhaustion without a call | `api/_lib/skills/explanationStrategist.js` |
| Contextual chat with structured actions | Chat skill; actions validated against real ids | `api/_lib/skills/learningChat.js` |
| Source Validator (existing refs, no invented quotes, outside knowledge labelled, uploads untrusted) | Ref + quote verification, delimiter neutralization, injection flag | `api/_lib/skills/sourceValidator.js`, `protocol.js` |
| Student State Manager | Compact context per request (statuses, rejected hypotheses, strategies tried, results) | `src/domain/studentState.js`, `api/_lib/skills/studentState.js`, `src/app/knowledge.js` |
| Formal verification protected | AI never sees or writes recheck items; AI-generated practice stays off; own-material gaps show "no team item" | `src/domain/verification.js`, `src/ai/providers/practiceBank.js` |
| Real PDF / text analysis, page-aware, honest errors | pdf.js in the browser (file never uploaded), text split into parts, limits, "no selectable text" error | `src/materials/pdfText.js`, `src/app/workflow.js` |
| Security and cost | Participant codes, Redis rate limits and token quotas, fail closed, kill switch, usage logs without content | `api/_lib/handler.js`, `api/_lib/quota.js` |
| Students informed about the external AI provider | Onboarding, mode dialog, materials, diagnostic reasoning hint, chat | `src/ui/screens/*` |

### Phase 2 decisions

| # | Decision |
|---|---|
| D9 | Example lecture in live mode keeps the **team's core questions** (comparable with the Wizard-of-Oz test and no generation cost). Follow-ups, diagnosis, explanations and chat are generated. Passages are the team's slide summaries |
| D10 | PDF text is extracted **in the browser** (pdf.js): avoids Vercel's request size limit and never uploads the file. Only text is stored (browser) and sent (server) |
| D11 | Server is **stateless**: the browser sends a small, budgeted context per request; the server validates every reference against exactly that context |
| D12 | Answer keys of AI-written diagnostic questions are kept in the browser (needed by the stateless server). They only grade the student's own diagnostic, never a research check |
| D13 | Quotas need Upstash Redis (free tier). No Redis → live AI off (fail closed) |

## Internal testing release (0.3.0)

| Request | Implementation | Where |
|---|---|---|
| Fix onboarding issues that block valid codes | Codes are normalized in the browser and on the server (case, en/em dashes, spaces, non-breaking/zero-width characters, quotes, full-width and Cyrillic look-alike letters); the format accepts 3–40 letters/digits/dashes/underscores instead of `1–6`-`3–10`; Enter submits; a code can be added, changed or removed after onboarding; in live mode the code is confirmed with the server (`checkAccess`, no model call) before it is saved; a non-Latin code is never put in an HTTP header | `src/domain/participantCode.js`, `src/ui/participantForm.js`, `api/_lib/handler.js` |
| Visible live-mode control | Mode button in the header (“Switch”) opens a dialog with privacy text and **Switch to live AI / demo mode**; Settings → AI mode; a banner when live mode has no code. Switching strips `?ai=` so old links can’t override it | `src/ui/app.js`, `src/ui/screens/settings.js`, `src/config.js` |
| Keep demo mode | Still the default; one click back from the header or Settings | |
| Internal testing vs formal research | `participantKind = team` vs `study`, chosen with the code, shown in the header on every page and in Settings; metrics count only `study` | `src/analytics/events.js`, `docs/RESEARCH_AND_METRICS.md` |
| Security controls, quotas, metric definitions | Unchanged: `checkAccess` goes through the same allow-list, switches, Redis kill switch and rate limits; A3 card formulas untouched | `tests/participant-access.test.js` |

## Phase 3: synthetic user testing & AI behaviour evaluation

| Requirement | Implementation | Where |
|---|---|---|
| ≥ 5 personas with knowledge profiles, defined before running | beginner, confident, careless, skeptical, advanced; `profile` vs evaluator-only `groundTruth` | `eval/personas.js` |
| Reproducible scenarios incl. successful and unsuccessful journeys | S01–S13 covering every listed case | `eval/scenarios.js` |
| Browser-based, real UI, isolated contexts, sequential | Fresh Chrome profile per student; clicks and typing via CDP; state only read | `eval/steps.mjs`, `scripts/lib/browser.mjs` (shared with QA) |
| Deterministic + optional LLM-driven students | Scripted answers + persona policy; `--agent` (opt-in, paid) | `eval/student.mjs`, `eval/llm.mjs` |
| Independent evaluation, explicit rubric, not only LLM opinion | 13 dimensions; deterministic checks with severity; qualitative dimensions → human review or `--judge` | `eval/rubric.mjs` |
| Cost controls | mock / fake-live by default; live needs `EVAL_ALLOW_LIVE=yes`, a target, a synthetic code; request/token/turn caps enforced in the browser; production URL refused; sequential; server quotas unchanged; `QUOTA_PREFIX` for preview | `eval/budget.mjs`, `eval/run.mjs`, `api/_lib/quota.js` |
| Research integrity | `?synthetic=1` → `participantKind = synthetic`, excluded from all 14 cards always; export flag; log tag; leak check; code redaction | `src/config.js`, `src/analytics/*`, `docs/SYNTHETIC_EVALUATION.md` |
| Report (Markdown + JSON) | Scenario, persona, expected vs observed, gaps TP/FP/FN, excerpts, screenshots, severity, suggestions, requests/tokens, environment, model, prompt version, commit | `eval/report.mjs` |

Found and fixed by the evaluation: hyphenated ARIA props (`'aria-labelledby'`, `'aria-label'`,
`'aria-describedby'`, `'aria-current'` …) were rendered as `aria--…` by `src/ui/h.js`, so screen
readers lost those labels across the app. A QA check now guards against it.

## Conflicts and decisions

| # | Conflict | Decision (reversible) |
|---|---|---|
| D1 | The brief asks for AI-generated practice exercises. **A2 scope-cuts "generated quizzes and exercises"** (interviewees #2, #7, #8 distrust AI-generated problems) | Practice exists as a formative track, served from an **authored bank** and labelled "drafted for this demo, not team-reviewed". `config.practice.allowAIGenerated = false`; turning it on needs team approval. Practice never affects formal verification |
| D2 | The brief says "preserve question counts". No approved document sets a number; the prototype used 5 questions for the whole lecture | Cap of **5 core questions per topic diagnostic**, ≤ 1 follow-up each (`config.diagnostic`). The lecture is split into 2 topics so that "topic" (the unit for Cards #3/#7/#8) is meaningful. The prototype's 5 questions are kept word for word, distributed 3 + 2, and topic 2 adds 2 demo questions |
| D3 | The prototype counted "I don't know" as wrong, which creates a gap. The brief: "unanswered questions must never generate gaps" | **Skip** = unanswered and never a gap. **"I don't know"** is an answer: it triggers a prerequisite probe, and only the combined evidence can create a (low-certainty) gap |
| D4 | The prototype computed Gap Accuracy as confirmed ÷ flagged gaps, which contradicts Card #1 (student-level) | Student-level formula per Card #1 (see RESEARCH_AND_METRICS.md) |
| D5 | The prototype let students "skip the check" and advance; A3 needs formal verification | Checks are optional, but a gap is resolved only by a team recheck plus confirmation |
| D6 | Card #7 says topic completion is recorded "by hand" in the team sheet | In-app `topic_completed` with an explicit rule; the team can still use its sheet |
| D7 | The prototype's recheck question for "randomized testing" has no 1:1 root concept in the new model | Mapped to *union-overlap* and *complement-rule*, marked `proposed` |
| D8 | Brief §6 suggests "cosmetic accessories associated with milestones" | Not implemented: all cosmetics are available immediately (`outcomeLinkedRewards = false`), to avoid bias during the formal evaluation |

## Limitations and assumptions

**Product / AI**
- Demo mode: all "AI" behaviour is simulated by deterministic rules over team-prepared content for one lecture.
- Live mode: model output quality has **not** been evaluated yet; automated tests use a fake OpenAI client and check what the server does with any output, not whether the model's pedagogy is good. Live AI was not run against the real API during development (no credentials).
- Live mode, own material: no formal recheck items exist for AI-extracted concepts, so those gaps can't be formally closed (by design). No authored practice either. Scanned PDFs need OCR (not supported). Long materials are truncated to ~60 000 characters (the student is told).
- Custom projects in demo mode can store material and topics, but cannot be diagnosed, analyzed or chatted about. The UI says so explicitly.
- Follow-up probes, explanations (except the lines marked `origin: 'prototype'`), practice tasks and two topic-2 questions were **drafted for the demo** and need review by the team or the instructor before testing with students. Slide numbers were verified against `LectureKSE_CS_2.pdf`; slide summaries are paraphrases.
- Open-ended diagnostic answers are judged by a keyword rubric in demo mode (labelled in the UI). Free-text reasoning is kept as evidence but not analyzed.
- Two root concepts (*interval-prob*, *algebra-closure*) have no team recheck item yet.

**Research**
- Data lives in one browser. Cross-device tracking needs the participant code plus manual exports until server persistence exists. A browser reset loses un-exported data.
- The Research view is unprotected and local; it is not suitable for real participant data on shared machines.
- Cards #9, #11, #12 and access dates rely partly on the team sheet, as A3 specifies.
- With 5 participants, each rate moves in 20-point steps; the view warns about this.

**Technical**
- No server persistence of research data yet. Rate limits and quotas need Upstash Redis.
- Extracted material text is kept in localStorage (≈ 5 MB per browser); very large or many materials may hit that limit.
- Pixel font covers Latin capitals, digits and common punctuation; it is used only for short decorative labels with screen-reader text.
- Dates use the browser locale.

**Assumptions**
- Students use a modern evergreen browser (ES modules, `<dialog>`, CSS `:has` not required).
- One project = one course; topics are the unit A3 calls "topic".
- Participant codes are distributed by the team and are pseudonymous (no names or emails).
