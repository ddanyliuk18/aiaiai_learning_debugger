// Learning workflow orchestrator. The UI calls these methods; they combine AI calls (via the
// AI service), domain rules (src/domain), persistence and analytics. No DOM access here, so the
// whole journey can be exercised in Node tests.

import { uid } from '../core/ids.js';
import { GAP_STATUS, GAP_ORIGIN, WORKING_GAP_STATUSES, TOPIC_STATUS } from '../domain/model.js';
import { applyHypotheses, reviewGap as domainReviewGap, raiseGapFromSlip, transitionGap, isTutorFlagged, gapsForProject } from '../domain/gaps.js';
import { createDiagnostic, pushQuestion, recordAnswer, mayAsk, completeDiagnostic, latestDiagnosticForTopic, followUpsFor } from '../domain/diagnostic.js';
import { syncTopicStatus, completeTopic, reopenTopic, topicProgress } from '../domain/topics.js';
import {
  seedFormalBank, formalAvailability, recordFormalAttempt, reviewFormalAttempt, confirmResolution as domainConfirm,
  recordPracticeAttempt, practiceTasksTried, validateFormalBank,
} from '../domain/verification.js';
import { buildStudentContext } from '../domain/studentState.js';
import { createKnowledge, splitIntoParts } from './knowledge.js';

