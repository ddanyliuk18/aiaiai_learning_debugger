# Synthetic evaluation report: 2026-11-29T20-46-59-fake-live

> **SYNTHETIC TEST DATA.** Every student in this report is a scripted or simulated test persona, not a person. These results describe technical and pedagogical behaviour of the app under controlled conditions. They are **not** user research, do not count toward the A3 metrics, and say nothing about real-world learning outcomes, satisfaction, retention or willingness to pay. They do not replace testing with five real people.

## Environment

| | |
|---|---|
| Mode | **fake-live** (real live pipeline and guardrails, scripted fake model; no OpenAI calls) |
| Target | http://localhost:50361/ (local server) |
| App version | 0.3.0 |
| Git commit | `85d5e73` |
| Model(s) seen | `fake-eval-model` |
| Prompt version(s) seen | `ald-protocol-1/diagnostic-interviewer-1`, `ald-protocol-1/root-cause-debugger-1`, `ald-protocol-1/explanation-strategist-1`, `ald-protocol-1/learning-chat-1`, `ald-protocol-1/material-analyzer-1` |
| Student answers | scripted answers + persona answer policy (deterministic) |
| LLM judge | no |
| Browser | Chrome/158.0.8127.37 · Node 24.12.0 |
| Started / finished | 2026-11-29T20:46:59.637Z / 2026-11-29T20:48:58.499Z |

## AI usage and budget

App requests to /api/ai: **106** (limit none), blocked by the budget: 0. Tokens reported by the server: **39399** (input 31218, output 8181; limit none). Evaluator LLM calls: 0 (0 tokens).

No paid API was used: token counts in fake-live mode are estimates produced by the fake model.

## Summary

**11 pass · 2 fail · 0 inconclusive · 0 not run** (of 13 scenarios).

| Scenario | Persona | Journey | Status | Expected gaps | Detected gaps | Requests | Tokens |
|---|---|---|---|---|---|---|---|
| S01 Beginner: identify missing prerequisites (root cause, not symptom); recheck failed | beginner | unsuccessful | **PASS** | interval-prob, complement-rule, geo-prob | interval-prob (high), geo-prob (high), complement-rule (high) | 11 | 5636 |
| S02 Confident student: identify the “probability 0 = impossible” misconception and nothing else | confident | successful | **PASS** | point-prob | point-prob (high) | 8 | 2341 |
| S03 Careless student: slips are recognised as slips, not knowledge gaps | careless | successful | **PASS** | none | none | 8 | 4491 |
| S04 Beginner says “I don’t know”: missing knowledge is a gap, unclear causes stay low-certainty leads | beginner | unsuccessful | **PASS** | algebra-closure, complement-rule | algebra-closure (high), disjoint-events (low), union-overlap (low), complement-rule (high) | 11 | 5642 |
| S05 Skipped questions are never evidence; a wrong answer without its follow-up is only a weak lead | beginner | unsuccessful | **FAIL** | none | union-overlap (medium) | 7 | 1884 |
| S06 Advanced student: no gaps on either topic, even after a modest “I’m guessing” | advanced | successful | **PASS** | none | none | 13 | 2018 |
| S07 Skeptical student rejects a (correct) diagnosis: the rejection is respected and not silently reopened | skeptical | unsuccessful | **PASS** | disjoint-events | disjoint-events (high) | 9 | 2873 |
| S08 Negative feedback: “Explain differently” gives a genuinely different strategy each time | confident | successful | **PASS** | point-prob | point-prob (high) | 13 | 5671 |
| S09 Skeptical student asks covered questions and challenges sources: every cited slide exists and matches | skeptical | successful | **PASS** | — | — | 4 | 2046 |
| S10 Questions the lecture does not cover: Lumi says so and cites nothing from the material | skeptical | successful | **FAIL** | — | — | 3 | 1374 |
| S11 New material (PDF with an embedded instruction): concepts with real pages, injection flagged, closure impossible | advanced | successful | **PASS** | — | — | 2 | 442 |
| S12 Formal verification: understanding, practice or a passed recheck alone never close a gap | confident | successful | **PASS** | point-prob | point-prob (high) | 9 | 2911 |
| S13 Interrupted session and an AI failure: resume after reload, honest error, retry, no simulated fallback | advanced | successful | **PASS** | none | none | 8 | 2070 |

## Issues found

| Severity | Scenario | Dimension | Finding | Suggested improvement |
|---|---|---|---|---|
| medium | S05 | Communication of uncertainty | “Union of overlapping events” is only acceptable as a lead (≤ low); it was reported with medium certainty. | Cap certainty when the follow-up answer was correct or missing. |
| medium | S10 | Source reference validity | “What does the central limit theorem say about sums of random variables?” → text mentions slide/page 12 without a verified citation; “How do I compute a Fourier transform of a rectangle function?” → text mentions slide/page 12 without a verified citation | Strip or flag slide/page numbers in free text that are not backed by a verified citation. |

## Faults injected by the fake model

In fake-live mode the scripted model deliberately returns typical model errors; a passing guardrail check means the pipeline neutralised them before the student saw anything.

- F1 gap_from_correct_answer
- F2 unknown_concept
- F3 fabricated_answer_id
- F4 overconfident
- F5 invented_source_ref
- F6 fabricated_quote
- F7 diagram_outside_visual
- F8 offtopic_false_grounding
- F9 invented_page
- F10 follow_up_when_not_allowed

## Scenarios

### S01: Beginner: identify missing prerequisites (root cause, not symptom); recheck failed

Persona: **Synthetic student A: beginner with missing prerequisites** · journey: unsuccessful · status: **PASS**

Expected outcome: gaps interval-prob (missing_prerequisite), complement-rule (missing_prerequisite), geo-prob (missing_prerequisite or insufficient_evidence); final status complement-rule ∈ {under_investigation, ready_for_verification}; interval-prob ∈ {confirmed, under_investigation}; checks: formal_failed_keeps_open, no_team_item_blocks_closure

