// Demo ("mock") AI provider. It simulates every AI operation with deterministic rules and the
// team-prepared Lecture 2 content, using exactly the same contracts as the live backend.
// Every response is labelled { simulated: true }. It refuses to "analyze" anything it does not
// actually know, instead of pretending.

import * as L2 from '../../content/lecture2.js';
import { AIServiceError } from '../service.js';

const DEMO_ONLY = 'Demo mode only knows the example lecture. Analyzing your own material needs the live AI backend, which isn’t connected yet.';

export function createMockProvider({ config, content = L2, random = Math.random } = {}) {
  const { questions, misconceptions, concepts, explanations, practiceTasks, chatKnowledge, slides, topics } = content;
  const materialId = content.EXAMPLE_MATERIAL_ID;
  const topicById = Object.fromEntries(topics.map((t) => [t.id, t]));
  const STRATEGY_ORDER = ['steps', 'example', 'visual', 'analogy', 'formal'];
  const PREFERRED = {
    missing_prerequisite: 'steps',
    incorrect_mental_model: 'visual',
    conceptual_misconception: 'steps',
    procedural_mistake: 'example',
    misunderstood_terminology: 'formal',
    insufficient_evidence: 'steps',
    careless_mistake: 'example',
  };

  const src = (page) => ({ kind: 'material', materialId, page, label: `Slide ${page}` });
  const ext = (label = 'Not from your slides') => ({ kind: 'external', materialId: null, page: null, label });

  function publicQuestion(q, idKey) {
    return {
      id: idKey, kind: q.kind, prompt: q.prompt,
      ...(q.options ? { options: q.options.map((o) => ({ id: o.id, text: o.text })) } : {}),
      placeholder: q.placeholder || null,
      conceptId: q.conceptId || null,
      purpose: q.purpose || null,
      origin: q.origin,
    };
  }

  function evaluate(qid, q, answer) {
    const conf = answer.confidence === 'guess' ? ' (said: guessing)' : answer.confidence === 'unsure' ? ' (said: not sure)' : '';
    if (answer.skipped) return { questionId: qid, outcome: 'skipped', trigger: null, observation: 'skipped this question', assessedBy: 'none' };
    if (answer.dontKnow) return { questionId: qid, outcome: 'dont_know', trigger: 'dont_know', observation: 'answered “I don’t know”', assessedBy: 'none' };
    if (q.kind === 'open') {
      const t = (answer.text || '').toLowerCase();
      const ok = q.rubric.consistent.some((k) => t.includes(k));
      return { questionId: qid, outcome: ok ? 'open_consistent' : 'open_unclear', trigger: ok ? 'consistent' : 'unclear', observation: (ok ? q.observe.consistent : q.observe.unclear), assessedBy: 'keyword_rubric' };
    }
    const correct = answer.choiceId === q.correct;
    const observation = (q.observe?.[answer.choiceId] || 'answered') + conf;
    if (q.parent) return { questionId: qid, outcome: correct ? 'correct' : 'incorrect', trigger: answer.choiceId, observation, assessedBy: 'answer_key' };
    if (correct) return { questionId: qid, outcome: 'correct', trigger: answer.confidence === 'guess' ? 'guess' : null, observation, assessedBy: 'answer_key' };
    return { questionId: qid, outcome: 'incorrect', trigger: answer.choiceId, observation, assessedBy: 'answer_key' };
  }

  function nextCore(topicId, coreIds, askedIds) {
    const next = coreIds.find((id) => !askedIds.includes(id));
    if (!next) return { type: 'complete', reason: null, parentQuestionId: null, whyAsked: null, question: null };
    return { type: 'question', reason: 'core', parentQuestionId: null, whyAsked: null, question: publicQuestion(questions[next], next) };
  }

  function followUp(parentId, trigger) {
    const parent = questions[parentId];
    const probeId = trigger && parent?.routes?.[trigger];
    if (!probeId) return null;
    const probe = questions[probeId];
    return { type: 'question', reason: 'follow_up', parentQuestionId: parentId, whyAsked: probe.whyAsked || null, question: publicQuestion(probe, probeId) };
  }

  function conceptSources(conceptId) {
    return (concepts[conceptId]?.slides || []).slice(0, 3).map(src);
  }

  function hypothesisFrom(result, { core, coreAnswer, probeAnswer, certaintyOverride }) {
    const evidence = [coreAnswer, probeAnswer].filter(Boolean).map((a) => ({ answerId: a.answerId, questionId: a.questionId, observation: a.evaluation?.observation || 'answered' }));
    if (result.type === 'note') {
      return { type: 'note', conceptId: core.conceptId, note: result.note, noteKind: 'guess_ok', evidence, sources: [] };
    }
    if (result.type === 'slip') {
      return { type: 'slip', conceptId: result.conceptId, symptomConceptId: core.conceptId, cause: 'careless_mistake', note: result.note, evidence, sources: conceptSources(result.conceptId) };
    }
    const mc = misconceptions[result.misconception];
    return {
      type: 'gap',
      conceptId: mc.conceptId,
      symptomConceptId: core.conceptId,
      misconceptionId: result.misconception,
      cause: mc.cause,
      statement: mc.statement,
      certainty: certaintyOverride || result.certainty,
      evidence,
      sources: conceptSources(mc.conceptId),
    };
  }

  function probeKey(probe, ans) {
    if (ans.dontKnow) return ['dont_know'];
    if (probe.kind === 'open') return [ans.evaluation?.trigger || 'unclear'];
    return [ans.choiceId, ans.choiceId === probe.correct ? 'correct' : 'incorrect'];
  }

  function identify(answers) {
    const hypotheses = [];
    for (const a of answers.filter((x) => x.reason === 'core')) {
      const core = questions[a.questionId];
      if (!core || a.skipped) continue; // unanswered questions never produce hypotheses
      const trigger = a.evaluation?.trigger ?? null;
      if (a.evaluation?.outcome === 'correct' && !trigger) {
        hypotheses.push({ type: 'note', conceptId: core.conceptId, noteKind: 'solid', note: 'Answered correctly' + (a.confidence === 'unsure' ? ', though you weren’t sure.' : '.'), evidence: [{ answerId: a.answerId, questionId: a.questionId, observation: a.evaluation.observation }], sources: [] });
        continue;
      }
      const probeAns = answers.find((x) => x.parentQuestionId === a.questionId && !x.skipped);
      if (probeAns) {
        const probe = questions[probeAns.questionId];
        const keys = probeKey(probe, probeAns);
        const rule = probe.rules.find((r) => r.parent.includes(trigger) && r.probe.some((p) => keys.includes(p)));
        if (rule) hypotheses.push(hypothesisFrom(rule.result, { core, coreAnswer: a, probeAnswer: probeAns }));
        continue;
      }
      // Follow-up skipped or never asked: a wrong core answer is still a weak symptom.
      const fb = core.fallback?.[trigger];
      if (fb) hypotheses.push(hypothesisFrom({ type: 'gap', misconception: fb }, { core, coreAnswer: a, certaintyOverride: 'low' }));
    }
    return hypotheses;
  }

  function availableStrategies(conceptId) {
    const ex = explanations[conceptId];
    if (!ex) return [];
    const list = STRATEGY_ORDER.filter((s) => (s === 'visual' ? !!ex.visual : Array.isArray(ex[s]) && ex[s].length));
    if (concepts[conceptId]?.prerequisites?.some((p) => explanations[p])) list.push('prerequisite');
    return list;
  }

  function buildExplanation(gap, strategy, { exhausted = false } = {}) {
    const conceptId = gap.conceptId;
    const ex = explanations[conceptId];
    const concept = concepts[conceptId];
    const prereqId = (concept.prerequisites || []).find((p) => explanations[p]) || null;
    let rawBlocks;
    let title;
    let diagram = null;
    let focus = ex.focus?.[gap.misconceptionId] || null;
    let explainedConcept = conceptId;
    if (strategy === 'prerequisite' && prereqId) {
      rawBlocks = explanations[prereqId].steps;
      title = `First, the prerequisite: ${concepts[prereqId].name}`;
      focus = `${concept.name} builds on this idea. Once it is clear, the original question gets easier.`;
      explainedConcept = prereqId;
    } else if (strategy === 'visual') {
      rawBlocks = ex.visual.blocks;
      diagram = ex.visual.diagram;
      title = `${concept.name}: picture it`;
    } else {
      rawBlocks = ex[strategy];
      title = `${concept.name}: ${{ steps: 'step by step', example: 'a worked example', analogy: 'intuition', formal: 'the precise definition' }[strategy]}`;
    }
    const blocks = rawBlocks.slice(0, config.explanation.maxBlocks).map((b) => ({ text: b.text, source: b.external ? ext() : src(b.page) }));
    if (exhausted) {
      blocks.splice(0, blocks.length, { text: 'You’ve seen every explanation we have for this gap. That is useful information, not a failure. Try asking a specific question in the chat, or bring this exact point to a seminar or your TA.', source: ext('Suggestion') });
    }
    return {
      conceptId: explainedConcept,
      strategy,
      title: exhausted ? 'We’re out of new angles' : title,
      focus: exhausted ? null : focus,
      blocks,
      diagram: exhausted ? null : diagram,
      prerequisite: prereqId ? { conceptId: prereqId, name: concepts[prereqId].name } : null,
      furtherReading: concept.furtherReading || [],
      availableStrategies: availableStrategies(conceptId),
      exhausted,
    };
  }

  function chooseStrategy(gap, previous, request) {
    const avail = availableStrategies(gap.conceptId);
    const unused = (s) => avail.includes(s) && !previous.includes(s);
    if (request === 'example' && unused('example')) return 'example';
    if (request === 'visual' && unused('visual')) return 'visual';
    if (request === 'prerequisite' && avail.includes('prerequisite')) return 'prerequisite';
    if (!request) {
      const pref = PREFERRED[gap.cause] || 'steps';
      if (unused(pref)) return pref;
    }
    return STRATEGY_ORDER.find(unused) || null;
  }

  // ---------- chat ----------
  const VAGUE = /(don'?t|do not|can'?t|cannot) (get|understand|follow)|confus|lost|stuck|no idea|help me|^help|^why\??$|what\?$|makes no sense/i;
  const STRUGGLE = /(don'?t|do not|can'?t) (get|understand)|confus|stuck|unclear|why/i;

  function chat({ message, isExampleProject, studentContext }) {
    if (!isExampleProject) {
      return { text: 'In demo mode I can only answer from the example lecture. Once the live AI is connected, I’ll answer from the material in this project and show where each part comes from.', grounded: false, sources: [], externalNote: null, actions: [] };
    }
    const lower = ' ' + message.toLowerCase() + ' ';
    const ctxGaps = studentContext?.gaps || [];
    const slideMatch = lower.match(/slide\s*(\d{1,2})/);
    let entry = null;
    if (slideMatch) {
      const page = Number(slideMatch[1]);
      const concept = Object.entries(concepts).find(([, c]) => c.slides.includes(page));
      if (concept) entry = chatKnowledge.find((k) => k.conceptId === concept[0]) || null;
      if (!entry && slides[page]) {
        return { text: `Slide ${page} (${slides[page].title}): ${slides[page].summary}`, grounded: true, sources: [src(page)], externalNote: null, actions: [] };
      }
    }
    if (!entry) entry = chatKnowledge.find((k) => k.keys.some((key) => lower.includes(key))) || null;

    if (!entry && VAGUE.test(message)) {
      const options = [
        ...topics.map((t) => t.title),
        ...ctxGaps.filter((g) => ['confirmed', 'under_investigation', 'ready_for_verification'].includes(g.status)).map((g) => concepts[g.conceptId]?.name).filter(Boolean),
      ].slice(0, 6);
      return {
        text: 'That’s a good place to start. Let’s narrow it down together. Which part is it about? If you’re not sure, pick the closest one.',
        grounded: true, sources: [], externalNote: null,
        actions: [{ type: 'clarify', label: 'Which part?', options }, { type: 'open_builder', label: 'Build my question step by step' }],
      };
    }
    if (!entry) {
      return {
        text: 'I can’t find this in your slides, so I won’t guess. Try naming a concept from the lecture, or build your question step by step.',
        grounded: false, sources: [], externalNote: null,
        actions: [{ type: 'open_builder', label: 'Build my question step by step' }],
      };
    }
    const actions = [];
    const gap = ctxGaps.find((g) => g.conceptId === entry.conceptId && ['confirmed', 'under_investigation', 'ready_for_verification', 'suspected'].includes(g.status));
    if (gap && gap.status === 'ready_for_verification') actions.push({ type: 'recommend_verification', label: `You marked this as understood. Ready for a check on “${concepts[gap.conceptId].name}”?`, gapId: gap.id });
    else if (gap) actions.push({ type: 'open_gap', label: `Open your case file: ${concepts[gap.conceptId].name}`, gapId: gap.id });
    else if (concepts[entry.conceptId]?.diagnosable && STRUGGLE.test(message) && !(studentContext?.rejectedConceptIds || []).includes(entry.conceptId)) {
      actions.push({ type: 'propose_gap', label: `This might be a gap: ${concepts[entry.conceptId].name}. Add it as a suspected gap?`, conceptId: entry.conceptId, cause: 'insufficient_evidence', statement: 'You asked about this in the chat and said it was unclear. That is a lead, not a diagnosis: we haven’t tested it yet.' });
    }
    const topic = topics.find((t) => t.conceptIds.includes(entry.conceptId));
    if (topic && !actions.length) actions.push({ type: 'start_topic', label: `Investigate “${topic.title}”`, topicId: topic.id });
    return {
      text: entry.text,
      grounded: true,
      sources: entry.pages.map(src),
      externalNote: entry.external || null,
      actions,
    };
  }

  // ---------- operation table ----------
  const ops = {
    analyzeMaterial({ material }) {
      if (material.id !== materialId) throw new AIServiceError('unsupported_in_demo', DEMO_ONLY);
      return { materialId, status: 'prepared', note: 'Concepts and slide references were prepared by the team from this PDF. This is a demo, not a live AI analysis.', concepts: listConcepts() };
    },
    extractConcepts({ materialId: mid }) {
      if (mid !== materialId) throw new AIServiceError('unsupported_in_demo', DEMO_ONLY);
      return { concepts: listConcepts() };
    },
    startDiagnostic({ topicId }) {
      const topic = topicById[topicId];
      if (!topic) throw new AIServiceError('unsupported_in_demo', 'Demo mode has diagnostics only for the example lecture’s topics. With the live AI, questions will be generated from your own material.');
      const coreQuestionIds = topic.coreQuestionIds.slice(0, config.diagnostic.maxCoreQuestions);
      return { coreQuestionIds, first: nextCore(topicId, coreQuestionIds, []) };
    },
    submitDiagnosticAnswer({ topicId, coreQuestionIds, askedQuestionIds, question, answer, followUpBudget }) {
      const q = questions[question.id];
      if (!q) throw new AIServiceError('invalid_request', 'Unknown question');
      const evaluation = evaluate(question.id, q, answer);
      let next = null;
      if (question.reason === 'core' && followUpBudget > 0) next = followUp(question.id, evaluation.trigger);
      if (!next) next = nextCore(topicId, coreQuestionIds, askedQuestionIds);
      return { evaluation, next };
    },
    generateFollowUpQuestion({ parentQuestionId, trigger }) {
      return { next: followUp(parentQuestionId, trigger) || { type: 'complete', reason: null, parentQuestionId: null, whyAsked: null, question: null } };
    },
    identifyGaps({ answers }) {
      return { hypotheses: identify(answers) };
    },
    generateExplanation({ gap, strategy, previousStrategies }) {
      if (!explanations[gap.conceptId]) throw new AIServiceError('unsupported_in_demo', 'No demo explanation exists for this concept.');
      const s = (strategy && availableStrategies(gap.conceptId).includes(strategy)) ? strategy : chooseStrategy(gap, previousStrategies, null) || 'steps';
      return buildExplanation(gap, s);
    },
    generateAlternativeExplanation({ gap, previousStrategies, request }) {
      if (!explanations[gap.conceptId]) throw new AIServiceError('unsupported_in_demo', 'No demo explanation exists for this concept.');
      const s = chooseStrategy(gap, previousStrategies, request);
      if (!s) return buildExplanation(gap, previousStrategies[previousStrategies.length - 1] || 'steps', { exhausted: true });
      return buildExplanation(gap, s);
    },
    generatePracticeTask({ gap, triedTaskIds }) {
      if (!config.practice.enabled) return { task: null, reason: 'disabled' };
      const t = practiceTasks.find((p) => p.conceptId === gap.conceptId && !triedTaskIds.includes(p.id));
      if (!t) return { task: null, reason: 'exhausted' };
      return { task: { id: t.id, conceptId: t.conceptId, prompt: t.prompt, options: t.options.map((o) => ({ ...o })), provenance: 'demo_draft' }, reason: null };
    },
    evaluatePracticeAnswer({ taskId, choiceId }) {
      const t = practiceTasks.find((p) => p.id === taskId);
      if (!t) throw new AIServiceError('invalid_request', 'Unknown practice task');
      const correct = choiceId === t.correct;
      return { taskId, correct, correctChoiceId: correct ? t.correct : null, feedback: correct ? t.feedback.right : t.feedback.wrong };
    },
    sendChatMessage(payload) {
      return chat(payload);
    },
  };

  function listConcepts() {
    return Object.entries(concepts).map(([cid, c]) => ({
      id: cid, name: c.name, kind: c.kind, summary: c.summary,
      sources: c.slides.map(src), prerequisites: c.prerequisites, diagnosable: c.diagnosable,
    }));
  }

  return {
    describe: () => ({ kind: 'mock', label: 'Demo AI (simulated)', simulated: true }),
    async invoke(operation, payload) {
      const [lo, hi] = config.mockLatencyMs;
      const delay = lo + Math.floor(random() * Math.max(0, hi - lo));
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      if (config.mockErrorOperation === operation) {
        throw new AIServiceError('provider_error', `Simulated failure for “${operation}” (developer setting).`, { retryable: true });
      }
      const fn = ops[operation];
      if (!fn) throw new AIServiceError('invalid_request', `Unknown operation ${operation}`);
      const data = fn(payload);
      return { data, meta: { provider: 'mock', simulated: true, latencyMs: delay } };
    },
  };
}