export function createWorkflow({ state, save, ai, analytics, config, content, participant, now = () => new Date().toISOString(), extractPdf = null }) {
  const track = (name, data, opts) => analytics.track(name, data, opts);
  const C = content;
  // Live mode: requests carry a focused knowledge context (see app/knowledge.js).
  const live = ai.provider?.kind === 'live';
  const K = createKnowledge({ state, content: C });

  // ---------- lookups ----------
  const conceptName = (id) => K.conceptName(id);
  const isExample = (projectId) => !!state.projects[projectId]?.isExample;
  const gapRef = (g) => ({ id: g.id, conceptId: g.conceptId, cause: g.cause, misconceptionId: g.misconceptionId });
  const ctxFor = (projectId) => buildStudentContext(state, projectId);
  const gapProps = (g) => ({ gapId: g.id, projectId: g.projectId, origin: g.origin, cause: g.cause, certainty: g.certainty, conceptId: g.conceptId });

  // ---------- setup ----------
  function ensureExampleProject() {
    const p = C.exampleProject;
    if (!state.projects[p.id]) {
      state.projects[p.id] = { ...p, createdAt: now() };
      state.materials[C.exampleMaterial.id] = { ...C.exampleMaterial, status: 'ready', analysis: null, addedAt: now() };
      for (const t of C.topics) state.topics[t.id] = { ...t, custom: false, status: TOPIC_STATUS.UNEXPLORED, startedAt: null, completedAt: null };
    }
    seedFormalBank(state, C.formalRecheckItems, C.FORMAL_BANK_VERSION);
    save();
  }

  // ---------- projects & materials ----------
  function createProject({ title, subject }) {
    const t = (title || '').trim();
    if (t.length < 2 || t.length > 80) throw new UserError('Give the project a name (2–80 characters).');
    const project = { id: uid('proj'), title: t, subject: (subject || '').trim().slice(0, 80), isExample: false, createdAt: now() };
    state.projects[project.id] = project;
    state.chats[project.id] = [];
    save();
    return project;
  }

  function deleteProject(projectId) {
    if (isExample(projectId)) throw new UserError('The example project can’t be deleted. Use “Reset demo data” instead.');
    const drop = (coll, pred) => { for (const [k, v] of Object.entries(state[coll])) if (pred(v)) delete state[coll][k]; };
    const gapIds = new Set(gapsForProject(state, projectId).map((g) => g.id));
    drop('materials', (m) => m.projectId === projectId);
    drop('topics', (t) => t.projectId === projectId);
    drop('diagnostics', (d) => d.projectId === projectId);
    drop('gaps', (g) => g.projectId === projectId);
    drop('explanations', (e) => gapIds.has(e.gapId));
    drop('practiceAttempts', (a) => gapIds.has(a.gapId));
    delete state.chats[projectId];
    delete state.projects[projectId];
    save();
  }

  async function addPdf(projectId, file) {
    const isPdfName = /\.pdf$/i.test(file.name || '');
    if (!isPdfName && file.type !== 'application/pdf') throw new UserError('Only PDF files are supported.');
    if (file.size > config.uploads.maxPdfBytes) throw new UserError(`This PDF is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${config.uploads.maxPdfBytes / 1048576} MB.`);
    if (file.size === 0) throw new UserError('This file is empty.');
    const head = typeof file.slice === 'function' ? await file.slice(0, 5).text() : '%PDF-';
    if (head !== '%PDF-') throw new UserError('This file doesn’t look like a valid PDF.');
    const material = { id: uid('mat'), projectId, kind: 'pdf', title: file.name.slice(0, 160), fileName: file.name.slice(0, 160), sizeBytes: file.size, status: 'processing', analysis: null, addedAt: now(), contentStored: false, unitLabel: 'Page' };
    state.materials[material.id] = material;
    save();
    track('material_uploaded', { projectId, kind: 'pdf', sizeKb: Math.round(file.size / 1024) });
    if (live) {
      // Text is extracted in the browser; the PDF file itself is not stored or uploaded.
      try {
        if (!extractPdf) throw new UserError('PDF reading isn’t available here.');
        const ex = await extractPdf(file, { maxPages: config.live.maxPdfPages, maxChars: config.live.analysisChars, pageChars: config.live.pageChars });
        material.pageCount = ex.pageCount;
        material.pages = ex.pages;
        material.truncated = !!ex.truncated;
        material.contentStored = ex.pages.length > 0;
        if (ex.chars < 80) {
          material.status = 'error';
          material.error = { code: 'no_text', message: 'No selectable text was found. This PDF may contain only scanned images, and text recognition isn’t supported yet. Try a PDF with selectable text, or paste the text.' };
          save();
          return material;
        }
      } catch (err) {
        material.status = 'error';
        material.error = { code: 'extraction_failed', message: err.message || 'The text of this PDF could not be read.' };
        save();
        return material;
      }
      save();
    }
    return analyze(material);
  }

  async function addText(projectId, { title, text, keepCopy }) {
    const body = (text || '').trim();
    if (body.length < config.uploads.minTextChars) throw new UserError(`Paste at least ${config.uploads.minTextChars} characters so there is something to work with.`);
    if (body.length > config.uploads.maxTextChars) throw new UserError(`That’s ${body.length.toLocaleString()} characters. The limit is ${config.uploads.maxTextChars.toLocaleString()}.`);
    const material = {
      id: uid('mat'), projectId, kind: 'text', title: (title || 'Pasted notes').trim().slice(0, 160),
      charCount: body.length, wordCount: body.split(/\s+/).length, status: 'processing', analysis: null, addedAt: now(),
      contentStored: !!keepCopy, text: keepCopy ? body : null, unitLabel: 'Part',
    };
    if (live) {
      // Live answers cite parts of this text, so the parts are kept in this browser.
      material.pages = splitIntoParts(body.slice(0, config.live.analysisChars));
      material.truncated = body.length > config.live.analysisChars;
      material.contentStored = true;
      material.text = null;
    }
    state.materials[material.id] = material;
    save();
    track('material_uploaded', { projectId, kind: 'text', chars: body.length });
    return analyze(material);
  }

  async function analyze(material) {
    if (live && material.kind === 'example') {
      // The example lecture is prepared by the team; no AI call, nothing simulated.
      material.status = 'ready';
      material.analysis = { ...K.preparedAnalysis(), simulated: false, preparedBy: 'team', analyzedAt: now() };
      save();
      return material;
    }
    if (live && !material.pages?.length) {
      material.status = 'not_analyzed';
      material.error = { code: 'no_text', message: 'This material was added without its text, so it can’t be analyzed. Remove it and add it again.' };
      save();
      return material;
    }
    material.status = 'processing';
    material.error = null;
    save();
    try {
      const payload = { material: { id: material.id, kind: material.kind, title: material.title, ...(material.unitLabel ? { unitLabel: material.unitLabel } : {}) } };
      if (live) { payload.pages = material.pages; payload.truncated = !!material.truncated; }
      const { data, meta } = await ai.analyzeMaterial(payload);
      material.status = 'ready';
      material.analysis = { ...data, simulated: !!meta.simulated, model: meta.model || null, promptVersion: meta.promptVersion || null, analyzedAt: now() };
      if (live) addSuggestedTopics(material);
    } catch (err) {
      if (err.code === 'unsupported_in_demo' || (!live && err.code === 'not_configured')) {
        material.status = 'not_analyzed';
        material.error = { code: err.code, message: err.message };
      } else {
        material.status = 'error';
        material.error = { code: err.code || 'error', message: err.message };
      }
    }
    save();
    return material;
  }

  /** Live analysis suggests study units; they become topics (marked as AI-suggested). */
  function addSuggestedTopics(material) {
    const existing = Object.values(state.topics).filter((t) => t.projectId === material.projectId);
    for (const st of material.analysis?.suggestedTopics || []) {
      if (existing.some((t) => t.title.trim().toLowerCase() === st.title.trim().toLowerCase())) continue;
      const topic = {
        id: uid('topic'), projectId: material.projectId, title: st.title, slideRange: '', blurb: `Suggested by the AI from “${material.title}”.`,
        conceptIds: st.conceptIds, coreQuestionIds: [], custom: true, origin: 'ai_suggested', materialId: material.id,
        status: TOPIC_STATUS.UNEXPLORED, startedAt: null, completedAt: null,
      };
      state.topics[topic.id] = topic;
      existing.push(topic);
    }
  }

  function removeMaterial(materialId) {
    const m = state.materials[materialId];
    if (!m || m.kind === 'example') return;
    // Suggested topics from this material go too, unless a diagnostic already used them.
    for (const t of Object.values(state.topics)) {
      if (t.materialId === materialId && t.origin === 'ai_suggested' && !latestDiagnosticForTopic(state, t.id)) delete state.topics[t.id];
    }
    delete state.materials[materialId];
    save();
  }

  function addTopic(projectId, title) {
    const t = (title || '').trim();
    if (t.length < 2 || t.length > 100) throw new UserError('Name the topic (2–100 characters).');
    const topic = { id: uid('topic'), projectId, title: t, slideRange: '', blurb: '', conceptIds: [], coreQuestionIds: [], custom: true, status: TOPIC_STATUS.UNEXPLORED, startedAt: null, completedAt: null };
    state.topics[topic.id] = topic;
    save();
    return topic;
  }

  // ---------- diagnostic ----------
  async function startDiagnostic(topicId) {
    const topic = state.topics[topicId];
    const existing = latestDiagnosticForTopic(state, topicId);
    if (existing && existing.status !== 'completed') return existing; // resume
    const payload = { topicId, studentContext: ctxFor(topic.projectId) };
    if (live) payload.knowledge = startKnowledge(topic);
    const { data, meta } = await ai.startDiagnostic(payload);
    const diag = createDiagnostic(state, { projectId: topic.projectId, topicId, coreQuestionIds: data.coreQuestionIds, now: now(), sessionId: participant().sessionId });
    diag.simulated = !!meta?.simulated;
    if (data.questionBank) diag.questionBank = data.questionBank;
    if (data.first.type === 'question') pushQuestion(diag, { question: data.first.question, reason: 'core', now: now() });
    if (live && !(topic.conceptIds || []).length && data.questionBank) topic.conceptIds = [...new Set(data.questionBank.map((q) => q.conceptId).filter(Boolean))];
    if (!topic.startedAt) topic.startedAt = now();
    syncTopicStatus(state, topicId);
    save();
    track('topic_started', { projectId: topic.projectId, topicId, custom: !!topic.custom }, { dedupeKey: `topic_started:${topicId}` });
    track('diagnostic_started', { projectId: topic.projectId, topicId, diagnosticId: diag.id, coreQuestions: data.coreQuestionIds.length });
    return diag;
  }

  function startKnowledge(topic) {
    if (isExample(topic.projectId)) {
      const bank = K.authoredBank(topic);
      return K.build(topic.projectId, { conceptIds: [...topic.conceptIds, ...bank.map((q) => q.conceptId)], budget: 0, topic, questionBank: bank });
    }
    const concepts = K.concepts(topic.projectId);
    if (!concepts.some((c) => c.diagnosable)) throw new UserError('Add material to this project and let it be analyzed first. The diagnostic is built from your material.');
    const ids = (topic.conceptIds || []).length ? topic.conceptIds : concepts.filter((c) => c.diagnosable).map((c) => c.id);
    return K.build(topic.projectId, { conceptIds: ids, query: topic.title, budget: config.live.planChars, maxPassages: 12, topic });
  }

  const compactAnswer = (a) => ({ questionId: a.questionId, outcome: a.evaluation?.outcome || null, choiceId: a.choiceId, dontKnow: a.dontKnow, skipped: a.skipped, confidence: a.confidence });

  async function answer(diagId, payload) {
    const diag = state.diagnostics[diagId];
    const entry = diag.asked.find((a) => a.question.id === diag.currentQuestionId);
    const ans = recordAnswer(diag, payload, { now: now() });
    const parentCore = entry.reason === 'core' ? entry.question.id : entry.parentQuestionId;
    const budget = entry.reason === 'core' ? config.diagnostic.maxFollowUpsPerCore - followUpsFor(diag, parentCore) : 0;
    let res;
    try {
      res = await ai.submitDiagnosticAnswer({
        topicId: diag.topicId,
        coreQuestionIds: diag.coreQuestionIds,
        askedQuestionIds: diag.asked.map((a) => a.question.id),
        question: { id: entry.question.id, reason: entry.reason },
        answer: { answerId: ans.id, questionId: ans.questionId, choiceId: ans.choiceId, text: ans.text, dontKnow: ans.dontKnow, skipped: ans.skipped, confidence: ans.confidence, ...(live ? { reasoning: ans.reasoning } : {}) },
        followUpBudget: Math.max(0, budget),
        ...(live ? { knowledge: answerKnowledge(diag, entry) } : {}),
      });
    } catch (err) {
      // Roll back so the student can simply try again.
      diag.answers = diag.answers.filter((a) => a.id !== ans.id);
      diag.currentQuestionId = entry.question.id;
      save();
      throw err;
    }
    ans.evaluation = res.data.evaluation;
    track('diagnostic_answer_submitted', {
      projectId: diag.projectId, topicId: diag.topicId, diagnosticId: diag.id, answerId: ans.id, questionId: ans.questionId,
      reason: entry.reason, outcome: ans.evaluation.outcome, confidence: ans.confidence, dontKnow: ans.dontKnow, skipped: ans.skipped,
      hasReasoning: !!ans.reasoning, assessedBy: ans.evaluation.assessedBy,
    });
    const next = res.data.next;
    if (next.type === 'question' && next.question) {
      const step = { question: next.question, reason: next.reason || 'core', parentQuestionId: next.parentQuestionId || null };
      if (mayAsk(diag, step, config)) {
        if (next.answerKey && diag.questionBank) diag.questionBank.push({ ...next.question, reason: step.reason, parentQuestionId: step.parentQuestionId, answerKey: next.answerKey });
        pushQuestion(diag, { ...step, whyAsked: next.whyAsked || null, now: now() });
        save();
        return { done: false };
      }
    }
    save();
    return finishDiagnostic(diagId);
  }

  function diagConceptIds(diag) {
    const topic = state.topics[diag.topicId];
    return [...new Set([...(topic?.conceptIds || []), ...(diag.questionBank || []).map((q) => q.conceptId).filter(Boolean)])];
  }

  function answerKnowledge(diag, entry) {
    const q = (diag.questionBank || []).find((x) => x.id === entry.question.id);
    return K.build(diag.projectId, {
      conceptIds: [q?.conceptId, ...diagConceptIds(diag)].filter(Boolean),
      budget: config.live.answerChars, maxPassages: 4,
      topic: state.topics[diag.topicId], questionBank: diag.questionBank || [],
      answers: diag.answers.filter((a) => a.evaluation).map(compactAnswer),
    });
  }

  async function finishDiagnostic(diagId) {
    const diag = state.diagnostics[diagId];
    diag.status = 'analyzing';
    save();
    const { data } = await ai.identifyGaps({
      topicId: diag.topicId,
      answers: diag.answers.map((a) => ({
        answerId: a.id, questionId: a.questionId, reason: a.reason, parentQuestionId: a.parentQuestionId,
        choiceId: a.choiceId, text: a.text, dontKnow: a.dontKnow, skipped: a.skipped, confidence: a.confidence, evaluation: a.evaluation,
        ...(live ? { reasoning: a.reasoning } : {}),
      })),
      studentContext: ctxFor(diag.projectId),
      ...(live ? { knowledge: K.build(diag.projectId, { conceptIds: diagConceptIds(diag), budget: 0, topic: state.topics[diag.topicId], questionBank: diag.questionBank || [] }) } : {}),
    });
    const out = applyHypotheses(state, { projectId: diag.projectId, topicId: diag.topicId, diagnosticId: diag.id, hypotheses: data.hypotheses, now: now() });
    diag.notes = out.notes;
    diag.droppedHypotheses = out.dropped.length;
    diag.mergedGapIds = out.merged.map((g) => g.id);
    completeDiagnostic(diag, { now: now() });
    syncTopicStatus(state, diag.topicId);
    save();
    for (const g of out.created) track('gap_detected', { ...gapProps(g), topicId: diag.topicId, diagnosticId: diag.id, evidenceCount: g.evidence.length }, { dedupeKey: `gap_detected:${g.id}` });
    track('diagnostic_completed', {
      projectId: diag.projectId, topicId: diag.topicId, diagnosticId: diag.id,
      answered: diag.answers.filter((a) => !a.skipped).length, skipped: diag.answers.filter((a) => a.skipped).length,
      dontKnow: diag.answers.filter((a) => a.dontKnow).length, gapsCreated: out.created.length, gapsMerged: out.merged.length, slips: out.slips.length,
    }, { dedupeKey: `diagnostic_completed:${diag.id}` });
    return { done: true, created: out.created, merged: out.merged, slips: out.slips };
  }

  async function retryAnalysis(diagId) {
    return finishDiagnostic(diagId);
  }

  // ---------- gap review ----------
  function reviewGap(gapId, decision, reason = null) {
    const g = state.gaps[gapId];
    const changed = domainReviewGap(state, gapId, decision, { now: now(), reason });
    if (!changed) return false;
    save();
    track(decision === 'confirm' ? 'gap_confirmed' : 'gap_rejected', { ...gapProps(g), topicId: g.topicIds[0] || null, reasonCode: reason });
    return true;
  }

  function raiseSlip(diagId, slipId) {
    const diag = state.diagnostics[diagId];
    const slip = diag.slips.find((s) => s.id === slipId);
    const g = raiseGapFromSlip(state, {
      projectId: diag.projectId, topicId: diag.topicId, diagnosticId: diagId, slipId,
      statement: 'You chose to look into this yourself, although the answers looked like a one-off slip.', now: now(),
    });
    save();
    if (g && g.origin === GAP_ORIGIN.STUDENT) track('gap_confirmed', { ...gapProps(g), topicId: diag.topicId, reasonCode: 'raised_from_slip', slipConcept: slip?.conceptId });
    return g;
  }

  function proposeGapFromChat(projectId, { conceptId, cause, statement }) {
    const out = applyHypotheses(state, {
      projectId, topicId: null, diagnosticId: null, origin: GAP_ORIGIN.CHAT, now: now(),
      hypotheses: [{ type: 'gap', conceptId, cause, statement, certainty: 'low', evidence: [], sources: K.conceptSources(projectId, conceptId) }],
    });
    const topic = Object.values(state.topics).find((t) => t.projectId === projectId && (t.conceptIds || []).includes(conceptId));
    for (const g of out.created) {
      if (topic && !g.topicIds.includes(topic.id)) g.topicIds.push(topic.id);
      track('gap_detected', { ...gapProps(g), topicId: topic?.id || null, evidenceCount: 0 }, { dedupeKey: `gap_detected:${g.id}` });
    }
    save();
    return out.created[0] || out.merged[0] || null;
  }

  // ---------- explanations ----------
  function explanationsFor(gapId) {
    return Object.values(state.explanations).filter((e) => e.gapId === gapId).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  }

  async function explain(gapId, { request = null, strategy = null } = {}) {
    const g = state.gaps[gapId];
    if (![GAP_STATUS.CONFIRMED, GAP_STATUS.INVESTIGATING, GAP_STATUS.READY, GAP_STATUS.RESOLVED].includes(g.status)) {
      throw new UserError('Confirm the gap first. Explanations are for gaps you agree with.');
    }
    const previous = explanationsFor(gapId).map((e) => e.strategy);
    const ctx = ctxFor(g.projectId);
    const extra = live ? {
      knowledge: K.build(g.projectId, {
        conceptIds: [g.conceptId, ...g.symptomConceptIds], budget: config.live.explainChars, maxPassages: 6,
        gap: { statement: (g.statement || '').slice(0, 600), symptomConceptIds: g.symptomConceptIds.slice(0, 6), evidence: g.evidence.map((e) => String(e.observation || '').slice(0, 300)).slice(0, 8) },
      }),
    } : {};
    const { data, meta } = request
      ? await ai.generateAlternativeExplanation({ gap: gapRef(g), previousStrategies: previous, request, studentContext: ctx, ...extra })
      : await ai.generateExplanation({ gap: gapRef(g), strategy, previousStrategies: previous, studentContext: ctx, ...extra });
    const record = { id: uid('exp'), gapId, ...data, request, attempt: previous.length + 1, feedback: [], simulated: !!meta.simulated, model: meta.model || null, promptVersion: meta.promptVersion || null, createdAt: now() };
    state.explanations[record.id] = record;
    if (g.status === GAP_STATUS.CONFIRMED) transitionGap(state, gapId, GAP_STATUS.INVESTIGATING, { now: now(), actor: 'system', reason: 'explanation_viewed' });
    save();
    track('explanation_viewed', { ...gapProps(g), explanationId: record.id, attempt: record.attempt, strategy: record.strategy, request, exhausted: record.exhausted, simulated: record.simulated });
    return record;
  }

  /** Explanation feedback buttons. Returns what the UI should do next. */
  async function explanationFeedback(explanationId, kind) {
    const e = state.explanations[explanationId];
    const g = state.gaps[e.gapId];
    e.feedback.push({ kind, at: now() });
    save();
    track('explanation_feedback_given', { ...gapProps(g), explanationId, kind, attempt: e.attempt, strategy: e.strategy });
    if (kind === 'understood') {
      // Self-reported understanding never resolves a gap; it only makes it ready to verify.
      if (g.status === GAP_STATUS.INVESTIGATING) { transitionGap(state, g.id, GAP_STATUS.READY, { now: now(), actor: 'student', reason: 'self_reported_understanding' }); save(); }
      return { next: 'verify' };
    }
    if (['different', 'example', 'prerequisite'].includes(kind)) {
      track('alternative_explanation_requested', { ...gapProps(g), explanationId, request: kind, attempt: e.attempt });
      const rec = await explain(g.id, { request: kind });
      return { next: 'explanation', explanation: rec };
    }
    if (kind === 'unclear' && g.status === GAP_STATUS.READY) { transitionGap(state, g.id, GAP_STATUS.INVESTIGATING, { now: now(), actor: 'student', reason: 'still_unclear' }); save(); }
    return { next: kind === 'question' ? 'chat' : 'options' };
  }

  /** Student picked a specific strategy chip ("Try another angle"). */
  async function switchStrategy(gapId, strategy) {
    const g = state.gaps[gapId];
    const last = explanationsFor(gapId).slice(-1)[0];
    track('alternative_explanation_requested', { ...gapProps(g), explanationId: last?.id || null, request: `strategy:${strategy}`, attempt: last?.attempt || 0 });
    return explain(gapId, strategy === 'prerequisite' ? { request: 'prerequisite' } : { strategy });
  }

  function rateReliability(itemId, { itemKind, rating, reasonCode = null, reasonText = null, gapId = null, projectId = null }) {
    state.ratings[itemId] = { itemId, itemKind, rating, reasonCode, reasonText: reasonText ? String(reasonText).slice(0, 500) : null, at: now() };
    save();
    track('answer_reliability_rated', { itemId, itemKind, rating, reasonCode, gapId, projectId, hasReasonText: !!reasonText });
  }

  // ---------- practice (formative) ----------
  async function nextPractice(gapId) {
    const g = state.gaps[gapId];
    const { data } = await ai.generatePracticeTask({ gap: gapRef(g), triedTaskIds: [...practiceTasksTried(state, gapId)] });
    if (data.task && data.task.provenance === 'ai_generated' && !config.practice.allowAIGenerated) {
      return { task: null, reason: 'disabled' };
    }
    return data;
  }

  async function submitPractice(gapId, task, choiceId) {
    const g = state.gaps[gapId];
    const { data } = await ai.evaluatePracticeAnswer({ taskId: task.id, choiceId });
    const attempt = recordPracticeAttempt(state, { gapId, taskId: task.id, choiceId, correct: data.correct, provenance: task.provenance, now: now() });
    save();
    track('practice_attempted', { ...gapProps(g), attemptId: attempt.id, taskId: task.id, correct: data.correct, provenance: task.provenance });
    if (data.correct) track('practice_completed', { ...gapProps(g), attemptId: attempt.id, taskId: task.id }, { dedupeKey: `practice_completed:${gapId}:${task.id}` });
    return { attempt, evaluation: data };
  }

  // ---------- formal recheck (research) ----------
  function formalStatus(gapId) {
    return formalAvailability(state, state.gaps[gapId], participant().participantId, config);
  }

  function submitFormal(gapId, { choiceId = null, text = null }) {
    const g = state.gaps[gapId];
    const avail = formalStatus(gapId);
    if (!avail.available) throw new UserError('No team recheck is available for this gap right now.');
    const attempt = recordFormalAttempt(state, { gapId, item: avail.item, choiceId, text, participantId: participant().participantId, now: now() });
    save();
    track('formal_recheck_attempted', { ...gapProps(g), attemptId: attempt.id, itemId: attempt.itemId, result: attempt.result, itemAuthoredBy: 'team' });
    if (attempt.result !== 'pending_review') track('formal_recheck_completed', { ...gapProps(g), attemptId: attempt.id, itemId: attempt.itemId, result: attempt.result, itemAuthoredBy: 'team', reviewedBy: 'answer_key' }, { dedupeKey: `formal_completed:${attempt.id}` });
    return attempt;
  }

  function confirmResolution(gapId, confirmed) {
    const g = state.gaps[gapId];
    const out = domainConfirm(state, gapId, { confirmed, now: now() });
    save();
    if (out.resolved) {
      track('student_resolution_confirmed', { ...gapProps(g), attemptId: out.attempt.id, itemId: out.attempt.itemId }, { dedupeKey: `resolution_confirmed:${gapId}` });
      track('gap_formally_resolved', { ...gapProps(g), attemptId: out.attempt.id, itemId: out.attempt.itemId, method: 'formal_recheck', itemAuthoredBy: 'team', tutorFlagged: isTutorFlagged(g) }, { dedupeKey: `gap_formally_resolved:${gapId}` });
    }
    return out;
  }

  function reviewFormal(attemptId, approved) {
    const a = reviewFormalAttempt(state, attemptId, { approved, reviewer: 'researcher', now: now() });
    if (!a) return null;
    const g = state.gaps[a.gapId];
    save();
    track('formal_recheck_completed', { ...gapProps(g), attemptId, itemId: a.itemId, result: a.result, itemAuthoredBy: 'team', reviewedBy: 'researcher' }, { dedupeKey: `formal_completed:${attemptId}` });
    return a;
  }

  function importFormalBank(json) {
    const res = validateFormalBank(json, Object.keys(C.concepts));
    if (!res.ok) return res;
    state.formalBank = { version: `import-${now().slice(0, 10)}`, items: res.items, importedAt: now() };
    save();
    return res;
  }

  // ---------- topics & sessions ----------
  function wrapUpTopic(topicId) {
    const res = completeTopic(state, topicId, { now: now() });
    if (!res.ok) return res;
    const topic = state.topics[topicId];
    const p = topicProgress(state, topicId);
    save();
    const n = (topic.completionHistory || []).length;
    track('topic_completed', {
      projectId: topic.projectId, topicId, gapsResolved: p.resolved.length, gapsOpen: p.working.length, gapsRejected: p.rejected.length,
    }, { dedupeKey: `topic_completed:${topicId}:${n}` });
    return res;
  }

  function reopen(topicId) {
    const ok = reopenTopic(state, topicId, { now: now() });
    save();
    return ok;
  }

  function submitSurvey({ topicId, projectId, flaggedGapIds, relevantGapIds, diagnosisRating, differentiation, differentiationDetail, explanationHelped }) {
    const detail = (differentiationDetail || '').trim().slice(0, 1000);
    const survey = {
      id: uid('srv'), participantId: participant().participantId, sessionId: participant().sessionId,
      projectId, topicId, flaggedGapIds, relevantGapIds, diagnosisRating: diagnosisRating ?? null,
      differentiation: differentiation || null, differentiationDetail: differentiation === 'yes' ? detail : '',
      explanationHelped: explanationHelped || null, submittedAt: now(),
    };
    state.surveys[survey.id] = survey;
    save();
    track('feedback_submitted', {
      projectId, topicId, diagnosisRating: survey.diagnosisRating, differentiation: survey.differentiation,
      differentiationNamed: differentiation === 'yes' && detail.length > 0, explanationHelped: survey.explanationHelped,
      flaggedCount: flaggedGapIds.length, relevantCount: relevantGapIds.length, relevantGapIds,
    });
    return survey;
  }

  // ---------- chat ----------
  async function sendChat(projectId, text) {
    const msg = (text || '').trim();
    if (!msg) return null;
    if (msg.length > 2000) throw new UserError('Please keep messages under 2,000 characters.');
    const chat = state.chats[projectId] || (state.chats[projectId] = []);
    const studentMsg = { id: uid('msg'), role: 'student', text: msg, at: now() };
    chat.push(studentMsg);
    save();
    const recent = chat.filter((m) => m.role !== 'system').slice(-12).map((m) => ({ role: m.role, text: m.text.slice(0, 2000) }));
    try {
      const lastStudent = chat.filter((m) => m.role === 'student').slice(-2, -1)[0]?.text || '';
      const extra = live ? { knowledge: K.build(projectId, { query: `${msg} ${lastStudent}`, budget: config.live.chatChars, maxPassages: 6 }) } : {};
      const { data, meta } = await ai.sendChatMessage({ projectId, isExampleProject: isExample(projectId), message: msg, recent, studentContext: ctxFor(projectId), ...extra });
      const reply = { id: uid('msg'), role: 'companion', ...data, simulated: !!meta.simulated, at: now() };
      chat.push(reply);
      save();
      track('chat_message_sent', { projectId, length: msg.length, grounded: data.grounded, actions: data.actions.map((a) => a.type) });
      return reply;
    } catch (err) {
      chat.push({ id: uid('msg'), role: 'system', error: true, text: err.message || 'The message could not be answered.', retryOf: studentMsg.id, at: now() });
      save();
      throw err;
    }
  }

  // ---------- derived views ----------
  /** Answers the workspace questions: learning now, struggling with, understood, next. */
  function overview() {
    const gaps = Object.values(state.gaps);
    const working = gaps.filter((g) => WORKING_GAP_STATUSES.includes(g.status));
    const suspected = gaps.filter((g) => g.status === GAP_STATUS.SUSPECTED);
    const resolved = gaps.filter((g) => g.status === GAP_STATUS.RESOLVED);
    const topics = Object.values(state.topics);
    const inProgressDiag = Object.values(state.diagnostics).find((d) => d.status !== 'completed');
    const current = inProgressDiag ? state.topics[inProgressDiag.topicId]
      : topics.filter((t) => t.status === TOPIC_STATUS.INVESTIGATING).sort((a, b) => ((a.startedAt || '') < (b.startedAt || '') ? 1 : -1))[0] || null;
    let next = null;
    if (inProgressDiag) next = { kind: 'resume', label: `Resume the investigation of “${state.topics[inProgressDiag.topicId].title}”`, route: `#/topic/${inProgressDiag.topicId}/diagnostic` };
    else if (suspected.length) next = { kind: 'review', label: `Review ${suspected.length} suspected gap${suspected.length > 1 ? 's' : ''}`, route: suspected[0].topicIds[0] ? `#/topic/${suspected[0].topicIds[0]}/findings` : `#/gap/${suspected[0].id}` };
    else {
      const ready = working.find((g) => g.status === GAP_STATUS.READY);
      const investigating = working.find((g) => g.status !== GAP_STATUS.READY);
      if (ready) next = { kind: 'verify', label: `Check your understanding of “${conceptName(ready.conceptId)}”`, route: `#/gap/${ready.id}` };
      else if (investigating) next = { kind: 'explain', label: `Continue the case “${conceptName(investigating.conceptId)}”`, route: `#/gap/${investigating.id}` };
      else {
        const wrap = topics.find((t) => t.status === TOPIC_STATUS.INVESTIGATING && topicProgress(state, t.id).canWrapUp);
        const fresh = topics.find((t) => t.status === TOPIC_STATUS.UNEXPLORED && !t.custom);
        if (wrap) next = { kind: 'wrap', label: `Wrap up “${wrap.title}”`, route: `#/topic/${wrap.id}` };
        else if (fresh) next = { kind: 'start', label: `Investigate “${fresh.title}”`, route: `#/topic/${fresh.id}` };
      }
    }
    return { current, working, suspected, resolved, next };
  }

  return {
    state, conceptName, isExample, explanationsFor, live, knowledge: K,
    ensureExampleProject, createProject, deleteProject, addPdf, addText, analyze, removeMaterial, addTopic,
    startDiagnostic, answer, finishDiagnostic, retryAnalysis,
    reviewGap, raiseSlip, proposeGapFromChat,
    explain, explanationFeedback, switchStrategy, rateReliability,
    nextPractice, submitPractice,
    formalStatus, submitFormal, confirmResolution, reviewFormal, importFormalBank,
    wrapUpTopic, reopen, submitSurvey, sendChat, overview,
    topicProgress: (id) => topicProgress(state, id),
  };
}

/** Errors with a message that is safe and useful to show to the student. */
export class UserError extends Error {
  constructor(message) { super(message); this.name = 'UserError'; }
}