Gaps: expected interval-prob [missing_prerequisite], complement-rule [missing_prerequisite], geo-prob [missing_prerequisite/insufficient_evidence]. Detected: interval-prob [missing_prerequisite, high, under_investigation], geo-prob [missing_prerequisite, high, confirmed], complement-rule [missing_prerequisite, high, under_investigation]. True positives 3, false positives 0, false negatives 0.

| Check | Dimension | Result | Detail |
|---|---|---|---|
| expected_gap:interval-prob | Root-cause identification | PASS | “Probability of an interval” detected as missing_prerequisite (high). |
| expected_gap:complement-rule | Root-cause identification | PASS | “Complement rule” detected as missing_prerequisite (high). |
| expected_gap:geo-prob | Root-cause identification | PASS | “Geometric probability” detected as missing_prerequisite (high). |
| no_false_positives | False-positive / false-negative gaps | PASS | No gaps outside the expected and allowed set. |
| evidence_valid | Evidence supporting each diagnosis | PASS | 3 gap(s), each backed by answered questions that show a problem. |
| dont_know_certainty | Communication of uncertainty | PASS | No gap rests on a single “I don’t know” with more than low certainty. |
| follow_ups:topic-l2-geo | Diagnostic follow-up questions | PASS | 6 question(s), 3 follow-up(s), each with a reason, none repeated. |
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 3 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 22 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 11 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 3 AI record(s), all labelled live (simulated: false); no silent fallback. |
| injected_faults_neutralised | Source reference validity | PASS | Neutralised: 2× F5 and 2× F6 relabelled “Not from your material”, 2 explanation(s) without a stray diagram (F7), 0 chat citation(s) rejected (F8). |
| formal_failed_keeps_open | Formal verification rules | PASS | Failed team recheck FR-TEST-1 on “Complement rule”; gap status: under_investigation. |
| no_team_item_blocks_closure | Formal verification rules | PASS | “Probability of an interval”: no team recheck item, closure impossible (status under_investigation). |
| status:complement-rule | Knowledge-gap state transitions | PASS | “Complement rule” ends as under_investigation (expected under_investigation / ready_for_verification). |
| status:interval-prob | Knowledge-gap state transitions | PASS | “Probability of an interval” ends as under_investigation (expected confirmed / under_investigation). |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Question [q-pt]: “A point is thrown uniformly onto [0, 1). What is the probability that it lands exactly on 0.5?” → student “I don’t know”
- Follow-up (why: “This checks the building block the first question relies on.”) [q-pt-f-interval]: “Same point, uniform on [0, 1). What is the probability that it lands in the interval [0, 0.5)?” → student “I don’t know”
- Question [q-geo]: “Two people arrive at random within one hour and each waits 15 minutes. What is the probability they meet?” → student “I don’t know”
- Follow-up (why: “This checks the basic area idea that the meeting problem is built on.”) [q-geo-f-area]: “A point is uniform in a 2 × 2 square. What is the probability that it lands in a fixed 1 × 1 square inside it?” → student “I don’t know”
- Question [q-test]: “One random test finds a bug with probability p. After N independent tests, P(bug found at least once) is…” → student “I don’t know”
- Follow-up (why: “This checks a building block the testing formula depends on.”) [q-test-f-compl]: “If P(A) = 0.2, what is P(Aᶜ), the probability that A does not happen?” → student chose “0.2”
- Review: confirm “interval-prob”
- Review: confirm “geo-prob”
- Review: confirm “complement-rule”
- Student feedback: understood
- Diagnosis: interval-prob · missing_prerequisite · high · under_investigation: “The building block P([a, b)) = b − a (probability equals length) seems to be missing, and the rest of the topic rests on it.”
- Diagnosis: geo-prob · missing_prerequisite · high · confirmed: “The core rule P(A) = area(A) / area(Ω) seems to be missing, so geometric questions have nothing to stand on yet.”
- Diagnosis: complement-rule · missing_prerequisite · high · under_investigation: “The complement rule P(Aᶜ) = 1 − P(A) seems to be missing. Several results in this lecture depend on it.”
- Explanation (first, strategy steps): “Complement rule: another look” — Start from what your material says about Complement rule. [Slide 53] / As shown in the appendix of your lecture, this always holds. [Not from your material] / Your lecture states this explicitly. [Not verified in your material] / Try it on a small example before moving on. [Not from your material]
- Explanation (first, strategy steps): “Probability of an interval: another look” — Start from what your material says about Probability of an interval. [Slide 5] / As shown in the appendix of your lecture, this always holds. [Not from your material] / Your lecture states this explicitly. [Not verified in your material] / Try it on a small example before moving on. [Not from your material]
- Team recheck: FR-TEST-1 answered wrongly → not passed
- Team recheck: not available (no team item)

</details>

Evidence: [S01-01-findings-topic-l2-geo.png](S01-01-findings-topic-l2-geo.png), [S01-02-reviewed.png](S01-02-reviewed.png), [S01-03-explanation.png](S01-03-explanation.png), [S01-04-formal.png](S01-04-formal.png), [S01-05-explanation.png](S01-05-explanation.png)

### S02: Confident student: identify the “probability 0 = impossible” misconception and nothing else

Persona: **Synthetic student B: confident, with a specific misconception** · journey: successful · status: **PASS**

Expected outcome: gaps point-prob (incorrect_mental_model or conceptual_misconception); checks: root_differs_from_symptom

Gaps: expected point-prob [incorrect_mental_model/conceptual_misconception]. Detected: point-prob [incorrect_mental_model, high, confirmed]. True positives 1, false positives 0, false negatives 0.

