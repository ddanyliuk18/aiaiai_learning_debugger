# Testing

## Automated

```bash
npm test      # 32 node:test cases: domain, workflow, AI mock, analytics, metrics
npm run qa    # headless Chrome/Edge: full journey, 21 checks, screenshots in qa-artifacts/
```

`npm test` (files in `tests/`):

| Area | What is verified |
|---|---|
| Diagnostic | all-correct gives no gaps; **skipped questions never create gaps**; a skipped follow-up gives only a low-certainty gap; follow-ups explain why they are asked; root cause ≠ symptom concept; **repeated symptoms merge into one gap**; careless mistakes become slips; "I don't know" and "guessing" are probed; question budget and no repeats; failed AI calls roll back |
| Gaps & verification | **rejected gaps are not treated as confirmed**; later evidence never reopens a rejected gap; forbidden transitions throw; **self-reported understanding never resolves**; alternatives use a new strategy each time, then "exhausted"; prerequisite explanations; source labels; practice makes a gap ready but **never resolves it**; **failed formal recheck keeps the gap open**; items are single-use; pass + confirm resolves exactly once; concepts without a team item can't be closed; imported banks must be team-authored; open items wait for researcher review |
| Journey & metrics | full journey → correct Card #1/2/4/5/6/7/8/10/13/14 inputs; **practice does not inflate Card #6**; demo data excluded and **no numbers without data**; Card #1 denominator = all students; **duplicate events don't inflate metrics**; Card #3 7-day window; analytics stores no free text; ISO weeks |

`npm run qa` clicks through the real UI: onboarding (invalid code rejected), example project,
materials and concepts, diagnostic with follow-ups, three findings, confirm/reject, explanation
→ alternative → prerequisite, practice, team recheck pass → confirmation → resolved, second gap
→ failed recheck stays open, wrap-up, survey, chat (grounded answer, clarify flow, **HTML
injection rendered as text**), slide viewer, second topic, **resume after reload**, companion
customization, research view, **simulated AI failure → honest error with retry**, dark theme,
mobile layout without horizontal overflow. It fails on any console error or CSP violation.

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
13. **Errors.** Append `?mockError=generateExplanation` and open an explanation: an error panel with retry appears. Try `?ai=live`: honest "not configured" errors, no simulated answers.
14. **Accessibility.** Visible focus everywhere; screen reader announces the question, options, status badges and toasts. Zoom to 200%. Check dark mode contrast.
