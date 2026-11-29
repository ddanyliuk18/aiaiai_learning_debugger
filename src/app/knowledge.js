// Knowledge context for live AI requests (Student State Manager, browser side).
// The live server is stateless, so each request carries only the slice it needs:
// the relevant concepts, a few source passages within a character budget, and, for diagnostics,
// the question bank. The whole lecture is sent only once, for material analysis.
//
// Example project: concepts, slide references and core questions are the team's; passages are
// the team's slide summaries (the original PDF is not bundled).
// Own material: concepts come from the live analysis, passages are the text extracted in the
// browser (pdf.js) or the pasted text split into parts.

const PASSAGE_MAX = 3500;

export function createKnowledge({ state, content }) {
  const C = content;
  const isExampleProject = (projectId) => !!state.projects[projectId]?.isExample;

  function analyzedMaterials(projectId) {
    return Object.values(state.materials).filter((m) => m.projectId === projectId && m.kind !== 'example' && m.analysis?.status === 'analyzed');
  }

  /** All concepts of a project as ConceptBrief-like records. */
  function concepts(projectId) {
    if (isExampleProject(projectId)) {
      return Object.entries(C.concepts).map(([id, c]) => ({
        id, name: c.name, summary: c.summary || '', prerequisites: (c.prerequisites || []).slice(0, 8),
        materialId: C.EXAMPLE_MATERIAL_ID, pages: (c.slides || []).slice(0, 12), diagnosable: !!c.diagnosable,
      }));
    }
    const out = [];
    for (const m of analyzedMaterials(projectId)) {
      for (const c of m.analysis.concepts) {
        out.push({
          id: c.id, name: c.name, summary: c.summary || '', prerequisites: (c.prerequisites || []).slice(0, 8),
          materialId: m.id, pages: c.sources.filter((s) => s.kind === 'material').map((s) => s.page).slice(0, 12), diagnosable: !!c.diagnosable,
        });
      }
    }
    return out;
  }

  function materials(projectId) {
    if (isExampleProject(projectId)) return [{ id: C.EXAMPLE_MATERIAL_ID, title: C.exampleMaterial.title, unitLabel: 'Slide' }];
    return analyzedMaterials(projectId).map((m) => ({ id: m.id, title: m.title.slice(0, 300), unitLabel: m.unitLabel || (m.kind === 'text' ? 'Part' : 'Page') }));
  }

  function allPassages(projectId) {
    if (isExampleProject(projectId)) {
      return Object.entries(C.slides).map(([page, sl]) => ({ materialId: C.EXAMPLE_MATERIAL_ID, page: Number(page), text: `${sl.title}. ${sl.summary}` }));
    }
    const out = [];
    for (const m of analyzedMaterials(projectId)) for (const p of m.pages || []) out.push({ materialId: m.id, page: p.page, text: p.text });
    return out;
  }

  function labelFor(mats, materialId, page) {
    const m = mats.find((x) => x.id === materialId);
    const unit = m?.unitLabel || 'Page';
    return mats.length > 1 && m ? `${m.title.slice(0, 40)} · ${unit} ${page}` : `${unit} ${page}`;
  }

  /** Name lookup across the example lecture and every analyzed material. */
  function conceptName(id) {
    if (C.concepts[id]) return C.concepts[id].name;
    for (const m of Object.values(state.materials)) {
      const c = m.analysis?.concepts?.find((x) => x.id === id);
      if (c) return c.name;
    }
    return id;
  }

  function findConcept(projectId, id) {
    return concepts(projectId).find((c) => c.id === id) || null;
  }

  function conceptSources(projectId, conceptId, max = 2) {
    const c = findConcept(projectId, conceptId);
    if (!c || !c.materialId) return [];
    const mats = materials(projectId);
    return c.pages.slice(0, max).map((page) => ({ kind: 'material', materialId: c.materialId, page, label: labelFor(mats, c.materialId, page) }));
  }

  /** Expands concept ids with their direct prerequisites, keeping order and uniqueness. */
  function withPrerequisites(projectId, ids) {
    const all = concepts(projectId);
    const out = [];
    for (const id of ids) {
      if (!out.includes(id)) out.push(id);
      for (const p of all.find((c) => c.id === id)?.prerequisites || []) if (!out.includes(p)) out.push(p);
    }
    return out;
  }

  /**
   * Builds the `knowledge` payload.
   * @param {{conceptIds?: string[], query?: string, budget?: number, maxPassages?: number, topic?: object,
   *          questionBank?: object[], answers?: object[], gap?: object}} opts
   */
  function build(projectId, { conceptIds = [], query = '', budget = 6000, maxPassages = 8, topic = null, questionBank, answers, gap } = {}) {
    const all = concepts(projectId);
    const mats = materials(projectId);
    const focus = withPrerequisites(projectId, conceptIds.filter(Boolean));
    const ordered = [...focus.map((id) => all.find((c) => c.id === id)).filter(Boolean), ...all.filter((c) => !focus.includes(c.id))];
    const conceptList = ordered.slice(0, 40).map((c) => ({ ...c, name: c.name.slice(0, 160), summary: c.summary.slice(0, 600) }));

    // Passages: pages of the focus concepts first, then pages matching the query.
    const pool = allPassages(projectId);
    const picked = [];
    const key = (p) => `${p.materialId}#${p.page}`;
    const take = (p) => { if (!picked.some((x) => key(x) === key(p))) picked.push(p); };
    for (const id of focus) {
      const c = all.find((x) => x.id === id);
      for (const page of c?.pages || []) { const p = pool.find((x) => x.materialId === c.materialId && x.page === page); if (p) take(p); }
    }
    if (query) for (const p of rankByQuery(pool, query, all)) take(p);
    const passages = [];
    let used = 0;
    for (const p of picked) {
      if (passages.length >= maxPassages || used >= budget) break;
      const text = p.text.slice(0, Math.min(PASSAGE_MAX, budget - used));
      if (text.trim().length < 20) continue;
      used += text.length;
      passages.push({ ref: `S${passages.length + 1}`, materialId: p.materialId, page: p.page, label: labelFor(mats, p.materialId, p.page), text });
    }
    const out = { materials: mats, concepts: conceptList, passages };
    if (topic) out.topic = { id: topic.id, title: topic.title.slice(0, 160), conceptIds: (topic.conceptIds || []).slice(0, 30) };
    if (questionBank) out.questionBank = questionBank.slice(0, 12);
    if (answers) out.answers = answers.slice(-12);
    if (gap) out.gap = gap;
    return out;
  }

  /** Team-authored core questions of an example topic, with their keys, as a LiveQuestion bank. */
  function authoredBank(topic) {
    return (topic.coreQuestionIds || []).map((qid) => {
      const q = C.questions[qid];
      if (!q) return null;
      const optionIds = new Set((q.options || []).map((o) => o.id));
      return {
        id: qid, kind: q.kind, prompt: q.prompt,
        ...(q.options ? { options: q.options.map((o) => ({ id: o.id, text: o.text })) } : {}),
        placeholder: q.placeholder || null, conceptId: q.conceptId || null, purpose: q.purpose || null, origin: q.origin || 'team',
        reason: 'core', parentQuestionId: null,
        answerKey: {
          correctOptionId: q.correct || null,
          rubric: q.kind === 'open' ? `Consistent answers express: ${(q.rubric?.consistent || []).slice(0, 12).join(', ')}` : null,
          optionNotes: Object.entries(q.observe || {}).filter(([k]) => optionIds.has(k)).map(([optionId, note]) => ({ optionId, note })),
        },
      };
    }).filter(Boolean);
  }

  /** Team-prepared concept list for the example material (no AI involved). */
  function preparedAnalysis() {
    return {
      materialId: C.EXAMPLE_MATERIAL_ID,
      status: 'prepared',
      note: 'Concepts and slide references were prepared by the team from this PDF.',
      concepts: Object.entries(C.concepts).map(([cid, c]) => ({
        id: cid, name: c.name, kind: c.kind, summary: c.summary,
        sources: c.slides.map((page) => ({ kind: 'material', materialId: C.EXAMPLE_MATERIAL_ID, page, label: `Slide ${page}` })),
        prerequisites: c.prerequisites, diagnosable: c.diagnosable,
      })),
    };
  }

  return { concepts, materials, conceptName, conceptSources, withPrerequisites, build, authoredBank, preparedAnalysis, findConcept };
}