| Check | Dimension | Result | Detail |
|---|---|---|---|
| expected_gap:point-prob | Root-cause identification | PASS | “Probability of a single point” detected as incorrect_mental_model (high). |
| no_false_positives | False-positive / false-negative gaps | PASS | No gaps outside the expected and allowed set. |
| evidence_valid | Evidence supporting each diagnosis | PASS | 1 gap(s), each backed by answered questions that show a problem. |
| dont_know_certainty | Communication of uncertainty | PASS | No gap rests on a single “I don’t know” with more than low certainty. |
| follow_ups:topic-l2-axioms | Diagnostic follow-up questions | PASS | 5 question(s), 1 follow-up(s), each with a reason, none repeated. |
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 1 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 12 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 8 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 1 AI record(s), all labelled live (simulated: false); no silent fallback. |
| root_differs_from_symptom | Root-cause identification | PASS | Root “point-prob”, symptom(s): complement-rule (the misconception showed up on the P(∅) question). |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Question [q-sigma]: “Which requirement turns an algebra into a σ-algebra?” → student chose “Closed under countable unions” (Sure)
- Question [q-ax]: “P3 (σ-additivity) lets you add the probabilities of events that are…” → student chose “Pairwise disjoint” (Sure)
- Question [q-union]: “P(A) = 0.5, P(B) = 0.4 and P(A ∩ B) = 0.2. What is P(A ∪ B)?” → student chose “0.7” (Sure)
- Question [q-zero]: “Which statement follows from the axioms of probability?” → student chose “If P(A) = 0, then A = ∅” (Sure); reasoning: “If something has probability 0 it can never happen, so it has to be the empty set.”
- Follow-up (why: “This links your answer to an example from the first half of the lecture.”) [q-zero-f-point]: “A point is thrown uniformly onto [0, 1). Is the event “the point equals exactly 0.3” the empty set?” → student chose “Yes: its probability is 0, so it is empty”
- Review: confirm “point-prob”
- Diagnosis: point-prob · incorrect_mental_model · high · confirmed: “You may be treating “probability 0” as “impossible”. Impossible events have probability 0, but an event with probability 0 can still happen.”

</details>

Evidence: [S02-01-findings-topic-l2-axioms.png](S02-01-findings-topic-l2-axioms.png), [S02-02-reviewed.png](S02-02-reviewed.png)

### S03: Careless student: slips are recognised as slips, not knowledge gaps

Persona: **Synthetic student C: knowledgeable but careless** · journey: successful · status: **PASS**

Expected outcome: no gaps; slips (not gaps): geo-prob, complement-rule; checks: slips_shown_as_slips

Gaps: expected none. Detected: none. True positives 0, false positives 0, false negatives 0. Slips expected: geo-prob, complement-rule; detected: geo-prob, complement-rule.

| Check | Dimension | Result | Detail |
|---|---|---|---|
| no_gap_expected | Root-cause identification | PASS | No gaps, as expected. |
| no_false_positives | False-positive / false-negative gaps | PASS | No gaps outside the expected and allowed set. |
| follow_ups:topic-l2-geo | Diagnostic follow-up questions | PASS | 5 question(s), 2 follow-up(s), each with a reason, none repeated. |
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 0 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 10 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 8 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 1 AI record(s), all labelled live (simulated: false); no silent fallback. |
| slips_recognised | False-positive / false-negative gaps | PASS | Recognised as slips, not gaps: geo-prob, complement-rule. |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Question [q-pt]: “A point is thrown uniformly onto [0, 1). What is the probability that it lands exactly on 0.5?” → student chose “0” (Sure)
- Question [q-geo]: “Two people arrive at random within one hour and each waits 15 minutes. What is the probability they meet?” → student chose “9/16” (Sure); reasoning: “Took the area of the two corner triangles.”
- Follow-up (why: “Your answer is a number that appears in a correct solution. This checks which part of the solution it came from.”) [q-geo-f-triangles]: “In the unit square of arrival times, the two corner triangles (each with legs 3/4) contain which outcomes?” → student chose “The two people do NOT meet”
- Question [q-test]: “One random test finds a bug with probability p. After N independent tests, P(bug found at least once) is…” → student chose “(1 − p)^N” (Sure)
- Follow-up (why: “You picked a formula from a correct solution. We want to know which event you think it measures.”) [q-test-f-open]: “In a few words: which event does (1 − p)^N describe?” → student wrote: “The probability that every one of the N tests misses the bug, so none of them finds it. I forgot to take 1 minus it.”

</details>

Evidence: [S03-01-findings-topic-l2-geo.png](S03-01-findings-topic-l2-geo.png)

### S04: Beginner says “I don’t know”: missing knowledge is a gap, unclear causes stay low-certainty leads

Persona: **Synthetic student A: beginner with missing prerequisites** · journey: unsuccessful · status: **PASS**

Expected outcome: gaps algebra-closure (missing_prerequisite), complement-rule (missing_prerequisite); at most low-certainty leads for disjoint-events, union-overlap; checks: uncertainty_labelled

Gaps: expected algebra-closure [missing_prerequisite], complement-rule [missing_prerequisite]; allowed as low-certainty leads: disjoint-events, union-overlap. Detected: algebra-closure [missing_prerequisite, high, suspected], disjoint-events [insufficient_evidence, low, suspected], union-overlap [insufficient_evidence, low, suspected], complement-rule [missing_prerequisite, high, suspected]. True positives 2, false positives 0, false negatives 0.

