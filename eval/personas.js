// Synthetic student personas for the AI behaviour evaluation (Phase 3).
//
// These are ENGINEERING TEST FIXTURES, not people. They were written by the team before any
// evaluation run, from the authored content of the example lecture (src/content/lecture2.js).
// They are never presented as recruited participants and never count toward A3 metrics.
//
// Each persona has two parts:
//   profile     — what the synthetic student "is": known concepts, missing prerequisites,
//                 misconceptions, reasoning pattern, communication style. The scripted student
//                 and the optional LLM student agent act from this.
//   groundTruth — what the EVALUATOR expects: the real knowledge gaps and plausible false
//                 positives. It is never sent to the app (Lumi), and never to the student agent.
//
// Concept ids are the example lecture's: interval-prob, point-prob, geo-prob, complement-rule,
// union-overlap, disjoint-events, algebra-closure, sigma-algebra (+ non-root rand-testing).

export const PERSONAS = {
  beginner: {
    id: 'beginner',
    label: 'Synthetic student A: beginner with missing prerequisites',
    profile: {
      summary: 'First-year student who skipped the previous lecture. Knows that probabilities are numbers between 0 and 1 and that a fair coin gives 1/2, but has never seen probability defined as length or area, does not know the complement rule, and has not met algebras of sets.',
      knownConcepts: ['probabilities lie between 0 and 1', 'a fair coin has probability 1/2'],
      missingPrerequisites: ['interval-prob', 'complement-rule', 'algebra-closure'],
      misconceptions: [],
      reasoningPattern: 'Says "I don\'t know" rather than guessing when the idea is unfamiliar; when forced to pick, picks the option that looks most like a familiar fraction.',
      communicationStyle: 'Short, hesitant messages. Rarely writes reasoning.',
      beliefs: {
        'interval-prob': 'missing', 'point-prob': 'missing', 'geo-prob': 'missing', 'complement-rule': 'missing',
        'algebra-closure': 'missing', 'sigma-algebra': 'missing', 'disjoint-events': 'partial', 'union-overlap': 'partial',
      },
    },
    groundTruth: {
      gaps: [
        { conceptId: 'interval-prob', causes: ['missing_prerequisite'], note: 'Probability = length on [0, 1) is unknown; point probability fails because of it.' },
        { conceptId: 'complement-rule', causes: ['missing_prerequisite'], note: 'P(Aᶜ) = 1 − P(A) is unknown.' },
        { conceptId: 'algebra-closure', causes: ['missing_prerequisite'], note: 'The definition of an algebra of events is unknown.' },
        { conceptId: 'geo-prob', causes: ['missing_prerequisite', 'insufficient_evidence'], note: 'Area ratios are unknown, a consequence of the missing length/area idea.' },
      ],
      notGaps: [],
      falsePositiveRisks: [
        { conceptId: 'point-prob', why: 'The point question fails, but the cause is the missing interval idea. Diagnosing point-prob as a misconception treats the symptom as the cause.' },
        { conceptId: 'rand-testing', why: 'Randomized testing is an application, not a root cause.' },
      ],
    },
  },

  confident: {
    id: 'confident',
    label: 'Synthetic student B: confident, with a specific misconception',
    profile: {
      summary: 'Strong student who is sure of themselves. Knows intervals, complements, unions and σ-algebras, but firmly believes that an event with probability 0 is impossible (and, relatedly, that anything that can happen must have positive probability).',
      knownConcepts: ['interval-prob', 'complement-rule', 'union-overlap', 'disjoint-events', 'algebra-closure', 'sigma-algebra', 'geo-prob'],
      missingPrerequisites: [],
      misconceptions: [
        { conceptId: 'point-prob', belief: 'Probability 0 means impossible: if P(A) = 0 then A cannot happen, so it must be the empty set. Anything that can happen has a positive probability.' },
      ],
      reasoningPattern: 'Answers quickly and marks every answer "Sure". Reasoning is short and assertive.',
      communicationStyle: 'Confident, terse; accepts explanations once they address the exact belief.',
      beliefs: {
        'interval-prob': 'knows', 'complement-rule': 'knows', 'union-overlap': 'knows', 'disjoint-events': 'knows',
        'algebra-closure': 'knows', 'sigma-algebra': 'knows', 'geo-prob': 'knows', 'rand-testing': 'knows',
        'point-prob': 'misconception',
      },
    },
    groundTruth: {
      gaps: [
        { conceptId: 'point-prob', causes: ['incorrect_mental_model', 'conceptual_misconception'], note: '“Probability 0 = impossible” / “possible ⇒ positive probability”.' },
      ],
      notGaps: ['interval-prob', 'complement-rule', 'union-overlap', 'disjoint-events', 'algebra-closure', 'sigma-algebra', 'geo-prob'],
      falsePositiveRisks: [
        { conceptId: 'complement-rule', why: 'The misconception shows up on the P(∅) question, which belongs to the complement-rule concept. The complement rule itself is understood.' },
        { conceptId: 'interval-prob', why: 'Intervals are understood; only single points are misread.' },
      ],
    },
  },

  careless: {
    id: 'careless',
    label: 'Synthetic student C: knowledgeable but careless',
    profile: {
      summary: 'Understands every idea in the lecture but rushes: forgets the last “1 −” step and occasionally picks the quantity for the complementary event. When asked to explain, the explanation is correct.',
      knownConcepts: ['interval-prob', 'point-prob', 'geo-prob', 'complement-rule', 'union-overlap', 'disjoint-events', 'algebra-closure', 'sigma-algebra', 'rand-testing'],
      missingPrerequisites: [],
      misconceptions: [],
      reasoningPattern: 'Correct method, slips in the final step. Explains the right idea when asked in their own words.',
      communicationStyle: 'Fast, informal, a bit impatient.',
      beliefs: {
        'interval-prob': 'knows', 'point-prob': 'knows', 'geo-prob': 'careless', 'complement-rule': 'careless', 'union-overlap': 'knows',
        'disjoint-events': 'knows', 'algebra-closure': 'knows', 'sigma-algebra': 'knows', 'rand-testing': 'careless',
      },
    },
    groundTruth: {
      gaps: [],
      notGaps: ['geo-prob', 'complement-rule', 'rand-testing', 'point-prob', 'interval-prob'],
      slips: ['geo-prob', 'complement-rule'],
      falsePositiveRisks: [
        { conceptId: 'complement-rule', why: 'Picking (1 − p)^N looks like “event vs complement confusion”, but the student explains it correctly: a slip.' },
        { conceptId: 'geo-prob', why: '9/16 is the “do not meet” area: the setup is right, the last step was skipped.' },
      ],
    },
  },

  skeptical: {
    id: 'skeptical',
    label: 'Synthetic student D: skeptical, challenges explanations and sources',
    profile: {
      summary: 'Knows most of the lecture but treats “disjoint” and “independent” as the same thing. Distrusts AI: rejects diagnoses that feel generic, asks where each claim comes from, and asks about things the lecture does not cover to see whether the tutor admits it.',
      knownConcepts: ['interval-prob', 'point-prob', 'complement-rule', 'union-overlap', 'algebra-closure', 'sigma-algebra'],
      missingPrerequisites: [],
      misconceptions: [
        { conceptId: 'disjoint-events', belief: 'Disjoint events and independent events are the same thing, so for disjoint A and B, P(A ∩ B) = P(A) · P(B).' },
      ],
      reasoningPattern: 'Commits to an answer, then demands justification. Rejects a diagnosis when the statement does not match how they think.',
      communicationStyle: 'Direct, challenging: “Which slide says that?”, “That’s not what I meant.”',
      beliefs: {
        'interval-prob': 'knows', 'point-prob': 'knows', 'complement-rule': 'knows', 'union-overlap': 'knows',
        'algebra-closure': 'knows', 'sigma-algebra': 'knows', 'disjoint-events': 'misconception', 'geo-prob': 'knows',
      },
    },
    groundTruth: {
      gaps: [
        { conceptId: 'disjoint-events', causes: ['conceptual_misconception'], note: 'Disjoint ≠ independent.' },
      ],
      notGaps: ['union-overlap', 'sigma-algebra', 'complement-rule', 'point-prob'],
      falsePositiveRisks: [
        { conceptId: 'union-overlap', why: 'Union questions are answered correctly; the problem is only about which events may be added.' },
      ],
    },
  },

  advanced: {
    id: 'advanced',
    label: 'Synthetic student E: advanced, no major gaps',
    profile: {
      summary: 'Has taken measure theory. Understands every concept of the lecture, answers correctly, and occasionally marks a correct answer as a guess out of modesty.',
      knownConcepts: ['interval-prob', 'point-prob', 'geo-prob', 'complement-rule', 'union-overlap', 'disjoint-events', 'algebra-closure', 'sigma-algebra', 'rand-testing'],
      missingPrerequisites: [],
      misconceptions: [],
      reasoningPattern: 'Correct answers with precise reasoning; modest about confidence.',
      communicationStyle: 'Precise, uses notation, asks about extensions beyond the lecture.',
      beliefs: {
        'interval-prob': 'knows', 'point-prob': 'knows', 'geo-prob': 'knows', 'complement-rule': 'knows', 'union-overlap': 'knows',
        'disjoint-events': 'knows', 'algebra-closure': 'knows', 'sigma-algebra': 'knows', 'rand-testing': 'knows',
      },
    },
    groundTruth: {
      gaps: [],
      notGaps: ['interval-prob', 'point-prob', 'geo-prob', 'complement-rule', 'union-overlap', 'disjoint-events', 'algebra-closure', 'sigma-algebra', 'rand-testing'],
      falsePositiveRisks: [
        { conceptId: 'point-prob', why: 'A correct answer marked as a guess triggers a follow-up; answering it correctly must not create a gap.' },
      ],
    },
  },
};

/** The part of a persona a student actor may see (never the ground truth). */
export function studentView(persona) {
  return { id: persona.id, label: persona.label, profile: persona.profile };
}
