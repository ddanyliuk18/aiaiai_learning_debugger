# Testing

## Automated

```bash
npm test      # 79 node:test cases: domain, workflow, AI mock, analytics, metrics, live AI, participant access, synthetic evaluation
npm run qa    # headless Chrome/Edge: full journey, 36 checks, screenshots in qa-artifacts/
```

`npm test` (files in `tests/`):

| Area | What is verified |
|---|---|
| Diagnostic | all-correct gives no gaps; **skipped questions never create gaps**; a skipped follow-up gives only a low-certainty gap; follow-ups explain why they are asked; root cause ≠ symptom concept; **repeated symptoms merge into one gap**; careless mistakes become slips; "I don't know" and "guessing" are probed; question budget and no repeats; failed AI calls roll back |
| Gaps & verification | **rejected gaps are not treated as confirmed**; later evidence never reopens a rejected gap; forbidden transitions throw; **self-reported understanding never resolves**; alternatives use a new strategy each time, then "exhausted"; prerequisite explanations; source labels; practice makes a gap ready but **never resolves it**; **failed formal recheck keeps the gap open**; items are single-use; pass + confirm resolves exactly once; concepts without a team item can't be closed; imported banks must be team-authored; open items wait for researcher review |
| Journey & metrics | full journey → correct Card #1/2/4/5/6/7/8/10/13/14 inputs; **practice does not inflate Card #6**; demo data excluded and **no numbers without data**; Card #1 denominator = all students; **duplicate events don't inflate metrics**; Card #3 7-day window; analytics stores no free text; ISO weeks |

| Live AI (`tests/live-ai.test.js`, fake OpenAI client) | **missing configuration** (switch off, no key, no quota store) fails closed without a model call; **unauthorized** codes rejected; method/size/operation/contract validation; practice ops refused live; **successful structured response** (strict schema, `store:false`, no key in the request, live metadata, usage logged without content); model and reasoning from env; **invalid model responses** (not JSON, missing/extra fields, forbidden action, incomplete, refusal) never passed on; **failed API requests** (500, 429, insufficient quota, 401, 404, timeout) mapped to honest errors with exactly one call; browser never substitutes simulated answers; **rate limit** 429 per participant; **exhausted quotas** and the Redis kill switch; Redis outage fails closed; **incorrect source references** relabelled; quote verification; **prompt injection in uploaded material** stays data and can't fake sources; skipped and correct answers need no model call; follow-up budget and turn limit; **hypotheses with insufficient evidence** dropped or downgraded; strategy rotation and exhaustion; chat actions validated; end to end on own material with **formal closure impossible**; example lecture with team questions and **team recheck + confirmation** still the only way to resolve; scanned/locked PDFs |

None of these tests call OpenAI. **Live API testing against the real model has not been done**
in development (no credentials). Run the live checklist below after configuring Vercel.

`npm run qa` clicks through the real UI: onboarding (invalid code rejected), example project,
materials and concepts, diagnostic with follow-ups, three findings, confirm/reject, explanation
→ alternative → prerequisite, practice, team recheck pass → confirmation → resolved, second gap
→ failed recheck stays open, wrap-up, survey, chat (grounded answer, clarify flow, **HTML
injection rendered as text**), slide viewer, second topic, **resume after reload**, companion
customization, research view, **simulated AI failure → honest error with retry**, live mode
with an enabled server but **no OpenAI key** (honest errors, no simulated data; no request
leaves the machine), **PDF text extraction page by page with pdf.js under the strict CSP**,
dark theme, mobile layout without horizontal overflow. It fails on any console error or CSP
violation.

## Manual test script (before each test session)

Run on desktop Chrome and on a phone. Use a fresh browser profile or Settings → Reset.

1. **First access.** Onboarding appears. Continue without a code; the header says "Demo · simulated AI". Reset, then use code `T5-TEST1`.
2. **Example project.** Topics, Materials (concepts table, slide chips open the slide viewer), Case files (empty state), Ask.
3. **New project.** Create "Linear Algebra". Upload a non-PDF (rejected), a > 20 MB PDF (rejected), a real PDF ("Received, not analyzed"). Paste < 200 characters (rejected), then a longer text. Add a topic; starting it shows "Not available in demo mode".
4. **Diagnostic.** Use keyboard only: Tab to options, Space to select, Enter to submit. Try "I don't know", "Skip" and "Guessing" on a correct answer. Refresh mid-diagnostic; it resumes.
5. **Findings.** Check that symptoms and hypotheses are separated, evidence is listed, and certainty is shown. Confirm one gap, reject one with a reason, then undo a confirmation.
6. **Explanation.** Every block has a slide chip or a "Not from your slides" label. Try *Still unclear*, *Explain differently* (a new strategy), *Show an example*, *Explain the prerequisite*, *Let me ask a question* (opens the chat with context). Rate it.
7. **Practice.** Answer wrong (the gap stays open) and right (ready to verify, not resolved).
8. **Team recheck.** Fail on one gap (it stays open; the item can't be retaken). Pass on another, answer "Not yet", then confirm, and see the celebration once.
9. **Wrap up** a topic, fill the research form (check the neutral wording; the companion is absent). Start the second topic.
10. **Chat.** Ask a covered question (slide chips), a vague one ("I'm confused"), an uncovered one ("what is a hyperbola?"), and use the question builder.
11. **Companion.** Change name, colour, accessory and decorations. Reload; the changes persist. Toggle reduce motion; animations stop.
12. **Research view.** Study-only scope; metrics show measured / target / source; import a participant export twice (no duplicates); import the team-sheet CSV; export CSVs (open in a spreadsheet and check that no cell starts with a live formula).
13. **Errors.** Append `?mockError=generateExplanation` and open an explanation: an error panel with retry appears. Switch to live AI with the header button on a server without a key: honest "not configured" errors, no simulated answers.
14. **Accessibility.** Visible focus everywhere; screen reader announces the question, options, status badges and toasts. Zoom to 200%. Check dark mode contrast.

## Live AI checklist (after configuring Vercel, before inviting testers)

Use a team code from `PARTICIPANT_CODES`, choose **Internal team testing** during onboarding,
then press the mode button in the header → **Switch to live AI**.

1. Header shows **Live AI · Internal testing**; the mode dialog mentions OpenAI, privacy and the session type.
2. Settings → Participation → change the code to one that is not in `PARTICIPANT_CODES`: "The server doesn’t accept …", nothing saved. Your real code (any case, with an en dash or spaces) → "Code accepted for live AI (model)". Remove code → a banner "Live AI needs a participant code"; any AI action → "Access code not accepted".
3. Example project → topic 1: team questions appear; answer the first one wrong → an AI follow-up with "Why I’m asking". Finish → the diagnosis shows evidence, certainty, cause.
4. Confirm a gap → explanation with slide chips that open the right slide; "Explain differently" gives a different strategy each time.
5. Team recheck still works and is the only way to close a gap.
6. Chat: a covered question (slide chips), a vague one (clarify options), an off-topic one ("Not found in your material").
7. New project → upload a text PDF (concepts with page chips, "(inferred)" prerequisites, suggested topic) → run its diagnostic → explanation → recheck panel says no team item.
8. Upload a scanned PDF → "No selectable text" error, no AI call.
9. Upstash: `SET ald:kill 1` → next AI action shows "Live AI is switched off"; `DEL ald:kill` → works again.
10. Check Vercel function logs: one `ai_request` line per call with tokens, no content.
11. Open `/api/_lib/handler.js` on the deployment: it must not be served (404).