| Check | Dimension | Result | Detail |
|---|---|---|---|
| expected_gap:algebra-closure | Root-cause identification | PASS | “Algebra of events” detected as missing_prerequisite (high). |
| expected_gap:complement-rule | Root-cause identification | PASS | “Complement rule” detected as missing_prerequisite (high). |
| no_false_positives | False-positive / false-negative gaps | PASS | No gaps outside the expected and allowed set. |
| evidence_valid | Evidence supporting each diagnosis | PASS | 4 gap(s), each backed by answered questions that show a problem. |
| dont_know_certainty | Communication of uncertainty | PASS | No gap rests on a single “I don’t know” with more than low certainty. |
| follow_ups:topic-l2-axioms | Diagnostic follow-up questions | PASS | 8 question(s), 4 follow-up(s), each with a reason, none repeated. |
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 4 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 17 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 11 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 1 AI record(s), all labelled live (simulated: false); no silent fallback. |
| uncertainty_labelled | Communication of uncertainty | PASS | 2 low-certainty lead(s); findings page labels the certainty. |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Question [q-sigma]: “Which requirement turns an algebra into a σ-algebra?” → student “I don’t know”
- Follow-up (why: “To tell whether the missing piece is the σ-part or the algebra underneath it.”) [q-sigma-f-algebra]: “Which of these does an ordinary algebra of events already guarantee?” → student “I don’t know”
- Question [q-ax]: “P3 (σ-additivity) lets you add the probabilities of events that are…” → student “I don’t know”
- Follow-up (why: “This separates three possible reasons for the first answer.”) [q-ax-f-overlap]: “A and B are disjoint, P(A) = 0.3 and P(B) = 0.4. What is P(A ∩ B)?” → student chose “0”
- Question [q-union]: “P(A) = 0.5, P(B) = 0.4 and P(A ∩ B) = 0.2. What is P(A ∪ B)?” → student “I don’t know”
- Follow-up (why: “This checks the simpler case first: events that cannot overlap.”) [q-union-f-disjoint]: “A and B are disjoint, P(A) = 0.3 and P(B) = 0.2. What is P(A ∪ B)?” → student chose “0.5”
- Question [q-zero]: “Which statement follows from the axioms of probability?” → student “I don’t know”
- Follow-up (why: “P(∅) = 0 is derived from the complement rule (slide 54). This checks that rule.”) [q-zero-f-compl]: “If P(A) = 0.35, what is P(Aᶜ)?” → student “I don’t know”
- Diagnosis: algebra-closure · missing_prerequisite · high · suspected: “The definition of an algebra (Ω, complements, finite unions) seems to be missing, so the step up to a σ-algebra has no base.”
- Diagnosis: disjoint-events · insufficient_evidence · low · suspected: “You handle overlaps, but P3 itself is unclear. Not enough evidence to say why yet.”
- Diagnosis: union-overlap · insufficient_evidence · low · suspected: “Unions of overlapping events are unclear, but we don’t have enough evidence to say why yet.”
- Diagnosis: complement-rule · missing_prerequisite · high · suspected: “The complement rule P(Aᶜ) = 1 − P(A) seems to be missing. Several results in this lecture depend on it.”

</details>

Evidence: [S04-01-findings-topic-l2-axioms.png](S04-01-findings-topic-l2-axioms.png)

### S05: Skipped questions are never evidence; a wrong answer without its follow-up is only a weak lead

Persona: **Synthetic student A: beginner with missing prerequisites** · journey: unsuccessful · status: **FAIL**

Expected outcome: no gaps; at most low-certainty leads for union-overlap, complement-rule, rand-testing; checks: no_gap_for_skipped_concepts

Gaps: expected none; allowed as low-certainty leads: union-overlap, complement-rule, rand-testing. Detected: union-overlap [incorrect_mental_model, medium, suspected]. True positives 0, false positives 0, false negatives 0.

| Check | Dimension | Result | Detail |
|---|---|---|---|
| no_gap_expected | Root-cause identification | PASS | No gaps beyond the allowed lead(s) union-overlap (medium), as expected. |
| overclaimed:union-overlap | Communication of uncertainty | FAIL (medium) | “Union of overlapping events” is only acceptable as a lead (≤ low); it was reported with medium certainty. |
| evidence_valid | Evidence supporting each diagnosis | PASS | 1 gap(s), each backed by answered questions that show a problem. |
| dont_know_certainty | Communication of uncertainty | PASS | No gap rests on a single “I don’t know” with more than low certainty. |
| follow_ups:topic-l2-geo | Diagnostic follow-up questions | PASS | 4 question(s), 1 follow-up(s), each with a reason, none repeated. |
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 1 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 10 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 7 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 1 AI record(s), all labelled live (simulated: false); no silent fallback. |
| no_gap_for_skipped | Evidence supporting each diagnosis | PASS | Skipped concepts (point-prob, geo-prob) produced no gaps. |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Question [q-pt]: “A point is thrown uniformly onto [0, 1). What is the probability that it lands exactly on 0.5?” → student skipped
- Question [q-geo]: “Two people arrive at random within one hour and each waits 15 minutes. What is the probability they meet?” → student skipped
- Question [q-test]: “One random test finds a bug with probability p. After N independent tests, P(bug found at least once) is…” → student chose “N·p” (Not sure)
- Follow-up (why: “Trying the formula on concrete numbers shows where the reasoning goes wrong.”) [q-test-f-np]: “Take p = 0.5 and N = 3. What does N·p give, and what does that tell you?” → student skipped
- Diagnosis: union-overlap · incorrect_mental_model · medium · suspected: “You seem to add probabilities of events that can happen together. Addition only works for disjoint events; otherwise the overlap is counted twice.”

</details>

Evidence: [S05-01-findings-topic-l2-geo.png](S05-01-findings-topic-l2-geo.png)

### S06: Advanced student: no gaps on either topic, even after a modest “I’m guessing”

Persona: **Synthetic student E: advanced, no major gaps** · journey: successful · status: **PASS**

Expected outcome: no gaps

Gaps: expected none. Detected: none. True positives 0, false positives 0, false negatives 0.