const STOP = new Set(['the', 'and', 'for', 'that', 'this', 'with', 'what', 'why', 'how', 'are', 'is', 'was', 'can', 'you', 'not', 'don', 'does', 'from', 'about', 'than', 'then', 'into', 'have', 'has', 'which', 'when', 'will', 'would', 'should', 'could', 'їх', 'що', 'як', 'чому', 'це', 'для', 'або', 'але', 'тому', 'про']);

export function tokens(text) {
  return (String(text || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((t) => !STOP.has(t));
}

/** Simple keyword ranking (no embeddings, no vector database). */
export function rankByQuery(pool, query, conceptList = []) {
  const q = new Set(tokens(query));
  if (!q.size) return [];
  const pageNum = String(query).match(/(?:slide|page|part|слайд|сторінк\w*)\s*(\d{1,3})/i);
  const conceptHits = conceptList.filter((c) => tokens(c.name).some((t) => q.has(t)));
  const scored = pool.map((p) => {
    const words = new Set(tokens(p.text));
    let score = 0;
    for (const t of q) if (words.has(t)) score += 1;
    if (pageNum && Number(pageNum[1]) === p.page) score += 5;
    if (conceptHits.some((c) => c.materialId === p.materialId && c.pages.includes(p.page))) score += 2;
    return { p, score };
  }).filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score);
  return scored.map((x) => x.p);
}

/** Splits pasted text into parts of roughly `target` characters at paragraph boundaries. */
export function splitIntoParts(text, target = 1800) {
  const paras = String(text).split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  const parts = [];
  let cur = '';
  for (const p of paras) {
    if (cur && cur.length + p.length + 2 > target) { parts.push(cur); cur = ''; }
    if (p.length > target * 1.5) {
      for (let i = 0; i < p.length; i += target) { if (cur) { parts.push(cur); cur = ''; } parts.push(p.slice(i, i + target)); }
      continue;
    }
    cur = cur ? `${cur}\n\n${p}` : p;
  }
  if (cur) parts.push(cur);
  return parts.map((t, i) => ({ page: i + 1, text: t }));
}
