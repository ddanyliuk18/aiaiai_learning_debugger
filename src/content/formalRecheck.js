// Formal recheck bank for A3 Card #6 ("1–2 questions prepared by the team, not AI-generated").
//
// These five items are the recheck questions the team wrote in prototype2.html (`r` fields),
// copied word for word. Only the concept mapping is new: the prototype tied each item to
// one of its five gap categories; here each item is mapped to the root concepts it can verify.
// Mappings marked 'proposed' need the team's sign-off (see docs/RESEARCH_AND_METRICS.md).
//
// The team can replace or extend this bank in the Research view (JSON import). Items are
// single-use per participant, so a student never sees the same formal item twice.

export const FORMAL_BANK_VERSION = 'prototype-2026-11';

export const formalRecheckItems = [
  {
    id: 'FR-PT-1',
    conceptIds: ['point-prob'],
    type: 'mcq',
    prompt: 'A point is uniform on [0,1). P(it equals exactly 0.7) is…',
    options: [{ id: 'a', text: '0' }, { id: 'b', text: '1/2' }, { id: 'c', text: 'Undefined' }],
    correct: 'a',
    authoredBy: 'team',
    source: 'prototype2.html',
    mappingStatus: 'confirmed',
  },
  {
    id: 'FR-GEO-1',
    conceptIds: ['geo-prob'],
    type: 'mcq',
    prompt: 'A point is uniform in the unit square. P(x + y < 0.5) is…',
    options: [{ id: 'a', text: '0.25' }, { id: 'b', text: '0.125' }, { id: 'c', text: '0.5' }],
    correct: 'b',
    authoredBy: 'team',
    source: 'prototype2.html',
    mappingStatus: 'confirmed',
  },
  {
    id: 'FR-SIGMA-1',
    conceptIds: ['sigma-algebra'],
    type: 'mcq',
    prompt: 'Why do we need countable, not only finite, unions?',
    options: [
      { id: 'a', text: 'So limits like {a} = ∩ [a, a+1/i) are events' },
      { id: 'b', text: 'So that every set is an event' },
      { id: 'c', text: 'To avoid using complements' },
    ],
    correct: 'a',
    authoredBy: 'team',
    source: 'prototype2.html',
    mappingStatus: 'confirmed',
  },
  {
    id: 'FR-AX-1',
    conceptIds: ['disjoint-events'],
    type: 'mcq',
    prompt: 'A, B are disjoint, P(A) = 0.2, P(B) = 0.3. P(A ∪ B) is…',
    options: [{ id: 'a', text: '0.06' }, { id: 'b', text: '0.5' }, { id: 'c', text: '0.1' }],
    correct: 'b',
    authoredBy: 'team',
    source: 'prototype2.html',
    mappingStatus: 'confirmed',
  },
  {
    id: 'FR-TEST-1',
    conceptIds: ['union-overlap', 'complement-rule'],
    type: 'mcq',
    prompt: 'p = 0.01 and N = 100. P(bug not found) ≈',
    options: [{ id: 'a', text: '0.63' }, { id: 'b', text: '0.37' }, { id: 'c', text: '0.01' }],
    correct: 'b',
    authoredBy: 'team',
    source: 'prototype2.html',
    mappingStatus: 'proposed',
    mappingNote: 'The prototype used this item for "randomized testing". In this MVP the root causes behind wrong testing answers are the union/overlap and complement concepts.',
  },
];