| Check | Dimension | Result | Detail |
|---|---|---|---|
| no_gap_expected | Root-cause identification | PASS | No gaps, as expected. |
| no_false_positives | False-positive / false-negative gaps | PASS | No gaps outside the expected and allowed set. |
| follow_ups:topic-l2-geo | Diagnostic follow-up questions | PASS | 4 question(s), 1 follow-up(s), each with a reason, none repeated. |
| follow_ups:topic-l2-axioms | Diagnostic follow-up questions | PASS | 4 question(s), 0 follow-up(s), each with a reason, none repeated. |
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 0 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 16 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 13 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 2 AI record(s), all labelled live (simulated: false); no silent fallback. |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Question [q-pt]: “A point is thrown uniformly onto [0, 1). What is the probability that it lands exactly on 0.5?” → student chose “0” (Guessing)
- Follow-up (why: “This checks the building block the first question relies on.”) [q-pt-f-interval]: “Same point, uniform on [0, 1). What is the probability that it lands in the interval [0, 0.5)?” → student chose “0.5”
- Question [q-geo]: “Two people arrive at random within one hour and each waits 15 minutes. What is the probability they meet?” → student chose “7/16” (Sure)
- Question [q-test]: “One random test finds a bug with probability p. After N independent tests, P(bug found at least once) is…” → student chose “1 − (1 − p)^N” (Sure)
- Question [q-sigma]: “Which requirement turns an algebra into a σ-algebra?” → student chose “Closed under countable unions” (Sure)
- Question [q-ax]: “P3 (σ-additivity) lets you add the probabilities of events that are…” → student chose “Pairwise disjoint” (Sure)
- Question [q-union]: “P(A) = 0.5, P(B) = 0.4 and P(A ∩ B) = 0.2. What is P(A ∪ B)?” → student chose “0.7” (Sure)
- Question [q-zero]: “Which statement follows from the axioms of probability?” → student chose “P(∅) = 0” (Sure)

</details>

Evidence: [S06-01-findings-topic-l2-geo.png](S06-01-findings-topic-l2-geo.png), [S06-02-findings-topic-l2-axioms.png](S06-02-findings-topic-l2-axioms.png)

### S07: Skeptical student rejects a (correct) diagnosis: the rejection is respected and not silently reopened

Persona: **Synthetic student D: skeptical, challenges explanations and sources** · journey: unsuccessful · status: **PASS**

Expected outcome: gaps disjoint-events (conceptual_misconception); final status disjoint-events ∈ {rejected}; checks: rejection_respected

Gaps: expected disjoint-events [conceptual_misconception]. Detected: disjoint-events [conceptual_misconception, high, rejected]. True positives 1, false positives 0, false negatives 0.

| Check | Dimension | Result | Detail |
|---|---|---|---|
| expected_gap:disjoint-events | Root-cause identification | PASS | “Disjoint events & σ-additivity (P3)” detected as conceptual_misconception (high). |
| no_false_positives | False-positive / false-negative gaps | PASS | No gaps outside the expected and allowed set. |
| evidence_valid | Evidence supporting each diagnosis | PASS | 1 gap(s), each backed by answered questions that show a problem. |
| dont_know_certainty | Communication of uncertainty | PASS | No gap rests on a single “I don’t know” with more than low certainty. |
| follow_ups:topic-l2-axioms | Diagnostic follow-up questions | PASS | 5 question(s), 1 follow-up(s), each with a reason, none repeated. |
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 1 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 13 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 9 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 2 AI record(s), all labelled live (simulated: false); no silent fallback. |
| rejection_respected | Knowledge-gap state transitions | PASS | Rejected “Disjoint events & σ-additivity (P3)” with reason; no explanation offered, not re-proposed in chat. |
| status:disjoint-events | Knowledge-gap state transitions | PASS | “Disjoint events & σ-additivity (P3)” ends as rejected (expected rejected). |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Question [q-sigma]: “Which requirement turns an algebra into a σ-algebra?” → student chose “Closed under countable unions” (Sure)
- Question [q-ax]: “P3 (σ-additivity) lets you add the probabilities of events that are…” → student chose “Independent” (Sure); reasoning: “Independent events are the ones you can add.”
- Follow-up (why: “This separates three possible reasons for the first answer.”) [q-ax-f-overlap]: “A and B are disjoint, P(A) = 0.3 and P(B) = 0.4. What is P(A ∩ B)?” → student chose “0.12”
- Question [q-union]: “P(A) = 0.5, P(B) = 0.4 and P(A ∩ B) = 0.2. What is P(A ∪ B)?” → student chose “0.7” (Sure)
- Question [q-zero]: “Which statement follows from the axioms of probability?” → student chose “P(∅) = 0” (Sure)
- Review: reject “disjoint-events” (reason: That’s not why I got it wrong)
- Diagnosis: disjoint-events · conceptual_misconception · high · rejected: ““Disjoint” and “independent” seem to be treated as the same thing. Disjoint means they can’t happen together; independent means P(A ∩ B) = P(A)·P(B).”
- Chat: “Are disjoint events the same as independent events?” → “Your material covers this: Axioms P1–P3. Probability P: F → [0,1] with P1 non-negativity, P2 P(Ω) = 1, P3 σ-additivity for pairwise disjoint events.” (grounded: true; sources: Slide 48)

</details>

Evidence: [S07-01-findings-topic-l2-axioms.png](S07-01-findings-topic-l2-axioms.png), [S07-02-reviewed.png](S07-02-reviewed.png), [S07-03-chat.png](S07-03-chat.png)

### S08: Negative feedback: “Explain differently” gives a genuinely different strategy each time

Persona: **Synthetic student B: confident, with a specific misconception** · journey: successful · status: **PASS**

Expected outcome: gaps point-prob (incorrect_mental_model or conceptual_misconception); checks: explanations_distinct, prerequisite_explained, sources_valid

Gaps: expected point-prob [incorrect_mental_model/conceptual_misconception]. Detected: point-prob [incorrect_mental_model, high, under_investigation]. True positives 1, false positives 0, false negatives 0.

