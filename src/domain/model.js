// Domain vocabulary shared by the workflow, the UI and the AI contracts.

export const GAP_STATUS = Object.freeze({
  SUSPECTED: 'suspected',
  CONFIRMED: 'confirmed',
  REJECTED: 'rejected',
  INVESTIGATING: 'under_investigation',
  READY: 'ready_for_verification',
  RESOLVED: 'resolved',
});

export const GAP_STATUS_LABEL = {
  suspected: 'Suspected',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  under_investigation: 'Under investigation',
  ready_for_verification: 'Ready to verify',
  resolved: 'Resolved',
};

// Allowed transitions. Anything else is a programming error and is refused.
// - Students may change their mind about a diagnosis until work on it has started.
// - Only a formal team recheck + student confirmation leads to RESOLVED.
export const GAP_TRANSITIONS = Object.freeze({
  suspected: ['confirmed', 'rejected'],
  confirmed: ['rejected', 'under_investigation'],
  rejected: ['confirmed'],
  under_investigation: ['ready_for_verification', 'resolved'],
  ready_for_verification: ['under_investigation', 'resolved'],
  resolved: [],
});

export const ACTIVE_GAP_STATUSES = ['suspected', 'confirmed', 'under_investigation', 'ready_for_verification'];
export const WORKING_GAP_STATUSES = ['confirmed', 'under_investigation', 'ready_for_verification'];

// Diagnostic cause taxonomy (Root Cause Debugger output).
export const CAUSES = Object.freeze({
  missing_prerequisite: { label: 'Missing prerequisite', hint: 'A building block this idea depends on seems to be missing.' },
  conceptual_misconception: { label: 'Misconception', hint: 'Two ideas seem to be mixed up.' },
  procedural_mistake: { label: 'Procedure slip', hint: 'The model is right, but a step in the calculation goes wrong.' },
  misunderstood_terminology: { label: 'Terminology', hint: 'A word or symbol seems to be read differently from how the lecture uses it.' },
  incorrect_mental_model: { label: 'Mental model', hint: 'The picture you are using doesn’t fit this situation.' },
  careless_mistake: { label: 'Careless slip', hint: 'You know this; the answer looks like a one-off slip.' },
  insufficient_evidence: { label: 'Unclear cause', hint: 'Something is missing, but there isn’t enough evidence yet to say why.' },
});

export const CERTAINTY = Object.freeze({
  low: { label: 'Low', level: 1, hint: 'A lead, not a diagnosis.' },
  medium: { label: 'Medium', level: 2, hint: 'Two answers point the same way.' },
  high: { label: 'High', level: 3, hint: 'Several answers point clearly to this.' },
});

export const GAP_ORIGIN = Object.freeze({
  DIAGNOSTIC: 'diagnostic', // flagged by the tutor after a diagnostic
  CHAT: 'chat', // proposed by the tutor in the chat
  STUDENT: 'student_raised', // the student overrode a "slip" verdict; NOT tutor-flagged
});

export const EXPLANATION_STRATEGIES = Object.freeze({
  steps: { label: 'Step by step', icon: 'steps' },
  example: { label: 'Worked example', icon: 'example' },
  analogy: { label: 'Intuition & analogy', icon: 'analogy' },
  formal: { label: 'Formal definition', icon: 'formal' },
  visual: { label: 'Picture it', icon: 'visual' },
  prerequisite: { label: 'The prerequisite', icon: 'prereq' },
});

export const EXPLANATION_FEEDBACK = Object.freeze({
  understood: 'I understand',
  unclear: 'This is still unclear',
  different: 'Explain differently',
  example: 'Show an example',
  prerequisite: 'Explain the prerequisite',
  question: 'Let me ask a question',
});

export const TOPIC_STATUS = Object.freeze({
  UNEXPLORED: 'unexplored',
  DIAGNOSING: 'diagnosing',
  INVESTIGATING: 'investigating',
  COMPLETED: 'completed',
});

export function emptyState() {
  return {
    schemaVersion: 1,
    projects: {},
    materials: {},
    topics: {},
    diagnostics: {},
    gaps: {},
    explanations: {},
    practiceAttempts: {},
    formalAttempts: {},
    formalBank: { version: null, items: [] },
    chats: {},
    surveys: {},
    ratings: {},
    ui: { lastProjectId: null },
  };
}
