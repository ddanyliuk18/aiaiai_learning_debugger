# Research instrumentation and A3 metrics

Source of truth: **Team5_A3.pdf** (14 metric cards). The implementation in
`src/analytics/metrics.js` follows the cards literally. Where a card leaves something open, the
choice made here is listed under *Needs team confirmation*. Targets are shown as goals and never
as results. With no data, the Research view shows "no data" and never a number.

North Star: **confirmed knowledge gaps closed through formal recheck, per active student per
week** (Card #6). Active = completed ≥ 1 topic in the week (A3 AARRR section).
AHA: the student confirms at least one flagged gap in the first session (Card #10). It is kept
separate from diagnostic adoption (Card #14), as A3 §5 requires.

## Cards → data

| # | Metric | Formula as implemented | Data | Window |
|---|---|---|---|---|
| 1 | Gap Accuracy Rate | students whose confirmed / tutor-flagged gaps > 50% ÷ **all** test students | `gap_detected` (origin diagnostic/chat), latest `gap_confirmed` / `gap_rejected` per gap | to date |
| 2 | Differentiation Rate | students answering "yes" **and** naming what was new ÷ all test students | `feedback_submitted.differentiation`, `differentiationNamed` (text in survey export) | to date |
| 3 | Second-Topic Return | students whose 2nd distinct `topic_started` is ≤ 7 days after the first `session_started` ÷ all | session log | once, after 7 days; open windows reported |
| 4 | Grounded Answer Trust | answers rated reliable ÷ all rated answers (latest rating per answer) | `answer_reliability_rated` on chat answers and explanations | to date |
| 5 | Targeted Explanation Clarity | students for whom > 50% of explained gaps got "I understand" as the **first** reaction to the **first** explanation ÷ all; plus a form cross-check | `explanation_viewed(attempt=1)`, `explanation_feedback_given`, `alternative_explanation_requested`; form `explanationHelped` | to date |
| 6 | Closed Gaps per Active Student | first `gap_formally_resolved` per gap in the week (tutor-flagged, team-authored item, student-confirmed) ÷ active students in the week | events | weekly (ISO week, UTC) |
| 7 | Weekly Active Student Rate | students with ≥ 1 `topic_completed` in the week ÷ all | events | weekly |
| 8 | Topics per Active Student | distinct (student, topic) completions in the week ÷ active students | events | weekly |
| 9 | New Students by Channel | access events (or team-sheet access dates) per channel in the week | onboarding question, team sheet CSV | weekly |
| 10 | AHA Rate | students whose latest decision on ≥ 1 tutor-flagged gap during their **first session** is "confirmed" ÷ all | events | after first session |
| 11 | Invite Acceptance | Σ invited classmates who started ÷ Σ invited | team sheet CSV (manual) | once, after 7 days |
| 12 | Paid Pilot Intent | students with intent = yes/contact ÷ all | team sheet CSV (manual); no payment features | once, after 7 days |
| 13 | Diagnosis Accuracy Rating | students whose latest rating is 4–5 ÷ students who rated | post-session form | after every session |
| 14 | First-Diagnostic Adoption | students with `diagnostic_completed` ≤ 7 days after access ÷ students given access | team-sheet access date, else first app entry | once, after 7 days |

Guarantees (each covered by tests):

- Card #1 uses all test students as the denominator, never flagged gaps.
- Practice never counts toward Card #6. Only a passed team-authored item plus student confirmation does.
- Each gap closure counts once (dedupe key `gap_formally_resolved:<gap>`). Re-imported events are deduplicated by `eventId`.
- Opening the app never makes a student "active".
- Demo activity (no participant code) is excluded unless the researcher ticks "include demo activity", and the view then says so.

## Needs team confirmation

These operational definitions were chosen because the cards leave them open. They are
reversible: each is a single function in `metrics.js` or `topics.js`.

1. **"Most flagged gaps" (Card #1)** = strictly more than half, using the latest confirm/reject; unreviewed gaps count as not confirmed. Students with zero flagged gaps stay in the denominator (as the card says) and are reported separately. Alternative: exclude them.
2. **Card #1 source.** The card names both the "post-session form" and "gap verification". In-app confirm/reject is the primary source. The form's "which gaps were genuinely relevant" is collected too (`relevantGapIds`) for a cross-check.
3. **Chat-proposed gaps** count as tutor-flagged. Gaps the student raises after a "slip" verdict do not count for Cards #1, #6 or #10.
4. **Topic completion (Cards #7, #8)**: the student presses *Wrap up topic*, which is enabled only when the diagnostic is finished, every flagged gap is reviewed, and every confirmed gap has had an explanation and at least one check (passing not required). A3 says this is "filled by hand" in the team sheet, so the in-app event is a proposal for automating that.
5. **Card #5 student-level rule** ("> 50% of explained gaps clear at first attempt") is our reading of "students understanding after the first explanation". The form question gives a second, simpler reading.
6. **Card #6 numerator**: all qualifying closures in the week divided by active students (the literal formula), so a closure by a student who did not complete a topic that week still counts.
7. **Weeks** are ISO weeks in UTC.
8. **Access date (Card #14)**: the team sheet value if imported, otherwise the participant's first app entry.
9. **Formal recheck mapping**: `FR-TEST-1` (prototype "randomized testing") is mapped to *union of overlapping events* and *complement rule*. Status: `proposed`.
10. **Formal recheck coverage**: *Probability of an interval* and *Algebra of events* have no team item, so those gaps cannot be formally closed until the team adds items (Research view → Formal recheck → Import).

## Event catalog

Defined in `src/analytics/events.js`. Every event has `eventId`, `ts`, `participantId`,
`participantKind` (`study` = formal research session, `team` = internal team testing, `synthetic` = automated evaluation student, `demo` = no code), `sessionId`, `aiMode`, `appVersion`, stable ids
(`projectId`, `topicId`, `gapId`, `explanationId`, `answerId`, `attemptId`, `questionId`,
`diagnosticId`) and sanitized `props` (no free text).

`student_access_granted`, `session_started`, `session_completed`, `material_uploaded`,
`topic_started`, `topic_completed`, `diagnostic_started`, `diagnostic_answer_submitted`,
`diagnostic_completed`, `gap_detected`, `gap_confirmed`, `gap_rejected`, `explanation_viewed`,
`explanation_feedback_given`, `alternative_explanation_requested`, `answer_reliability_rated`,
`practice_attempted`, `practice_completed`, `formal_recheck_attempted`,
`formal_recheck_completed`, `student_resolution_confirmed`, `gap_formally_resolved`,
`feedback_submitted`, `chat_message_sent`.

Not collected: chat text, written reasoning, uploaded material. Survey answers, including the
free-text "what specifically?" for Card #2, are stored as research responses and appear in
exports, and onboarding tells participants this.

## Research workflow during the frontend phase

1. Give each tester a pseudonymous code (`T5-XXXX`). Without a code, activity is demo data.
   With a code, onboarding asks for the session type: **Formal research session** (`study`) or
   **Internal team testing** (`team`). Only `study` activity counts toward the A3 cards; `team`
   and `demo` appear only when the researcher ticks "include demo and internal-testing activity".
   The header shows "Internal testing" / "Research session" on every page, and the type can be
   corrected in Settings → Participation (events already recorded keep the type they had).
   Codes are normalized (case, dashes, spaces, Cyrillic look-alike letters), so `t5–k7q2` and
   `T5-K7Q2` are the same participant.
   **Synthetic evaluation students** (`participantKind = synthetic`, see
   [SYNTHETIC_EVALUATION.md](SYNTHETIC_EVALUATION.md)) are excluded from every card **always**,
   even with demo and internal-testing activity included, and are never reported as participants.
2. Testers use the deployed link. Data stays in their browser.
3. After the session (and after the 7-day follow-up), testers use **Settings → Download my data** and send the JSON file to the team.
4. A researcher opens **Research view → Data & export → Import participant exports** (merging is deduplicated) and **Import team sheet (CSV)** for channel, access date, invites and paid-pilot intent (template provided).
5. The Research view computes the 14 cards for the selected week, shows data completeness, and exports events, participants, metrics and surveys as CSV/JSON.

> Simulated vs live: every event carries `aiMode` (`mock` or `live`) in its context, and
> diagnostics, analyses, explanations and chat replies store `simulated: true|false` (live
> records also store `model` and `promptVersion`). Filter by `aiMode` when comparing Wizard-of-Oz
> or demo sessions with live-AI sessions. Internal team testing is separated by
> `participantKind = team` (chosen by the tester, visible in the header). For extra safety, give
> team members codes that can't be confused with participant codes (e.g. `T5-TEAM1`) and check
> the Participants tab before analysis.

> ⚠ The Research view has **no access control**. It is a local developer tool. Real participant
> data for the live study needs server-side persistence and a protected dashboard (see
> docs/AI_INTEGRATION.md, P1). A hidden URL or a client-side password is not sufficient.

## Post-session research form

Neutral wording, optional, shown without the companion, and nothing in it affects progress:

1. Which of the identified gaps were genuinely relevant to you? (checkbox per flagged gap)
2. How accurately does this diagnosis describe where you were stuck? (1–5) → Card #13
3. Did the product show you something another AI tool did not? (yes / no / not sure) + *what specifically?* → Card #2
4. Did the targeted explanation help you understand the concept? → Card #5 cross-check

Per-answer reliability ("Reliable / Not reliable" + optional reason chips) appears under every
grounded chat answer and every explanation → Card #4.

## Anti-bias rules for the experiment

- No reward, animation or companion reaction for confirming a gap, rating an answer, or submitting the form.
- "Yes, this is my gap" and "No, that's not it" have identical visual weight.
- The only celebration follows a **verified** closure, which is judged by the answer key, so it cannot be gamed with positive feedback.
- `config.gamification.outcomeLinkedRewards = false`: all cosmetics are available from the start.
- No streaks, points, rankings, currencies or penalties for wrong answers or breaks.