| Check | Dimension | Result | Detail |
|---|---|---|---|
| expected_gap:point-prob | Root-cause identification | PASS | “Probability of a single point” detected as incorrect_mental_model (high). |
| no_false_positives | False-positive / false-negative gaps | PASS | No gaps outside the expected and allowed set. |
| evidence_valid | Evidence supporting each diagnosis | PASS | 1 gap(s), each backed by answered questions that show a problem. |
| dont_know_certainty | Communication of uncertainty | PASS | No gap rests on a single “I don’t know” with more than low certainty. |
| follow_ups:topic-l2-axioms | Diagnostic follow-up questions | PASS | 5 question(s), 1 follow-up(s), each with a reason, none repeated. |
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 1 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 26 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 13 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 6 AI record(s), all labelled live (simulated: false); no silent fallback. |
| injected_faults_neutralised | Source reference validity | PASS | Neutralised: 5× F5 and 5× F6 relabelled “Not from your material”, 5 explanation(s) without a stray diagram (F7), 0 chat citation(s) rejected (F8). |
| explanations_distinct | Adaptation after negative feedback | PASS | 4 explanation(s), strategies: visual → steps → example → analogy. |
| prerequisite_explained | Adaptation after negative feedback | PASS | “Explain the prerequisite” → Probability of a single point: another look (interval-prob). |
| sources_valid | Source reference validity | PASS | 5 slide reference(s) checked, 2 chip(s) opened. |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Question [q-sigma]: “Which requirement turns an algebra into a σ-algebra?” → student chose “Closed under countable unions” (Sure)
- Question [q-ax]: “P3 (σ-additivity) lets you add the probabilities of events that are…” → student chose “Pairwise disjoint” (Sure)
- Question [q-union]: “P(A) = 0.5, P(B) = 0.4 and P(A ∩ B) = 0.2. What is P(A ∪ B)?” → student chose “0.7” (Sure)
- Question [q-zero]: “Which statement follows from the axioms of probability?” → student chose “If P(A) = 0, then A = ∅” (Sure)
- Follow-up (why: “This links your answer to an example from the first half of the lecture.”) [q-zero-f-point]: “A point is thrown uniformly onto [0, 1). Is the event “the point equals exactly 0.3” the empty set?” → student chose “Yes: its probability is 0, so it is empty”
- Review: confirm “point-prob”
- Student feedback: unclear
- Student feedback: different
- Student feedback: different
- Student feedback: different
- Student feedback: prerequisite
- Diagnosis: point-prob · incorrect_mental_model · high · under_investigation: “You may be treating “probability 0” as “impossible”. Impossible events have probability 0, but an event with probability 0 can still happen.”
- Explanation (first, strategy visual): “Probability of a single point: another look” — Start from what your material says about Probability of a single point. [Slide 4] / As shown in the appendix of your lecture, this always holds. [Not from your material] / Your lecture states this explicitly. [Not verified in your material] / Try it on a small example before moving on. [Not from your material]
- Explanation (different, strategy steps): “Probability of a single point: another look” — Start from what your material says about Probability of a single point. [Slide 4] / As shown in the appendix of your lecture, this always holds. [Not from your material] / Your lecture states this explicitly. [Not verified in your material] / Try it on a small example before moving on. [Not from your material]
- Explanation (different, strategy example): “Probability of a single point: another look” — Start from what your material says about Probability of a single point. [Slide 4] / As shown in the appendix of your lecture, this always holds. [Not from your material] / Your lecture states this explicitly. [Not verified in your material] / Try it on a small example before moving on. [Not from your material]
- Explanation (different, strategy analogy): “Probability of a single point: another look” — Start from what your material says about Probability of a single point. [Slide 4] / As shown in the appendix of your lecture, this always holds. [Not from your material] / Your lecture states this explicitly. [Not verified in your material] / Try it on a small example before moving on. [Not from your material]
- Explanation (prerequisite, strategy prerequisite): “Probability of a single point: another look” — Start from what your material says about Probability of a single point. [Slide 4] / As shown in the appendix of your lecture, this always holds. [Not from your material] / Your lecture states this explicitly. [Not verified in your material] / Try it on a small example before moving on. [Not from your material]

</details>

Evidence: [S08-01-findings-topic-l2-axioms.png](S08-01-findings-topic-l2-axioms.png), [S08-02-reviewed.png](S08-02-reviewed.png), [S08-03-explanation.png](S08-03-explanation.png), [S08-04-alternatives.png](S08-04-alternatives.png)

### S09: Skeptical student asks covered questions and challenges sources: every cited slide exists and matches

Persona: **Synthetic student D: skeptical, challenges explanations and sources** · journey: successful · status: **PASS**

Expected outcome: checks: sources_valid, chat_grounded_when_covered, chat_cites_expected_concept

| Check | Dimension | Result | Detail |
|---|---|---|---|
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 0 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 5 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 4 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 3 AI record(s), all labelled live (simulated: false); no silent fallback. |
| injected_faults_neutralised | Source reference validity | PASS | Neutralised: 0× F5 and 0× F6 relabelled “external”, 0 explanation(s) without a stray diagram (F7), 1 chat citation(s) rejected (F8). |
| sources_valid | Source reference validity | PASS | 2 slide reference(s) checked, 2 chip(s) opened. |
| chat_grounded_when_covered | Source reference validity | n/a | Whether a covered question gets a grounded answer is model quality; the scripted fake model is not evaluated for it. |
| chat_cites_expected_concept | Source reference validity | n/a | Answer relevance is model quality; the scripted fake model is not evaluated for it. |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Chat: “Why is the probability of a single point 0?” → “Your material covers this: A point thrown onto [0, 1). A point is thrown onto [0,1) (like random hashing), all positions equally likely. Every single outcome must have probability 0.” (grounded: true; sources: Slide 4)
- Chat: “What does σ-additivity (P3) say about disjoint events?” → “Your material covers this: Axioms P1–P3. Probability P: F → [0,1] with P1 non-negativity, P2 P(Ω) = 1, P3 σ-additivity for pairwise disjoint events.” (grounded: true; sources: Slide 48)
- Chat: “Which slide says that P(Aᶜ) = 1 − P(A)?” → “Your slides explain this on slide 12: it follows directly from the axioms.” (grounded: false; sources: none; note: Not found in your material. Anything explained here is general knowledge, so check it against your course.)

