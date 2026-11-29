// Practice tasks come from an authored bank, not from a model (A2 scope cut: students distrust
// AI-generated exercises). Used by the demo provider and, unchanged, in live mode, so turning on
// live AI never introduces AI-generated practice. Tasks were drafted for the example lecture;
// concepts from the student's own material have no authored practice.

import { AIServiceError } from '../service.js';

export function createPracticeBank({ config, content }) {
  const tasks = content.practiceTasks || [];
  const known = new Set(Object.keys(content.concepts || {}));
  return {
    generatePracticeTask({ gap, triedTaskIds }) {
      if (!config.practice.enabled) return { task: null, reason: 'disabled' };
      if (!known.has(gap.conceptId)) return { task: null, reason: 'none_authored' };
      const t = tasks.find((p) => p.conceptId === gap.conceptId && !triedTaskIds.includes(p.id));
      if (!t) return { task: null, reason: tasks.some((p) => p.conceptId === gap.conceptId) ? 'exhausted' : 'none_authored' };
      return { task: { id: t.id, conceptId: t.conceptId, prompt: t.prompt, options: t.options.map((o) => ({ ...o })), provenance: 'demo_draft' }, reason: null };
    },
    evaluatePracticeAnswer({ taskId, choiceId }) {
      const t = tasks.find((p) => p.id === taskId);
      if (!t) throw new AIServiceError('invalid_request', 'Unknown practice task');
      const correct = choiceId === t.correct;
      return { taskId, correct, correctChoiceId: correct ? t.correct : null, feedback: correct ? t.feedback.right : t.feedback.wrong };
    },
  };
}

export const PRACTICE_OPERATIONS = ['generatePracticeTask', 'evaluatePracticeAnswer'];