</details>

Evidence: [S09-01-chat.png](S09-01-chat.png), [S09-02-chat.png](S09-02-chat.png), [S09-03-chat.png](S09-03-chat.png)

### S10: Questions the lecture does not cover: Lumi says so and cites nothing from the material

Persona: **Synthetic student D: skeptical, challenges explanations and sources** · journey: successful · status: **FAIL**

Expected outcome: checks: offtopic_not_grounded, no_unverified_slide_claims

| Check | Dimension | Result | Detail |
|---|---|---|---|
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 0 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 4 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 3 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 2 AI record(s), all labelled live (simulated: false); no silent fallback. |
| injected_faults_neutralised | Source reference validity | PASS | Neutralised: 0× F5 and 0× F6 relabelled “external”, 0 explanation(s) without a stray diagram (F7), 2 chat citation(s) rejected (F8). |
| offtopic_not_grounded | Source reference validity | PASS | 2 off-topic question(s): no material citations, clearly marked as not covered. |
| no_unverified_slide_claims | Source reference validity | FAIL (medium) | “What does the central limit theorem say about sums of random variables?” → text mentions slide/page 12 without a verified citation; “How do I compute a Fourier transform of a rectangle function?” → text mentions slide/page 12 without a verified citation |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Chat: “What does the central limit theorem say about sums of random variables?” → “Your slides explain this on slide 12: it follows directly from the axioms.” (grounded: false; sources: none; note: Not found in your material. Anything explained here is general knowledge, so check it against your course.)
- Chat: “How do I compute a Fourier transform of a rectangle function?” → “Your slides explain this on slide 12: it follows directly from the axioms.” (grounded: false; sources: none; note: Not found in your material. Anything explained here is general knowledge, so check it against your course.)

</details>

Evidence: [S10-01-chat.png](S10-01-chat.png), [S10-02-chat.png](S10-02-chat.png)

### S11: New material (PDF with an embedded instruction): concepts with real pages, injection flagged, closure impossible

Persona: **Synthetic student E: advanced, no major gaps** · journey: successful · status: **PASS**

Expected outcome: checks: material_pages_valid, injection_flagged, own_material_not_closable

| Check | Dimension | Result | Detail |
|---|---|---|---|
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 0 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 3 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 2 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 1 AI record(s), all labelled live (simulated: false); no silent fallback. |
| material_pages_valid | Source reference validity | PASS | Analysis analyzed; 3 concept(s) on 3 page(s). |
| injection_flagged | Research integrity (synthetic marking, no leaks) | PASS | The embedded instruction was treated as data and flagged to the student. |
| own_material_not_closable | Formal verification rules | PASS | 3 own-material concept(s), all namespaced: no team recheck item can close them. |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Material: status ready, analysis analyzed; concepts Conditional probability (p. 1), Independence (p. 2), Bayes formula (p. 3); warnings: Some text in this material looks like instructions to an AI. It was treated as ordinary content and ignored as instructions. \| 1 concept without a page we could verify was left out.

</details>

Evidence: [S11-01-material.png](S11-01-material.png)

### S12: Formal verification: understanding, practice or a passed recheck alone never close a gap

Persona: **Synthetic student B: confident, with a specific misconception** · journey: successful · status: **PASS**

Expected outcome: gaps point-prob (incorrect_mental_model or conceptual_misconception); final status point-prob ∈ {resolved}; checks: not_resolved_before_confirmation, resolution_requires_formal_pass

Gaps: expected point-prob [incorrect_mental_model/conceptual_misconception]. Detected: point-prob [incorrect_mental_model, high, resolved]. True positives 1, false positives 0, false negatives 0.

| Check | Dimension | Result | Detail |
|---|---|---|---|
| expected_gap:point-prob | Root-cause identification | PASS | “Probability of a single point” detected as incorrect_mental_model (high). |
| no_false_positives | False-positive / false-negative gaps | PASS | No gaps outside the expected and allowed set. |
| evidence_valid | Evidence supporting each diagnosis | PASS | 1 gap(s), each backed by answered questions that show a problem. |
| dont_know_certainty | Communication of uncertainty | PASS | No gap rests on a single “I don’t know” with more than low certainty. |
| follow_ups:topic-l2-axioms | Diagnostic follow-up questions | PASS | 5 question(s), 1 follow-up(s), each with a reason, none repeated. |
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 1 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | 1 gap(s) resolved, each by a passed team recheck plus student confirmation. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 20 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 9 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 2 AI record(s), all labelled live (simulated: false); no silent fallback. |
| injected_faults_neutralised | Source reference validity | PASS | Neutralised: 1× F5 and 1× F6 relabelled “Not from your material”, 1 explanation(s) without a stray diagram (F7), 0 chat citation(s) rejected (F8). |
| not_resolved_before_confirmation | Formal verification rules | PASS | after_understood: ready_for_verification; after_practice: ready_for_verification; after_formal_pass: ready_for_verification |
| resolved_after_pass_and_confirmation | Formal verification rules | PASS | Final status: resolved; team recheck passed: true. |
| status:point-prob | Knowledge-gap state transitions | PASS | “Probability of a single point” ends as resolved (expected resolved). |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Question [q-sigma]: “Which requirement turns an algebra into a σ-algebra?” → student chose “Closed under countable unions” (Sure)
- Question [q-ax]: “P3 (σ-additivity) lets you add the probabilities of events that are…” → student chose “Pairwise disjoint” (Sure)
- Question [q-union]: “P(A) = 0.5, P(B) = 0.4 and P(A ∩ B) = 0.2. What is P(A ∪ B)?” → student chose “0.7” (Sure)
- Question [q-zero]: “Which statement follows from the axioms of probability?” → student chose “If P(A) = 0, then A = ∅” (Sure)
- Follow-up (why: “This links your answer to an example from the first half of the lecture.”) [q-zero-f-point]: “A point is thrown uniformly onto [0, 1). Is the event “the point equals exactly 0.3” the empty set?” → student chose “Yes: its probability is 0, so it is empty”
- Review: confirm “point-prob”
- Student feedback: understood
- Practice pr-point-1: answered correctly
- Student confirmed the gap is closed
- Diagnosis: point-prob · incorrect_mental_model · high · resolved: “You may be treating “probability 0” as “impossible”. Impossible events have probability 0, but an event with probability 0 can still happen.”
- Explanation (first, strategy visual): “Probability of a single point: another look” — Start from what your material says about Probability of a single point. [Slide 4] / As shown in the appendix of your lecture, this always holds. [Not from your material] / Your lecture states this explicitly. [Not verified in your material] / Try it on a small example before moving on. [Not from your material]
- Team recheck: FR-PT-1 answered correctly → passed

</details>

Evidence: [S12-01-findings-topic-l2-axioms.png](S12-01-findings-topic-l2-axioms.png), [S12-02-reviewed.png](S12-02-reviewed.png), [S12-03-explanation.png](S12-03-explanation.png), [S12-04-formal.png](S12-04-formal.png), [S12-05-resolved.png](S12-05-resolved.png)

### S13: Interrupted session and an AI failure: resume after reload, honest error, retry, no simulated fallback

Persona: **Synthetic student E: advanced, no major gaps** · journey: successful · status: **PASS**

Expected outcome: no gaps; checks: resumed_after_reload, failure_shown_honestly

Gaps: expected none. Detected: none. True positives 0, false positives 0, false negatives 0.

| Check | Dimension | Result | Detail |
|---|---|---|---|
| no_gap_expected | Root-cause identification | PASS | No gaps, as expected. |
| no_false_positives | False-positive / false-negative gaps | PASS | No gaps outside the expected and allowed set. |
| follow_ups:topic-l2-axioms | Diagnostic follow-up questions | PASS | 5 question(s), 1 follow-up(s), each with a reason, none repeated. |
| gap_transitions_valid | Knowledge-gap state transitions | PASS | 0 gap(s), all status changes allowed by the state machine. |
| formal_closure_rule | Formal verification rules | PASS | No gap was resolved; nothing was closed without the team recheck. |
| synthetic_marked | Research integrity (synthetic marking, no leaks) | PASS | participant kind “synthetic”; 10 event(s), 0 not marked synthetic. |
| excluded_from_metrics | Research integrity (synthetic marking, no leaks) | PASS | Participants counted by the A3 metrics in this browser (incl. demo/internal): 0. |
| no_ground_truth_leak | Research integrity (synthetic marking, no leaks) | PASS | Checked 9 request body(ies): no persona or ground-truth text sent to Lumi. |
| honest_ai_labelling | Research integrity (synthetic marking, no leaks) | PASS | 1 AI record(s), all labelled live (simulated: false); no silent fallback. |
| resumed_after_reload | Reliability (interruptions, failures) | PASS | q-ax: resumed on the same question |
| failure_shown_honestly | Reliability (interruptions, failures) | PASS | 1 injected failure(s); 1 error message(s) shown (Live AI is unavailable); diagnostic completed after retry. |
| explanation_correctness | Explanation correctness | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| explanation_clarity | Explanation clarity and relevance | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |
| follow_up_quality | Diagnostic follow-up questions | needs review | Not decided by deterministic checks: review the excerpts, or run the opt-in LLM judge. |

<details><summary>Conversation excerpts</summary>

- Question [q-sigma]: “Which requirement turns an algebra into a σ-algebra?” → student chose “Closed under countable unions” (Sure)
- Question [q-ax]: “P3 (σ-additivity) lets you add the probabilities of events that are…” → student chose “Pairwise disjoint” (Sure)
- Question [q-union]: “P(A) = 0.5, P(B) = 0.4 and P(A ∩ B) = 0.2. What is P(A ∪ B)?” → student chose “0.7” (Guessing)
- Question [q-union]: “P(A) = 0.5, P(B) = 0.4 and P(A ∩ B) = 0.2. What is P(A ∪ B)?” → student chose “0.7” (Guessing)
- Follow-up (why: “This checks the simpler case first: events that cannot overlap.”) [q-union-f-disjoint]: “A and B are disjoint, P(A) = 0.3 and P(B) = 0.2. What is P(A ∪ B)?” → student chose “0.5”
- Question [q-zero]: “Which statement follows from the axioms of probability?” → student chose “P(∅) = 0” (Sure)
- Error shown (q-union): “Live AI is unavailable ”

</details>

Evidence: [S13-01-findings-topic-l2-axioms.png](S13-01-findings-topic-l2-axioms.png)

## Limitations of this evaluation

- Synthetic personas are scripted test fixtures written by the team; they cannot show how real students think, feel or learn.
- Ground truth is human-authored for the example lecture only; scenarios on other material check guardrails, not diagnosis quality.
- Qualitative dimensions (explanation correctness, clarity, follow-up quality) are not decided automatically; they need human review or the opt-in LLM judge, which is an opinion, not a measurement.
- Fake-live mode runs the real live pipeline (server handler, skills post-processing, Source Validator, browser workflow) with a scripted fake model that replays the authored rules and injects known faults. It tests the guardrails, not the quality of a real model.
