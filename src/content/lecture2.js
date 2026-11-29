// Example project content: "Probability Theory for Computer Science", Lecture 2
// (Rozora Iryna, KSE, 2026, 79 slides).
//
// Provenance rules for this file:
// - Every slide number below was checked against LectureKSE_CS_2.pdf.
// - Slide summaries with origin 'prototype' are the team's own text from prototype2.html.
//   Summaries with origin 'paraphrase' paraphrase the slide text; they are not quotes.
// - The five core diagnostic questions marked origin 'prototype' are the team's questions,
//   kept word for word. Follow-up probes, explanations and practice tasks were drafted for
//   this demo and are marked as such in the UI; the team should review them before testing.
// - Blocks with `external: true` contain knowledge that is NOT in the lecture slides.

export const EXAMPLE_PROJECT_ID = 'proj-example-l2';
export const EXAMPLE_MATERIAL_ID = 'mat-example-l2';

export const exampleProject = {
  id: EXAMPLE_PROJECT_ID,
  title: 'Probability Theory for CS: Lecture 2',
  subject: 'Probability theory',
  isExample: true,
  description:
    'Geometric probability, σ-algebras and the axioms of probability. Prepared by the team from the real lecture slides so you can try the whole debugging journey.',
};

export const exampleMaterial = {
  id: EXAMPLE_MATERIAL_ID,
  projectId: EXAMPLE_PROJECT_ID,
  kind: 'example',
  title: 'Lecture 2: Geometric probability · σ-algebras · Axioms',
  fileName: 'LectureKSE_CS_2.pdf',
  pageCount: 79,
  unitLabel: 'Slide',
  author: 'Rozora Iryna',
  course: 'Probability Theory for Computer Science · KSE · 2026',
};

/** @type {Record<number, {title: string, summary: string, origin: 'prototype'|'paraphrase'}>} */
export const slides = {
  4: { title: 'A point thrown onto [0, 1)', origin: 'prototype', summary: 'A point is thrown onto [0,1) (like random hashing), all positions equally likely. Every single outcome must have probability 0.' },
  5: { title: 'Probability of an interval', origin: 'prototype', summary: 'P([a,b)) = b − a. For pairwise disjoint intervals the probabilities add up.' },
  6: { title: 'Geometric definition of probability', origin: 'prototype', summary: 'Geometric definition of probability: P(A) = m(A) / m(Ω), where m is the n-dimensional volume.' },
  8: { title: 'The meeting problem', origin: 'paraphrase', summary: 'Two people agree to meet between 10:00 and 11:00 and arrive at random times. Each waits 15 minutes for the other and then leaves. What is the probability that they meet?' },
  9: { title: 'Meeting problem: the square', origin: 'prototype', summary: 'Meeting problem: Ω = [0,1]². They meet exactly when |x − y| ≤ 1/4.' },
  10: { title: 'Meeting problem: the answer', origin: 'prototype', summary: 'The complement is two right triangles with legs 3/4, so P(meet) = 1 − (3/4)² = 7/16.' },
  17: { title: 'Buffon’s needle and Monte Carlo', origin: 'prototype', summary: 'Buffon’s needle: π ≈ 2ln/(am). An example of a Monte Carlo method.' },
  20: { title: 'Bertrand’s paradox', origin: 'prototype', summary: 'Bertrand’s paradox: “a random chord” is ambiguous; different reasonable readings give different answers.' },
  22: { title: 'CS example: randomized testing', origin: 'paraphrase', summary: 'A program takes two inputs (x, y) with 0 ≤ x, y ≤ 1, and a bug occurs whenever x + y < 0.1. Test inputs are generated uniformly at random. Ω is the unit square.' },
  23: { title: 'Randomized testing: one test', origin: 'prototype', summary: 'The bug region x + y < 0.1 is a triangle of area 0.005, so one test finds the bug with probability 0.005.' },
  24: { title: 'Repeated random testing', origin: 'prototype', summary: 'P(bug found at least once in N tests) = 1 − (1 − p)^N. For p = 0.005, N = 1000 this is about 0.993.' },
  25: { title: 'Summary: geometric probability', origin: 'paraphrase', summary: 'Geometric probability uses lengths, areas or volumes: P(A) = m(A)/m(Ω). The choice of Ω and of the probability model is crucial. Monte Carlo methods estimate quantities from random samples.' },
  27: { title: 'Algebra of events', origin: 'prototype', summary: 'An algebra contains Ω and is closed under complements and finite unions.' },
  30: { title: 'An algebra is closed under intersections', origin: 'paraphrase', summary: 'If F₀ is an algebra and A, B ∈ F₀, then A ∩ B ∈ F₀, because A ∩ B is the complement of Aᶜ ∪ Bᶜ.' },
  33: { title: 'Examples of algebras', origin: 'paraphrase', summary: 'Examples: the trivial algebra {∅, Ω}; {∅, Ω, A, Aᶜ} for any A ⊂ Ω; on [0, 1), all finite unions of disjoint intervals [a, b).' },
  34: { title: 'σ-algebra', origin: 'prototype', summary: 'A σ-algebra: Ω ∈ F, closed under complements, closed under countable unions.' },
  37: { title: 'Borel σ-algebra', origin: 'prototype', summary: 'The Borel σ-algebra is the smallest σ-algebra containing the intervals [a,b). Single points {a} are Borel.' },
  38: { title: 'More Borel sets', origin: 'paraphrase', summary: 'Every countable set of reals is Borel (a countable union of points), and (a, b) = [a, b) \\ {a} is Borel.' },
  48: { title: 'Axioms P1–P3', origin: 'prototype', summary: 'Probability P: F → [0,1] with P1 non-negativity, P2 P(Ω) = 1, P3 σ-additivity for pairwise disjoint events.' },
  51: { title: 'Probability space', origin: 'prototype', summary: 'A probability space is a triple (Ω, F, P).' },
  53: { title: 'Probability of a complement', origin: 'prototype', summary: 'P(Aᶜ) = 1 − P(A), because Ω = A ∪ Aᶜ with A, Aᶜ disjoint and P(Ω) = 1.' },
  54: { title: 'Probability of the impossible event', origin: 'paraphrase', summary: 'P(∅) = 0: ∅ is the complement of Ω, so the complement formula and P2 give P(∅) = 1 − P(Ω) = 0.' },
  57: { title: 'Range of probability', origin: 'paraphrase', summary: 'Every probability lies in [0, 1]: by monotonicity, 0 = P(∅) ≤ P(A) ≤ P(Ω) = 1.' },
  58: { title: 'Probability of a union', origin: 'prototype', summary: 'P(A ∪ B) = P(A) + P(B) − P(A ∩ B).' },
  59: { title: 'Inclusion–exclusion', origin: 'paraphrase', summary: 'The inclusion–exclusion formula extends P(A ∪ B) to n events: add single probabilities, subtract pairwise intersections, add triple intersections, and so on.' },
};

export const topics = [
  {
    id: 'topic-l2-geo',
    projectId: EXAMPLE_PROJECT_ID,
    title: 'Geometric probability & randomized testing',
    slideRange: '4–25',
    blurb: 'Points on intervals, areas in a square, and why a rare bug still gets found.',
    conceptIds: ['point-prob', 'interval-prob', 'geo-prob', 'complement-rule', 'union-overlap'],
    coreQuestionIds: ['q-pt', 'q-geo', 'q-test'],
  },
  {
    id: 'topic-l2-axioms',
    projectId: EXAMPLE_PROJECT_ID,
    title: 'Events, σ-algebras & the axioms',
    slideRange: '26–59',
    blurb: 'Which sets count as events, and the three rules every probability obeys.',
    conceptIds: ['algebra-closure', 'sigma-algebra', 'disjoint-events', 'union-overlap', 'complement-rule', 'point-prob'],
    coreQuestionIds: ['q-sigma', 'q-ax', 'q-union', 'q-zero'],
  },
];

// Concepts "extracted" from the lecture. In demo mode these were prepared by the team.
// `diagnosable` concepts can become the root cause of a gap and have explanations.
export const concepts = {
  'point-prob': {
    name: 'Probability of a single point', kind: 'idea', slides: [4, 5], diagnosable: true,
    summary: 'On a continuous interval every single point has probability 0, yet the point always lands somewhere.',
    prerequisites: ['interval-prob'],
    furtherReading: [{ label: 'Continuous uniform distribution', url: 'https://en.wikipedia.org/wiki/Continuous_uniform_distribution' }],
  },
  'interval-prob': {
    name: 'Probability of an interval', kind: 'definition', slides: [5], diagnosable: true,
    summary: 'For a uniform point on [0, 1), P([a, b)) = b − a, and disjoint intervals add.',
    prerequisites: [],
    furtherReading: [],
  },
  'geo-prob': {
    name: 'Geometric probability', kind: 'definition', slides: [6, 8, 9, 10], diagnosable: true,
    summary: 'P(A) = m(A)/m(Ω): the share of the region (length, area, volume) that belongs to the event.',
    prerequisites: ['interval-prob', 'complement-rule'],
    furtherReading: [{ label: 'Geometric probability', url: 'https://en.wikipedia.org/wiki/Geometric_probability' }],
  },
  'buffon': {
    name: 'Buffon’s needle (Monte Carlo)', kind: 'example', slides: [11, 17], diagnosable: false,
    summary: 'Throwing a needle onto lined paper estimates π; an early Monte Carlo method.',
    prerequisites: ['geo-prob'],
    furtherReading: [{ label: 'Buffon’s needle', url: 'https://en.wikipedia.org/wiki/Buffon%27s_needle_problem' }],
  },
  'bertrand': {
    name: 'Bertrand’s paradox', kind: 'example', slides: [20], diagnosable: false,
    summary: '“A random chord” is ambiguous: the model must be stated before computing.',
    prerequisites: ['geo-prob'],
    furtherReading: [],
  },
  'rand-testing': {
    name: 'Randomized testing (CS)', kind: 'example', slides: [22, 23, 24], diagnosable: false,
    summary: 'One random test finds a bug with probability p; N independent tests find it with probability 1 − (1 − p)^N.',
    prerequisites: ['complement-rule', 'union-overlap'],
    furtherReading: [{ label: 'Monte Carlo method', url: 'https://en.wikipedia.org/wiki/Monte_Carlo_method' }],
  },
  'algebra-closure': {
    name: 'Algebra of events', kind: 'definition', slides: [27, 30, 33], diagnosable: true,
    summary: 'Contains Ω and is closed under complements and finite unions (and so under finite intersections).',
    prerequisites: [],
    furtherReading: [],
  },
  'sigma-algebra': {
    name: 'σ-algebra of events', kind: 'definition', slides: [34, 37, 38], diagnosable: true,
    summary: 'An algebra that is also closed under countable unions; this makes limits like single points into events.',
    prerequisites: ['algebra-closure'],
    furtherReading: [{ label: 'σ-algebra', url: 'https://en.wikipedia.org/wiki/%CE%A3-algebra' }],
  },
  'disjoint-events': {
    name: 'Disjoint events & σ-additivity (P3)', kind: 'axiom', slides: [48, 51], diagnosable: true,
    summary: 'Probabilities add only for pairwise disjoint events. Disjoint is not the same as independent.',
    prerequisites: [],
    furtherReading: [{ label: 'Probability axioms', url: 'https://en.wikipedia.org/wiki/Probability_axioms' }],
  },
  'complement-rule': {
    name: 'Complement rule', kind: 'property', slides: [53, 54], diagnosable: true,
    summary: 'P(Aᶜ) = 1 − P(A). Often “not A” is much easier to compute than A.',
    prerequisites: ['disjoint-events'],
    furtherReading: [],
  },
  'union-overlap': {
    name: 'Union of overlapping events', kind: 'property', slides: [58, 59, 24], diagnosable: true,
    summary: 'P(A ∪ B) = P(A) + P(B) − P(A ∩ B). Adding probabilities of overlapping events double-counts.',
    prerequisites: ['disjoint-events'],
    furtherReading: [{ label: 'Inclusion–exclusion principle', url: 'https://en.wikipedia.org/wiki/Inclusion%E2%80%93exclusion_principle' }],
  },
};

// What the Root Cause Debugger can conclude. `statement` is shown to the student as the
// hypothesis ("why"), never as a verdict.
export const misconceptions = {
  'mc-positive-points': { conceptId: 'point-prob', cause: 'incorrect_mental_model', statement: 'You may be carrying over the idea “if something can happen, its probability must be positive”. That holds for dice and coins, but not for a point on a continuous interval.' },
  'mc-additivity-many': { conceptId: 'point-prob', cause: 'missing_prerequisite', statement: 'The missing step seems to be that many equal positive probabilities eventually add up to more than 1, which is why a single point must get 0.' },
  'mc-point-vs-interval': { conceptId: 'point-prob', cause: 'misunderstood_terminology', statement: 'It looks like “exactly 0.5” was read as “up to 0.5”. The question was about the single point, not the interval [0, 0.5).' },
  'mc-zero-impossible': { conceptId: 'point-prob', cause: 'incorrect_mental_model', statement: 'You may be treating “probability 0” as “impossible”. Impossible events have probability 0, but an event with probability 0 can still happen.' },
  'mc-zero-direction': { conceptId: 'point-prob', cause: 'conceptual_misconception', statement: 'You know a single point can occur with probability 0, but the implication got reversed: P(∅) = 0 does not mean every probability-0 event is ∅.' },
  'mc-interval-length': { conceptId: 'interval-prob', cause: 'missing_prerequisite', statement: 'The building block P([a, b)) = b − a (probability equals length) seems to be missing, and the rest of the topic rests on it.' },
  'mc-point-unclear': { conceptId: 'point-prob', cause: 'insufficient_evidence', statement: 'You handle intervals fine, but the step from intervals to single points is unclear. We can’t yet tell why, so treat this as a lead rather than a diagnosis.' },
  'mc-one-timeline': { conceptId: 'geo-prob', cause: 'incorrect_mental_model', statement: 'You seem to model two random arrival times as one timeline (a length ratio). Two random times form a point in a square, so the answer is an area ratio.' },
  'mc-region-compute': { conceptId: 'geo-prob', cause: 'procedural_mistake', statement: 'You set up the right square, but the area of the meeting region went wrong along the way.' },
  'mc-area-ratio': { conceptId: 'geo-prob', cause: 'missing_prerequisite', statement: 'The core rule P(A) = area(A) / area(Ω) seems to be missing, so geometric questions have nothing to stand on yet.' },
  'mc-geo-unclear': { conceptId: 'geo-prob', cause: 'insufficient_evidence', statement: 'Area ratios look fine, but setting up a problem like the meeting problem is unclear. We don’t have enough evidence to say why yet.' },
  'mc-event-vs-complement': { conceptId: 'complement-rule', cause: 'conceptual_misconception', statement: 'The event and its complement seem to get swapped: the quantity you computed describes “it does NOT happen”.' },
  'mc-complement-missing': { conceptId: 'complement-rule', cause: 'missing_prerequisite', statement: 'The complement rule P(Aᶜ) = 1 − P(A) seems to be missing. Several results in this lecture depend on it.' },
  'mc-complement-unclear': { conceptId: 'complement-rule', cause: 'insufficient_evidence', statement: 'You can use P(Aᶜ) = 1 − P(A), but connecting it to results like P(∅) = 0 is unclear. Not enough evidence to say why yet.' },
  'mc-add-overlapping': { conceptId: 'union-overlap', cause: 'incorrect_mental_model', statement: 'You seem to add probabilities of events that can happen together. Addition only works for disjoint events; otherwise the overlap is counted twice.' },
  'mc-prob-above-one': { conceptId: 'union-overlap', cause: 'conceptual_misconception', statement: 'A result above 1 was accepted as a probability. Adding overlapping events produced it, and the range rule 0 ≤ P ≤ 1 should have flagged it.' },
  'mc-union-vs-intersection': { conceptId: 'union-overlap', cause: 'misunderstood_terminology', statement: 'The symbols got swapped: ∪ means “A or B (or both)”, ∩ means “both A and B”.' },
  'mc-union-missing': { conceptId: 'union-overlap', cause: 'missing_prerequisite', statement: 'The formula P(A ∪ B) = P(A) + P(B) − P(A ∩ B) seems to be missing.' },
  'mc-union-unclear': { conceptId: 'union-overlap', cause: 'insufficient_evidence', statement: 'Unions of overlapping events are unclear, but we don’t have enough evidence to say why yet.' },
  'mc-repeat-unclear': { conceptId: 'union-overlap', cause: 'insufficient_evidence', statement: 'Repeated tests are unclear. The evidence doesn’t point to a specific cause yet.' },
  'mc-sigma-adds': { conceptId: 'sigma-algebra', cause: 'misunderstood_terminology', statement: 'You know what an algebra guarantees, but not what the “σ” adds. The new requirement is closure under countable unions.' },
  'mc-algebra-missing': { conceptId: 'algebra-closure', cause: 'missing_prerequisite', statement: 'The definition of an algebra (Ω, complements, finite unions) seems to be missing, so the step up to a σ-algebra has no base.' },
  'mc-sigma-unclear': { conceptId: 'sigma-algebra', cause: 'insufficient_evidence', statement: 'You know the closure rules, but the σ-algebra itself is unclear. Not enough evidence to say why yet.' },
  'mc-disjoint-independent': { conceptId: 'disjoint-events', cause: 'conceptual_misconception', statement: '“Disjoint” and “independent” seem to be treated as the same thing. Disjoint means they can’t happen together; independent means P(A ∩ B) = P(A)·P(B).' },
  'mc-disjoint-words': { conceptId: 'disjoint-events', cause: 'misunderstood_terminology', statement: 'You compute with “no overlap” correctly, but the name of the condition in P3 got mixed up.' },
  'mc-intersection-missing': { conceptId: 'disjoint-events', cause: 'missing_prerequisite', statement: 'Intersection vs union of events seems to be unclear, and P3 is built on it.' },
  'mc-disjoint-unclear': { conceptId: 'disjoint-events', cause: 'insufficient_evidence', statement: 'You handle overlaps, but P3 itself is unclear. Not enough evidence to say why yet.' },
};

// Core questions (origin 'prototype' = written by the team) and follow-up probes.
// `routes` (core) map a trigger to a probe: option id, 'dont_know', or 'guess'
// (correct answer + "I'm guessing"). `fallback` is used only when the probe was skipped:
// a wrong core answer then still counts as a weak symptom (low certainty).
// Probe `rules` are matched in order on {parent trigger, probe result}.
export const questions = {
  // ---------- Topic 1 ----------
  'q-pt': {
    topicId: 'topic-l2-geo', conceptId: 'point-prob', core: true, kind: 'mcq', origin: 'prototype',
    prompt: 'A point is thrown uniformly onto [0, 1). What is the probability that it lands exactly on 0.5?',
    options: [{ id: 'a', text: '1/2' }, { id: 'b', text: '0' }, { id: 'c', text: 'A tiny positive number' }],
    correct: 'b',
    purpose: 'Checks how you think about probability on a continuous interval.',
    observe: { a: 'chose “1/2”', b: 'chose “0”', c: 'chose “a tiny positive number”' },
    routes: { a: 'q-pt-f-interval', c: 'q-pt-f-eps', dont_know: 'q-pt-f-interval', guess: 'q-pt-f-interval' },
    fallback: { a: 'mc-point-vs-interval', c: 'mc-positive-points' },
  },
  'q-pt-f-eps': {
    parent: 'q-pt', kind: 'mcq', origin: 'demo',
    prompt: 'Suppose every point in [0, 1) had the same tiny probability ε > 0. What happens if you add up the probabilities of more and more different points?',
    options: [
      { id: 'a', text: 'The sum always stays below 1' },
      { id: 'b', text: 'Once you take more than 1/ε points, the sum is bigger than 1' },
      { id: 'c', text: 'It depends on where the points are' },
    ],
    correct: 'b',
    whyAsked: 'Your previous answer could come from two different ideas. This question helps tell them apart.',
    observe: { a: 'said the sum stays below 1', b: 'saw that the sum passes 1 after 1/ε points', c: 'said it depends on where the points are' },
    rules: [
      { parent: ['c'], probe: ['b'], result: { type: 'gap', misconception: 'mc-positive-points', certainty: 'medium' } },
      { parent: ['c'], probe: ['a', 'c', 'dont_know'], result: { type: 'gap', misconception: 'mc-additivity-many', certainty: 'high' } },
    ],
  },
  'q-pt-f-interval': {
    parent: 'q-pt', kind: 'mcq', origin: 'demo',
    prompt: 'Same point, uniform on [0, 1). What is the probability that it lands in the interval [0, 0.5)?',
    options: [{ id: 'a', text: '0.5' }, { id: 'b', text: '0' }, { id: 'c', text: '1' }],
    correct: 'a',
    whyAsked: 'This checks the building block the first question relies on.',
    observe: { a: 'answered 0.5 for [0, 0.5)', b: 'answered 0 for [0, 0.5)', c: 'answered 1 for [0, 0.5)' },
    rules: [
      { parent: ['a'], probe: ['correct'], result: { type: 'gap', misconception: 'mc-point-vs-interval', certainty: 'medium' } },
      { parent: ['a', 'dont_know', 'guess'], probe: ['incorrect', 'dont_know'], result: { type: 'gap', misconception: 'mc-interval-length', certainty: 'high' } },
      { parent: ['dont_know'], probe: ['correct'], result: { type: 'gap', misconception: 'mc-point-unclear', certainty: 'low' } },
      { parent: ['guess'], probe: ['correct'], result: { type: 'note', note: 'Correct, though you said you were guessing. The follow-up suggests the basics are in place.' } },
    ],
  },
  'q-geo': {
    topicId: 'topic-l2-geo', conceptId: 'geo-prob', core: true, kind: 'mcq', origin: 'prototype',
    prompt: 'Two people arrive at random within one hour and each waits 15 minutes. What is the probability they meet?',
    options: [{ id: 'a', text: '1/4' }, { id: 'b', text: '9/16' }, { id: 'c', text: '7/16' }],
    correct: 'c',
    purpose: 'Checks how you turn a word problem into a geometric model.',
    observe: { a: 'chose 1/4', b: 'chose 9/16', c: 'chose 7/16' },
    routes: { a: 'q-geo-f-omega', b: 'q-geo-f-triangles', dont_know: 'q-geo-f-area', guess: 'q-geo-f-area' },
    fallback: { a: 'mc-one-timeline', b: 'mc-event-vs-complement' },
  },
  'q-geo-f-omega': {
    parent: 'q-geo', kind: 'mcq', origin: 'demo',
    prompt: 'In the meeting problem, what is the sample space Ω?',
    options: [
      { id: 'a', text: 'One timeline: the hour [0, 1]' },
      { id: 'b', text: 'The unit square [0, 1]²: both arrival times together' },
      { id: 'c', text: 'The 15-minute waiting window' },
    ],
    correct: 'b',
    whyAsked: 'Before looking at the answer, we want to see how you set up the model.',
    observe: { a: 'picked one timeline as Ω', b: 'picked the unit square as Ω', c: 'picked the 15-minute window as Ω' },
    rules: [
      { parent: ['a'], probe: ['a', 'c'], result: { type: 'gap', misconception: 'mc-one-timeline', certainty: 'high' } },
      { parent: ['a'], probe: ['b'], result: { type: 'gap', misconception: 'mc-region-compute', certainty: 'medium' } },
      { parent: ['a'], probe: ['dont_know'], result: { type: 'gap', misconception: 'mc-one-timeline', certainty: 'medium' } },
    ],
  },
  'q-geo-f-triangles': {
    parent: 'q-geo', kind: 'mcq', origin: 'demo',
    prompt: 'In the unit square of arrival times, the two corner triangles (each with legs 3/4) contain which outcomes?',
    options: [
      { id: 'a', text: 'The two people meet' },
      { id: 'b', text: 'The two people do NOT meet' },
      { id: 'c', text: 'One person is late' },
    ],
    correct: 'b',
    whyAsked: 'Your answer is a number that appears in a correct solution. This checks which part of the solution it came from.',
    observe: { a: 'said the triangles are “they meet”', b: 'said the triangles are “they do NOT meet”', c: 'said the triangles are “one person is late”' },
    rules: [
      { parent: ['b'], probe: ['b'], result: { type: 'slip', conceptId: 'geo-prob', note: 'You knew the triangles are “do not meet” and found their area. The last step 1 − 9/16 seems to have been skipped. That looks like a slip, not a gap.' } },
      { parent: ['b'], probe: ['a', 'c', 'dont_know'], result: { type: 'gap', misconception: 'mc-event-vs-complement', certainty: 'high' } },
    ],
  },
  'q-geo-f-area': {
    parent: 'q-geo', kind: 'mcq', origin: 'demo',
    prompt: 'A point is uniform in a 2 × 2 square. What is the probability that it lands in a fixed 1 × 1 square inside it?',
    options: [{ id: 'a', text: '1/4' }, { id: 'b', text: '1/2' }, { id: 'c', text: '1' }],
    correct: 'a',
    whyAsked: 'This checks the basic area idea that the meeting problem is built on.',
    observe: { a: 'answered 1/4 (area ratio)', b: 'answered 1/2', c: 'answered 1' },
    rules: [
      { parent: ['dont_know'], probe: ['correct'], result: { type: 'gap', misconception: 'mc-geo-unclear', certainty: 'low' } },
      { parent: ['dont_know', 'guess'], probe: ['incorrect', 'dont_know'], result: { type: 'gap', misconception: 'mc-area-ratio', certainty: 'high' } },
      { parent: ['guess'], probe: ['correct'], result: { type: 'note', note: 'Correct, though you said you were guessing. The area idea itself looks solid.' } },
    ],
  },
  'q-test': {
    topicId: 'topic-l2-geo', conceptId: 'rand-testing', core: true, kind: 'mcq', origin: 'prototype',
    prompt: 'One random test finds a bug with probability p. After N independent tests, P(bug found at least once) is…',
    options: [{ id: 'a', text: 'N·p' }, { id: 'b', text: '1 − (1 − p)^N' }, { id: 'c', text: '(1 − p)^N' }],
    correct: 'b',
    purpose: 'Checks how you combine many independent attempts.',
    observe: { a: 'chose N·p', b: 'chose 1 − (1 − p)^N', c: 'chose (1 − p)^N' },
    routes: { a: 'q-test-f-np', c: 'q-test-f-open', dont_know: 'q-test-f-compl', guess: 'q-test-f-compl' },
    fallback: { a: 'mc-add-overlapping', c: 'mc-event-vs-complement' },
  },
  'q-test-f-np': {
    parent: 'q-test', kind: 'mcq', origin: 'demo',
    prompt: 'Take p = 0.5 and N = 3. What does N·p give, and what does that tell you?',
    options: [
      { id: 'a', text: '1.5, which can’t be a probability, so N·p can’t be the right formula' },
      { id: 'b', text: '1.5, so there is a 150% chance' },
      { id: 'c', text: '0.5, the same as one test' },
    ],
    correct: 'a',
    whyAsked: 'Trying the formula on concrete numbers shows where the reasoning goes wrong.',
    observe: { a: 'noticed 1.5 is not a probability', b: 'accepted a 150% chance', c: 'said N·p gives 0.5' },
    rules: [
      { parent: ['a'], probe: ['a'], result: { type: 'gap', misconception: 'mc-add-overlapping', certainty: 'medium' } },
      { parent: ['a'], probe: ['b'], result: { type: 'gap', misconception: 'mc-prob-above-one', certainty: 'high' } },
      { parent: ['a'], probe: ['c', 'dont_know'], result: { type: 'gap', misconception: 'mc-repeat-unclear', certainty: 'low' } },
    ],
  },
  'q-test-f-open': {
    parent: 'q-test', kind: 'open', origin: 'demo',
    prompt: 'In a few words: which event does (1 − p)^N describe?',
    placeholder: 'e.g. “the probability that …”',
    whyAsked: 'You picked a formula from a correct solution. We want to know which event you think it measures.',
    // Demo-mode rubric (keyword check). A live AI would read the reasoning instead.
    rubric: {
      consistent: ['miss', 'not found', 'never', 'none', 'no test', 'fail', 'not detect', "doesn't find", 'does not find', 'not discover', 'undetected', 'all tests miss', 'not caught', 'no bug found', 'not find'],
    },
    observe: { consistent: 'described it as “every test misses the bug”', unclear: 'described it in a way that doesn’t match “every test misses”' },
    rules: [
      { parent: ['c'], probe: ['consistent'], result: { type: 'slip', conceptId: 'complement-rule', note: 'You described (1 − p)^N as “every test misses the bug”, which is right. Picking it for “found at least once” looks like a slip, not a gap.' } },
      { parent: ['c'], probe: ['unclear', 'dont_know'], result: { type: 'gap', misconception: 'mc-event-vs-complement', certainty: 'medium' } },
    ],
  },
  'q-test-f-compl': {
    parent: 'q-test', kind: 'mcq', origin: 'demo',
    prompt: 'If P(A) = 0.2, what is P(Aᶜ), the probability that A does not happen?',
    options: [{ id: 'a', text: '0.8' }, { id: 'b', text: '0.2' }, { id: 'c', text: '1.2' }],
    correct: 'a',
    whyAsked: 'This checks a building block the testing formula depends on.',
    observe: { a: 'answered 0.8', b: 'answered 0.2', c: 'answered 1.2' },
    rules: [
      { parent: ['dont_know'], probe: ['correct'], result: { type: 'gap', misconception: 'mc-repeat-unclear', certainty: 'low' } },
      { parent: ['dont_know', 'guess'], probe: ['incorrect', 'dont_know'], result: { type: 'gap', misconception: 'mc-complement-missing', certainty: 'high' } },
      { parent: ['guess'], probe: ['correct'], result: { type: 'note', note: 'Correct, though you said you were guessing. The complement step looks solid.' } },
    ],
  },

  // ---------- Topic 2 ----------
  'q-sigma': {
    topicId: 'topic-l2-axioms', conceptId: 'sigma-algebra', core: true, kind: 'mcq', origin: 'prototype',
    prompt: 'Which requirement turns an algebra into a σ-algebra?',
    options: [{ id: 'a', text: 'Closed under complements' }, { id: 'b', text: 'Closed under countable unions' }, { id: 'c', text: 'Contains the empty set' }],
    correct: 'b',
    purpose: 'Checks what you know about which sets count as events.',
    observe: { a: 'chose “closed under complements”', b: 'chose “closed under countable unions”', c: 'chose “contains the empty set”' },
    routes: { a: 'q-sigma-f-algebra', c: 'q-sigma-f-algebra', dont_know: 'q-sigma-f-algebra', guess: 'q-sigma-f-algebra' },
    fallback: { a: 'mc-sigma-adds', c: 'mc-sigma-adds' },
  },
  'q-sigma-f-algebra': {
    parent: 'q-sigma', kind: 'mcq', origin: 'demo',
    prompt: 'Which of these does an ordinary algebra of events already guarantee?',
    options: [
      { id: 'a', text: 'Ω, complements and finite unions' },
      { id: 'b', text: 'Only Ω itself' },
      { id: 'c', text: 'Countable unions' },
    ],
    correct: 'a',
    whyAsked: 'To tell whether the missing piece is the σ-part or the algebra underneath it.',
    observe: { a: 'listed Ω, complements and finite unions', b: 'said an algebra only guarantees Ω', c: 'said an algebra guarantees countable unions' },
    rules: [
      { parent: ['a', 'c'], probe: ['correct'], result: { type: 'gap', misconception: 'mc-sigma-adds', certainty: 'medium' } },
      { parent: ['a', 'c', 'dont_know', 'guess'], probe: ['incorrect', 'dont_know'], result: { type: 'gap', misconception: 'mc-algebra-missing', certainty: 'high' } },
      { parent: ['dont_know'], probe: ['correct'], result: { type: 'gap', misconception: 'mc-sigma-unclear', certainty: 'low' } },
      { parent: ['guess'], probe: ['correct'], result: { type: 'note', note: 'Correct, though you said you were guessing. The algebra basics look solid.' } },
    ],
  },
  'q-ax': {
    topicId: 'topic-l2-axioms', conceptId: 'disjoint-events', core: true, kind: 'mcq', origin: 'prototype',
    prompt: 'P3 (σ-additivity) lets you add the probabilities of events that are…',
    options: [{ id: 'a', text: 'Independent' }, { id: 'b', text: 'Equally likely' }, { id: 'c', text: 'Pairwise disjoint' }],
    correct: 'c',
    purpose: 'Checks when probabilities may simply be added.',
    observe: { a: 'chose “independent”', b: 'chose “equally likely”', c: 'chose “pairwise disjoint”' },
    routes: { a: 'q-ax-f-overlap', b: 'q-ax-f-overlap', dont_know: 'q-ax-f-overlap', guess: 'q-ax-f-overlap' },
    fallback: { a: 'mc-disjoint-independent', b: 'mc-disjoint-words' },
  },
  'q-ax-f-overlap': {
    parent: 'q-ax', kind: 'mcq', origin: 'demo',
    prompt: 'A and B are disjoint, P(A) = 0.3 and P(B) = 0.4. What is P(A ∩ B)?',
    options: [{ id: 'a', text: '0' }, { id: 'b', text: '0.12' }, { id: 'c', text: '0.7' }],
    correct: 'a',
    whyAsked: 'This separates three possible reasons for the first answer.',
    observe: { a: 'answered 0', b: 'answered 0.12 (multiplied)', c: 'answered 0.7 (added)' },
    rules: [
      { parent: ['a', 'b', 'dont_know', 'guess'], probe: ['b'], result: { type: 'gap', misconception: 'mc-disjoint-independent', certainty: 'high' } },
      { parent: ['a', 'b', 'dont_know', 'guess'], probe: ['c', 'dont_know'], result: { type: 'gap', misconception: 'mc-intersection-missing', certainty: 'high' } },
      { parent: ['a', 'b'], probe: ['a'], result: { type: 'gap', misconception: 'mc-disjoint-words', certainty: 'medium' } },
      { parent: ['dont_know'], probe: ['a'], result: { type: 'gap', misconception: 'mc-disjoint-unclear', certainty: 'low' } },
      { parent: ['guess'], probe: ['a'], result: { type: 'note', note: 'Correct, though you said you were guessing. You handle disjoint events correctly.' } },
    ],
  },
  'q-union': {
    topicId: 'topic-l2-axioms', conceptId: 'union-overlap', core: true, kind: 'mcq', origin: 'demo',
    prompt: 'P(A) = 0.5, P(B) = 0.4 and P(A ∩ B) = 0.2. What is P(A ∪ B)?',
    options: [{ id: 'a', text: '0.9' }, { id: 'b', text: '0.7' }, { id: 'c', text: '0.2' }],
    correct: 'b',
    purpose: 'Checks how you combine events that can happen together.',
    observe: { a: 'answered 0.9', b: 'answered 0.7', c: 'answered 0.2' },
    routes: { a: 'q-union-f-why', c: 'q-union-f-symbol', dont_know: 'q-union-f-disjoint', guess: 'q-union-f-disjoint' },
    fallback: { a: 'mc-add-overlapping', c: 'mc-union-vs-intersection' },
  },
  'q-union-f-why': {
    parent: 'q-union', kind: 'mcq', origin: 'demo',
    prompt: 'Is it correct to simply add P(A) + P(B) here?',
    options: [
      { id: 'a', text: 'No: A and B overlap, so the overlap A ∩ B would be counted twice' },
      { id: 'b', text: 'Yes: P(A ∪ B) is always P(A) + P(B)' },
      { id: 'c', text: 'Only if A and B are independent' },
    ],
    correct: 'a',
    whyAsked: 'This checks whether the rule itself is unclear, or only how it was applied this time.',
    observe: { a: 'said the overlap would be counted twice', b: 'said P(A ∪ B) is always the sum', c: 'tied addition to independence' },
    rules: [
      { parent: ['a'], probe: ['a'], result: { type: 'slip', conceptId: 'union-overlap', note: 'You know the overlap must not be counted twice, so 0.9 looks like a slip rather than a gap.' } },
      { parent: ['a'], probe: ['b', 'dont_know'], result: { type: 'gap', misconception: 'mc-add-overlapping', certainty: 'high' } },
      { parent: ['a'], probe: ['c'], result: { type: 'gap', misconception: 'mc-disjoint-independent', certainty: 'medium' } },
    ],
  },
  'q-union-f-symbol': {
    parent: 'q-union', kind: 'mcq', origin: 'demo',
    prompt: 'Which event is A ∪ B?',
    options: [
      { id: 'a', text: 'A or B (or both) happens' },
      { id: 'b', text: 'Both A and B happen' },
      { id: 'c', text: 'Neither A nor B happens' },
    ],
    correct: 'a',
    whyAsked: 'Your answer equals one of the given numbers. This checks how you read the symbol.',
    observe: { a: 'read ∪ as “A or B”', b: 'read ∪ as “both A and B”', c: 'read ∪ as “neither”' },
    rules: [
      { parent: ['c'], probe: ['a'], result: { type: 'gap', misconception: 'mc-union-missing', certainty: 'medium' } },
      { parent: ['c'], probe: ['b'], result: { type: 'gap', misconception: 'mc-union-vs-intersection', certainty: 'high' } },
      { parent: ['c'], probe: ['c', 'dont_know'], result: { type: 'gap', misconception: 'mc-union-vs-intersection', certainty: 'medium' } },
    ],
  },
  'q-union-f-disjoint': {
    parent: 'q-union', kind: 'mcq', origin: 'demo',
    prompt: 'A and B are disjoint, P(A) = 0.3 and P(B) = 0.2. What is P(A ∪ B)?',
    options: [{ id: 'a', text: '0.5' }, { id: 'b', text: '0.06' }, { id: 'c', text: '0.3' }],
    correct: 'a',
    whyAsked: 'This checks the simpler case first: events that cannot overlap.',
    observe: { a: 'answered 0.5', b: 'answered 0.06 (multiplied)', c: 'answered 0.3' },
    rules: [
      { parent: ['dont_know'], probe: ['a'], result: { type: 'gap', misconception: 'mc-union-unclear', certainty: 'low' } },
      { parent: ['dont_know', 'guess'], probe: ['b'], result: { type: 'gap', misconception: 'mc-disjoint-independent', certainty: 'high' } },
      { parent: ['dont_know', 'guess'], probe: ['c', 'dont_know'], result: { type: 'gap', misconception: 'mc-union-missing', certainty: 'medium' } },
      { parent: ['guess'], probe: ['a'], result: { type: 'note', note: 'Correct, though you said you were guessing. The follow-up looks solid.' } },
    ],
  },
  'q-zero': {
    topicId: 'topic-l2-axioms', conceptId: 'complement-rule', core: true, kind: 'mcq', origin: 'demo',
    prompt: 'Which statement follows from the axioms of probability?',
    options: [{ id: 'a', text: 'P(∅) = 0' }, { id: 'b', text: 'If P(A) = 0, then A = ∅' }, { id: 'c', text: 'P(Aᶜ) = P(A)' }],
    correct: 'a',
    purpose: 'Checks what the axioms let you conclude, and what they don’t.',
    observe: { a: 'chose P(∅) = 0', b: 'chose “if P(A) = 0, then A = ∅”', c: 'chose P(Aᶜ) = P(A)' },
    routes: { b: 'q-zero-f-point', c: 'q-zero-f-compl', dont_know: 'q-zero-f-compl', guess: 'q-zero-f-compl' },
    fallback: { b: 'mc-zero-impossible', c: 'mc-complement-missing' },
  },
  'q-zero-f-point': {
    parent: 'q-zero', kind: 'mcq', origin: 'demo',
    prompt: 'A point is thrown uniformly onto [0, 1). Is the event “the point equals exactly 0.3” the empty set?',
    options: [
      { id: 'a', text: 'No: it can happen, but its probability is 0' },
      { id: 'b', text: 'Yes: its probability is 0, so it is empty' },
      { id: 'c', text: 'It has a small positive probability' },
    ],
    correct: 'a',
    whyAsked: 'This links your answer to an example from the first half of the lecture.',
    observe: { a: 'said it can happen with probability 0', b: 'said it is empty because its probability is 0', c: 'said it has a small positive probability' },
    rules: [
      { parent: ['b'], probe: ['a'], result: { type: 'gap', misconception: 'mc-zero-direction', certainty: 'medium' } },
      { parent: ['b'], probe: ['b', 'dont_know'], result: { type: 'gap', misconception: 'mc-zero-impossible', certainty: 'high' } },
      { parent: ['b'], probe: ['c'], result: { type: 'gap', misconception: 'mc-positive-points', certainty: 'high' } },
    ],
  },
  'q-zero-f-compl': {
    parent: 'q-zero', kind: 'mcq', origin: 'demo',
    prompt: 'If P(A) = 0.35, what is P(Aᶜ)?',
    options: [{ id: 'a', text: '0.65' }, { id: 'b', text: '0.35' }, { id: 'c', text: '0' }],
    correct: 'a',
    whyAsked: 'P(∅) = 0 is derived from the complement rule (slide 54). This checks that rule.',
    observe: { a: 'answered 0.65', b: 'answered 0.35', c: 'answered 0' },
    rules: [
      { parent: ['c'], probe: ['a'], result: { type: 'slip', conceptId: 'complement-rule', note: 'You apply the complement rule correctly, so picking P(Aᶜ) = P(A) looks like a misread rather than a gap.' } },
      { parent: ['c', 'dont_know', 'guess'], probe: ['b', 'c', 'dont_know'], result: { type: 'gap', misconception: 'mc-complement-missing', certainty: 'high' } },
      { parent: ['dont_know'], probe: ['a'], result: { type: 'gap', misconception: 'mc-complement-unclear', certainty: 'low' } },
      { parent: ['guess'], probe: ['a'], result: { type: 'note', note: 'Correct, though you said you were guessing. The complement rule looks solid.' } },
    ],
  },
};

// Targeted explanations per root concept, in several genuinely different strategies.
// Each block cites a slide (`page`) or is marked `external` (not from the slides).
export const explanations = {
  'point-prob': {
    steps: [
      { text: 'On [0, 1) there are uncountably many points. If each one had the same positive probability ε, then any group of more than 1/ε points would already add up to more than 1. That is impossible, because P(Ω) = 1.', page: 4 },
      { text: 'So every single point gets probability 0. Probability is assigned to intervals instead: P([a, b)) = b − a.', page: 5 },
      { text: 'Probability 0 does not mean impossible: the point lands somewhere, yet each exact value has probability 0.', external: true },
    ],
    example: [
      { text: 'What is P(X = 0.7)? The “interval” [0.7, 0.7] has length 0, so P = 0.', page: 5 },
      { text: 'What is P(0.6 ≤ X < 0.8)? The interval has length 0.2, so P = 0.2.', page: 5 },
      { text: 'Now shrink the interval: P(0.7 ≤ X < 0.7 + h) = h. As h → 0 this goes to 0, which is exactly the single point.', external: true },
    ],
    analogy: [
      { text: 'Ask for the chance that a random hash equals one exact real number: 0. The chance it lands in [0.3, 0.4) is 0.1.', external: true, origin: 'prototype' },
      { text: 'Like a dart on a board: it always hits some exact spot, but the chance of hitting a spot you named in advance is zero. Only regions have positive chance.', external: true },
    ],
    formal: [
      { text: 'Geometric definition: P(A) = m(A) / m(Ω), where m is length here.', page: 6 },
      { text: 'A single point {x} has length m({x}) = 0 and m([0, 1)) = 1, so P({x}) = 0 / 1 = 0.', page: 6 },
    ],
    visual: {
      diagram: 'number-line',
      blocks: [
        { text: 'The shaded interval [0.3, 0.5) has length 0.2, so its probability is 0.2. The dot at 0.7 has no length, so its probability is 0.', page: 5 },
      ],
    },
    focus: {
      'mc-positive-points': 'Your answers suggest the idea “if it can happen, it must have positive probability”. Let’s see why that breaks on [0, 1).',
      'mc-additivity-many': 'The key step is what happens when you add many equal positive probabilities.',
      'mc-point-vs-interval': 'The question is about one exact point, not the interval up to that point.',
      'mc-zero-impossible': 'The point example from the start of the lecture is exactly a probability-0 event that does happen.',
      'mc-zero-direction': 'Impossible ⇒ probability 0 is true. The reverse direction is not.',
      'mc-point-unclear': 'You already know intervals, so we build the single point from them.',
    },
  },
  'interval-prob': {
    steps: [
      { text: 'For a point thrown uniformly onto [0, 1), all positions are equally likely, so the chance of landing in a piece depends only on the piece’s length.', page: 4 },
      { text: 'Definition: P([a, b)) = b − a for [a, b) inside [0, 1).', page: 5 },
      { text: 'Disjoint intervals add: P([0, 0.2) ∪ [0.5, 0.7)) = 0.2 + 0.2 = 0.4.', page: 5 },
    ],
    example: [
      { text: 'P([0.25, 0.75)) = 0.5. Also P([0, 0.5)) = P([0.5, 1)) = 0.5: the two halves are equally likely, as slide 5 points out.', page: 5 },
      { text: 'P([0.9, 1)) = 0.1, small because the piece is short, not because it is near the end.', page: 5 },
    ],
    analogy: [
      { text: 'Drop a pin uniformly on a 1-metre ruler. The chance it lands in a 30 cm stretch is 0.3, wherever that stretch is.', external: true },
    ],
    formal: [
      { text: 'With Ω = [0, 1) and m(Ω) = 1: P([a, b)) = m([a, b)) / m(Ω) = (b − a) / 1.', page: 6 },
      { text: 'For pairwise disjoint [aᵢ, bᵢ): P(⋃ [aᵢ, bᵢ)) = Σ (bᵢ − aᵢ).', page: 5 },
    ],
    visual: {
      diagram: 'number-line',
      blocks: [{ text: 'Probability is the length of the shaded part. Here [0.3, 0.5) has probability 0.2.', page: 5 }],
    },
    focus: {
      'mc-interval-length': 'This is the building block for the whole topic: probability = length.',
    },
  },
  'geo-prob': {
    steps: [
      { text: 'Geometric probability: P(A) = m(A) / m(Ω), the share of the region that belongs to the event.', page: 6 },
      { text: 'Two people means two arrival times (x, y). One outcome is a point in the unit square Ω = [0, 1]², not a point on one timeline.', page: 9 },
      { text: 'They meet when |x − y| ≤ 1/4. The “don’t meet” region is two corner triangles with legs 3/4, total area (3/4)² = 9/16.', page: 10 },
      { text: 'So P(meet) = 1 − 9/16 = 7/16.', page: 10 },
    ],
    example: [
      { text: 'Same method, smaller wait: each waits 30 minutes (1/2 hour). The “don’t meet” triangles have legs 1/2, total area (1/2)² = 1/4.', external: true },
      { text: 'So P(meet) = 1 − 1/4 = 3/4. Longer waits give a wider diagonal band and a higher chance.', external: true },
    ],
    analogy: [
      { text: 'Picture a 60 × 60 grid of minutes. Each cell is one pair (her arrival, his arrival). Shade the cells where the arrivals differ by at most 15 minutes: a diagonal band. The probability is the shaded share of the grid.', external: true },
    ],
    formal: [
      { text: 'Let Ω ⊂ ℝⁿ be bounded and A ⊂ Ω have finite n-dimensional volume. Then P(A) = m(A) / m(Ω).', page: 6 },
      { text: 'Here n = 2: Ω = [0, 1]², m(Ω) = 1, A = {(x, y) : |x − y| ≤ 1/4}.', page: 9 },
    ],
    visual: {
      diagram: 'meeting-square',
      blocks: [
        { text: 'Each point is a pair of arrival times. The green band |x − y| ≤ 1/4 is “they meet”. The two corner triangles are “they don’t”.', page: 9 },
        { text: 'Band area = 1 − 2 · ½ · (3/4)² = 7/16.', page: 10 },
      ],
    },
    focus: {
      'mc-one-timeline': 'The key move is to treat the two arrival times together as one point in a square.',
      'mc-region-compute': 'Your model is right. Let’s redo the area step by step.',
      'mc-area-ratio': 'Everything in this topic comes back to one rule: probability = share of the area.',
      'mc-geo-unclear': 'Area ratios are fine for you. The harder part is building the square from the story.',
    },
  },
  'complement-rule': {
    steps: [
      { text: 'Ω = A ∪ Aᶜ, and A and Aᶜ are disjoint.', page: 53 },
      { text: 'By P2 and P3: 1 = P(Ω) = P(A) + P(Aᶜ), so P(Aᶜ) = 1 − P(A).', page: 53 },
      { text: 'Use it when “not A” is easier. In the meeting problem the “don’t meet” triangles are easy, so P(meet) = 1 − 9/16. In testing, “every test misses” is easy, (1 − p)^N, so P(found at least once) = 1 − (1 − p)^N.', page: 24 },
    ],
    example: [
      { text: 'P(at least one 6 in 4 dice rolls): “at least one” is messy, but “no 6 at all” is easy: (5/6)⁴ ≈ 0.482.', external: true },
      { text: 'So P(at least one 6) = 1 − 0.482 ≈ 0.518. Always ask: which side, A or Aᶜ, did I just compute?', external: true },
    ],
    analogy: [
      { text: 'A to-do list: if 30% of tasks are left, 70% are done. You never have to count the done ones.', external: true },
    ],
    formal: [
      { text: 'For A ∈ F: Aᶜ ∈ F by F2, Ω = A ∪ Aᶜ with A ∩ Aᶜ = ∅. By P2 and P3, P(A) + P(Aᶜ) = 1.', page: 53 },
      { text: 'Special case: ∅ = Ωᶜ, so P(∅) = 1 − P(Ω) = 0.', page: 54 },
    ],
    focus: {
      'mc-event-vs-complement': 'The thing to watch is which side you computed: the event, or “it does not happen”.',
      'mc-complement-missing': 'This rule is short, and several results in the lecture are built on it.',
      'mc-complement-unclear': 'You can use the rule. Here is how results like P(∅) = 0 follow from it.',
    },
  },
  'union-overlap': {
    steps: [
      { text: 'P3 lets you add probabilities only for disjoint events.', page: 48 },
      { text: 'If A and B overlap, P(A) + P(B) counts A ∩ B twice, so P(A ∪ B) = P(A) + P(B) − P(A ∩ B).', page: 58 },
      { text: 'N tests are not disjoint ways of finding the bug: several tests can find it. So N·p overcounts and can even pass 1. Use the complement instead: 1 − (1 − p)^N.', page: 24 },
    ],
    example: [
      { text: 'P(A) = 0.5, P(B) = 0.4, P(A ∩ B) = 0.2 gives P(A ∪ B) = 0.5 + 0.4 − 0.2 = 0.7.', page: 58 },
      { text: 'Check with testing: p = 0.5, N = 3. N·p = 1.5 is impossible, while 1 − 0.5³ = 0.875 is a valid probability.', page: 24 },
    ],
    analogy: [
      { text: 'Two clubs: chess has 10 students, coding has 8, and 3 are in both. Together that is 15 students, not 18. The 3 were counted twice.', external: true },
    ],
    formal: [
      { text: 'Write A ∪ B = A ∪ (B \\ (A ∩ B)), a disjoint union. By P3, P(A ∪ B) = P(A) + P(B \\ (A ∩ B)) = P(A) + P(B) − P(A ∩ B).', page: 58 },
      { text: 'For n events this becomes inclusion–exclusion.', page: 59 },
    ],
    focus: {
      'mc-add-overlapping': 'Addition is only safe when the events cannot happen together.',
      'mc-prob-above-one': 'A probability above 1 is a red flag. It usually means overlapping events were added.',
      'mc-union-vs-intersection': '∪ is “or”, ∩ is “and”. The formula uses both.',
      'mc-union-missing': 'This is the formula to fall back on whenever events may overlap.',
      'mc-union-unclear': 'Let’s rebuild the union formula from the disjoint case.',
      'mc-repeat-unclear': 'Repeated tests combine many events that can overlap. Here is the safe way.',
    },
  },
  'algebra-closure': {
    steps: [
      { text: 'An algebra F₀ on Ω contains Ω, is closed under complements, and is closed under finite unions.', page: 27 },
      { text: 'From these you also get intersections: A ∩ B is the complement of Aᶜ ∪ Bᶜ.', page: 30 },
      { text: 'So any “not”, “and”, “or” applied finitely many times to events stays inside F₀.', page: 30 },
    ],
    example: [
      { text: 'Ω = {1, 2, 3, 4}, A = {1, 2}. Then {∅, Ω, A, Aᶜ} = {∅, {1, 2, 3, 4}, {1, 2}, {3, 4}} is an algebra: complements and unions never leave the list.', page: 33 },
      { text: 'Remove {3, 4} and it stops being an algebra: the complement of A is missing.', page: 33 },
    ],
    analogy: [
      { text: 'A closed menu: any combination of “not”, “and”, “or” from menu items is still on the menu.', external: true },
    ],
    formal: [
      { text: 'F₀ is an algebra on Ω if (1) Ω ∈ F₀, (2) A ∈ F₀ ⇒ Aᶜ ∈ F₀, (3) A, B ∈ F₀ ⇒ A ∪ B ∈ F₀.', page: 27 },
    ],
    focus: {
      'mc-algebra-missing': 'Before σ-algebras, we need the plain algebra they are built on.',
    },
  },
  'sigma-algebra': {
    steps: [
      { text: 'An algebra is closed under complements and finite unions.', page: 27 },
      { text: 'A σ-algebra adds one requirement: closure under countable unions (F3).', page: 34 },
      { text: 'Why it matters: {a} = ⋂ [a, a + 1/i) is an infinite intersection of intervals. With finite operations only, a single point would not be an event.', page: 37 },
    ],
    example: [
      { text: 'Start from the intervals [a, b) and take the smallest σ-algebra containing them, the Borel σ-algebra. Single points become events.', page: 37 },
      { text: 'So do countable sets and open intervals: (a, b) = [a, b) \\ {a}.', page: 38 },
    ],
    analogy: [
      { text: 'Think of it as the list of questions you are allowed to ask: “not” and infinite “or” never leave the list.', external: true, origin: 'prototype' },
    ],
    formal: [
      { text: 'F is a σ-algebra on Ω if (F1) Ω ∈ F, (F2) A ∈ F ⇒ Aᶜ ∈ F, (F3) A₁, A₂, … ∈ F ⇒ ⋃ Aₙ ∈ F.', page: 34 },
    ],
    focus: {
      'mc-sigma-adds': 'You already have the algebra part. The “σ” is about infinitely many unions.',
      'mc-sigma-unclear': 'We build up from the algebra you know to the σ-algebra.',
    },
  },
  'disjoint-events': {
    steps: [
      { text: 'Disjoint (mutually exclusive) means A ∩ B = ∅: the events cannot happen together.', page: 48 },
      { text: 'P3 (σ-additivity) adds probabilities only of pairwise disjoint events.', page: 48 },
      { text: 'Independent is a different idea: P(A ∩ B) = P(A)·P(B), and both can happen. Two disjoint events with positive probabilities are never independent, since P(A ∩ B) = 0 ≠ P(A)·P(B).', external: true },
    ],
    example: [
      { text: 'Die roll: A = {1, 2}, B = {5}. They are disjoint, so P(A ∪ B) = 2/6 + 1/6 = 1/2.', external: true },
      { text: 'Compare C = “even”, D = “at most 2”: P(C ∩ D) = P({2}) = 1/6 = 1/2 · 1/3, so C and D are independent but not disjoint, and P(C ∪ D) = 1/2 + 1/3 − 1/6 = 2/3.', external: true },
    ],
    analogy: [
      { text: 'It is like a budget: the total is 1, no part is negative, and separate pieces simply add.', external: true, origin: 'prototype' },
    ],
    formal: [
      { text: 'P: F → [0, 1] with P1 P(A) ≥ 0, P2 P(Ω) = 1, P3 for pairwise disjoint Aₙ: P(⋃ Aₙ) = Σ P(Aₙ).', page: 48 },
      { text: 'A probability space is the triple (Ω, F, P).', page: 51 },
    ],
    focus: {
      'mc-disjoint-independent': 'The two words sound similar but mean almost opposite things.',
      'mc-disjoint-words': 'You compute with “no overlap” correctly. This is about naming the condition.',
      'mc-intersection-missing': 'First the picture: what A ∩ B and A ∪ B are.',
      'mc-disjoint-unclear': 'Let’s connect the disjoint case you know to the axiom P3.',
    },
  },
};

// Formative practice. Drafted for this demo with AI assistance and NOT team-reviewed;
// never counted as a formal recheck (A3 Card #6).
export const practiceTasks = [
  { id: 'pr-point-1', conceptId: 'point-prob', prompt: 'X is uniform on [0, 1). Which is larger: P(X = 0.25) or P(0.2 ≤ X < 0.21)?', options: [{ id: 'a', text: 'P(X = 0.25)' }, { id: 'b', text: 'P(0.2 ≤ X < 0.21)' }, { id: 'c', text: 'They are equal' }], correct: 'b', feedback: { right: 'Yes. The interval has length 0.01, so its probability is 0.01 > 0. The single point has probability 0.', wrong: 'Not quite. A single point has length 0, so P(X = 0.25) = 0. The interval has length 0.01, so it wins.' } },
  { id: 'pr-point-2', conceptId: 'point-prob', prompt: 'A generator returns a uniform real number in [0, 1). Someone says: “P(value = 0.5) = 0, so 0.5 can never come out.” Is that right?', options: [{ id: 'a', text: 'Yes: probability 0 means impossible' }, { id: 'b', text: 'No: 0.5 is a possible value; each exact value just has probability 0' }, { id: 'c', text: 'Only for numbers with many decimals' }], correct: 'b', feedback: { right: 'Right. Every exact value has probability 0, yet some value always comes out.', wrong: 'Not quite. If probability 0 meant impossible, no value at all could come out, since every exact value has probability 0.' } },
  { id: 'pr-interval-1', conceptId: 'interval-prob', prompt: 'X is uniform on [0, 1). What is P(0.15 ≤ X < 0.4)?', options: [{ id: 'a', text: '0.25' }, { id: 'b', text: '0.4' }, { id: 'c', text: '0.15' }], correct: 'a', feedback: { right: 'Yes: length 0.4 − 0.15 = 0.25.', wrong: 'Not quite. Probability equals length: 0.4 − 0.15 = 0.25.' } },
  { id: 'pr-interval-2', conceptId: 'interval-prob', prompt: 'X is uniform on [0, 1). What is P(X ∈ [0, 0.1) ∪ [0.6, 0.9))?', options: [{ id: 'a', text: '0.03' }, { id: 'b', text: '0.4' }, { id: 'c', text: '0.3' }], correct: 'b', feedback: { right: 'Yes: disjoint intervals add, 0.1 + 0.3 = 0.4.', wrong: 'Not quite. The intervals are disjoint, so their lengths add: 0.1 + 0.3 = 0.4.' } },
  { id: 'pr-geo-1', conceptId: 'geo-prob', prompt: 'A point is uniform in the unit square. What is P(x < 0.5 and y < 0.5)?', options: [{ id: 'a', text: '0.5' }, { id: 'b', text: '0.25' }, { id: 'c', text: '1' }], correct: 'b', feedback: { right: 'Yes: the region is a 0.5 × 0.5 square with area 0.25.', wrong: 'Not quite. Draw the region: a 0.5 × 0.5 square with area 0.25, out of a total area of 1.' } },
  { id: 'pr-geo-2', conceptId: 'geo-prob', prompt: 'Two buses arrive at uniformly random times within one hour, independently. What is the probability that both arrive in the first 20 minutes?', options: [{ id: 'a', text: '1/3' }, { id: 'b', text: '2/3' }, { id: 'c', text: '1/9' }], correct: 'c', feedback: { right: 'Yes: in the unit square, the region is a 1/3 × 1/3 square with area 1/9.', wrong: 'Not quite. Two times form a point in the unit square; “both in the first third” is a 1/3 × 1/3 square with area 1/9.' } },
  { id: 'pr-compl-1', conceptId: 'complement-rule', prompt: 'A server fails on any given day with probability 0.02, independently. Roughly what is the probability of at least one failure in 7 days?', options: [{ id: 'a', text: '0.87' }, { id: 'b', text: '0.14' }, { id: 'c', text: '0.13' }], correct: 'c', feedback: { right: 'Yes: 1 − 0.98⁷ ≈ 0.13. (0.14 would be 7 · 0.02, which double-counts.)', wrong: 'Not quite. “No failure in 7 days” is 0.98⁷ ≈ 0.87, so “at least one” is 1 − 0.87 ≈ 0.13.' } },
  { id: 'pr-compl-2', conceptId: 'complement-rule', prompt: 'A point is uniform in the unit square. What is P(x + y ≥ 0.2)?', options: [{ id: 'a', text: '0.02' }, { id: 'b', text: '0.98' }, { id: 'c', text: '0.8' }], correct: 'b', feedback: { right: 'Yes. The corner triangle x + y < 0.2 has area 0.02, so the rest is 0.98.', wrong: 'Not quite. The easy part is the small triangle x + y < 0.2 (area 0.02). The event is its complement: 0.98.' } },
  { id: 'pr-union-1', conceptId: 'union-overlap', prompt: 'P(A) = 0.6 and P(B) = 0.5. Can A and B be disjoint?', options: [{ id: 'a', text: 'Yes' }, { id: 'b', text: 'No: then P(A ∪ B) would be 1.1 > 1, so they must overlap' }, { id: 'c', text: 'Only if they are independent' }], correct: 'b', feedback: { right: 'Exactly. The overlap must be at least 0.1.', wrong: 'Not quite. If they were disjoint, P(A ∪ B) = 0.6 + 0.5 = 1.1, which is impossible.' } },
  { id: 'pr-union-2', conceptId: 'union-overlap', prompt: 'P(A) = 0.3, P(B) = 0.45 and P(A ∪ B) = 0.6. What is P(A ∩ B)?', options: [{ id: 'a', text: '0.15' }, { id: 'b', text: '0.75' }, { id: 'c', text: '0.135' }], correct: 'a', feedback: { right: 'Yes: 0.3 + 0.45 − 0.6 = 0.15.', wrong: 'Not quite. Rearrange P(A ∪ B) = P(A) + P(B) − P(A ∩ B): 0.3 + 0.45 − 0.6 = 0.15.' } },
  { id: 'pr-algebra-1', conceptId: 'algebra-closure', prompt: 'F₀ is an algebra and A, B ∈ F₀. Which set must be in F₀?', options: [{ id: 'a', text: 'Only A and B themselves' }, { id: 'b', text: 'A ∪ B, but not necessarily A ∩ B' }, { id: 'c', text: 'A ∩ Bᶜ' }], correct: 'c', feedback: { right: 'Yes. Complements and finite unions/intersections all stay inside.', wrong: 'Not quite. Bᶜ is in F₀ (complements), and A ∩ Bᶜ is a finite intersection, which an algebra also contains.' } },
  { id: 'pr-algebra-2', conceptId: 'algebra-closure', prompt: 'Ω = {1, 2, 3}. Is {∅, Ω, {1}} an algebra?', options: [{ id: 'a', text: 'Yes' }, { id: 'b', text: 'No: the complement {2, 3} is missing' }, { id: 'c', text: 'No: an algebra needs all 8 subsets' }], correct: 'b', feedback: { right: 'Right. Add {2, 3} and it becomes an algebra.', wrong: 'Not quite. Closure under complements needs {1}ᶜ = {2, 3}. All subsets are not required.' } },
  { id: 'pr-sigma-1', conceptId: 'sigma-algebra', prompt: 'F is a σ-algebra and A₁, A₂, … ∈ F. Is ⋂ Aₙ (the intersection of all of them) in F?', options: [{ id: 'a', text: 'Yes: complements plus countable unions give countable intersections' }, { id: 'b', text: 'Only if the Aₙ are disjoint' }, { id: 'c', text: 'No: only unions are guaranteed' }], correct: 'a', feedback: { right: 'Yes, by De Morgan: ⋂ Aₙ is the complement of ⋃ Aₙᶜ.', wrong: 'Not quite. By De Morgan, ⋂ Aₙ is the complement of ⋃ Aₙᶜ, and both steps stay in F.' } },
  { id: 'pr-sigma-2', conceptId: 'sigma-algebra', prompt: 'On [0, 1), take the algebra of finite unions of intervals [a, b). Which set needs the σ-step (countable unions) to become an event?', options: [{ id: 'a', text: '[0.2, 0.5)' }, { id: 'b', text: 'The union of [1/(2n+1), 1/(2n)) over all n = 1, 2, 3, …' }, { id: 'c', text: '[0, 1) \\ [0.2, 0.5)' }], correct: 'b', feedback: { right: 'Yes. It is a union of infinitely many separate intervals.', wrong: 'Not quite. The other two are finite unions of intervals. Only the infinite union needs the σ-step.' } },
  { id: 'pr-disjoint-1', conceptId: 'disjoint-events', prompt: 'A and B are disjoint, P(A) = 0.2 and P(B) = 0.5. Are they independent?', options: [{ id: 'a', text: 'Yes: disjoint events are independent' }, { id: 'b', text: 'No: P(A ∩ B) = 0 but P(A)·P(B) = 0.1' }, { id: 'c', text: 'You can’t tell' }], correct: 'b', feedback: { right: 'Exactly. If one happens, the other cannot, so they strongly depend on each other.', wrong: 'Not quite. Independence needs P(A ∩ B) = P(A)·P(B) = 0.1, but disjoint means P(A ∩ B) = 0.' } },
  { id: 'pr-disjoint-2', conceptId: 'disjoint-events', prompt: 'A, B, C are pairwise disjoint with P(A) = 0.1, P(B) = 0.25 and P(C) = 0.3. What is P(A ∪ B ∪ C)?', options: [{ id: 'a', text: '0.65' }, { id: 'b', text: '0.0075' }, { id: 'c', text: '0.3' }], correct: 'a', feedback: { right: 'Yes: P3 lets you add, 0.1 + 0.25 + 0.3 = 0.65.', wrong: 'Not quite. Pairwise disjoint events simply add (P3): 0.65.' } },
];

// Grounded chat knowledge. Entries from the prototype are marked; answers cite slides.
export const chatKnowledge = [
  { keys: ['single point', 'exactly', 'why 0', 'zero', 'individual', 'one point'], conceptId: 'point-prob', origin: 'prototype', text: 'In [0,1) there are uncountably many points, so every single point must get probability 0. Probability lives on intervals: P([a,b)) = b − a. Zero is not “impossible”.', pages: [4, 5] },
  { keys: ['meeting', '7/16', 'meet', 'arrive'], conceptId: 'geo-prob', origin: 'prototype', text: 'The two arrival times form a point in the unit square. They meet if |x − y| ≤ 1/4. The failure region is two triangles with legs 3/4, so P = 1 − 9/16 = 7/16.', pages: [9, 10] },
  { keys: ['buffon', 'needle', 'pi '], conceptId: 'buffon', origin: 'prototype', text: 'Buffon’s needle: the throw is a random point in [0,π] × [0,a], and the needle crosses a line when x ≤ l·sin φ. Counting m crossings out of n throws gives π ≈ 2ln/(am).', pages: [11, 17] },
  { keys: ['bertrand', 'chord', 'paradox'], conceptId: 'bertrand', origin: 'prototype', text: '“A random chord” is ambiguous. Different ways of choosing it give different probability models and different answers, so the model must be stated first.', pages: [20] },
  { keys: ['borel'], conceptId: 'sigma-algebra', origin: 'prototype', text: 'The Borel σ-algebra on R is the smallest σ-algebra containing all intervals [a,b). Single points are Borel because {a} = ∩ [a, a+1/i).', pages: [37] },
  { keys: ['sigma', 'σ', 'algebra'], conceptId: 'sigma-algebra', origin: 'prototype', text: 'An algebra contains Ω and is closed under complements and finite unions. A σ-algebra is closed under countable unions as well. Its sets are the events.', pages: [27, 34] },
  { keys: ['axiom', 'additiv', 'p3', 'space'], conceptId: 'disjoint-events', origin: 'prototype', text: 'P1: P(A) ≥ 0. P2: P(Ω) = 1. P3: for pairwise disjoint events, P of the union is the sum. A probability space is (Ω, F, P).', pages: [48, 51] },
  { keys: ['complement', 'not a', 'at least one'], conceptId: 'complement-rule', origin: 'prototype', text: 'P(Aᶜ) = 1 − P(A): Ω = A ∪ Aᶜ are disjoint, and P(Ω) = 1.', pages: [53] },
  { keys: ['union', 'inclusion', 'overlap', 'or b'], conceptId: 'union-overlap', origin: 'prototype', text: 'P(A ∪ B) = P(A) + P(B) − P(A ∩ B). Adding both counts the overlap twice, so we subtract it once.', pages: [58] },
  { keys: ['monte carlo', 'bug', 'test'], conceptId: 'rand-testing', origin: 'prototype', text: 'Randomized testing: if one random test finds a bug with probability p, then N independent tests find it with probability 1 − (1 − p)^N. Monte Carlo methods estimate a fixed number by random trials.', pages: [17, 24] },
  { keys: ['disjoint', 'independent', 'mutually exclusive'], conceptId: 'disjoint-events', origin: 'demo', text: 'Disjoint means A ∩ B = ∅ (they can’t happen together), and that is when P3 lets you add. The lecture doesn’t define independence; it means P(A ∩ B) = P(A)·P(B), which is a different idea.', pages: [48], external: 'Independence is not covered in Lecture 2.' },
  { keys: ['empty set', 'impossible', 'p(∅)', 'p(empty'], conceptId: 'complement-rule', origin: 'demo', text: 'P(∅) = 0 follows from the complement rule: ∅ is the complement of Ω, so P(∅) = 1 − P(Ω) = 0. The reverse is not true: an event with probability 0 need not be empty (think of a single point on [0,1)).', pages: [54, 4] },
  { keys: ['geometric', 'area', 'length', 'volume'], conceptId: 'geo-prob', origin: 'demo', text: 'Geometric probability: P(A) = m(A)/m(Ω), where m is length, area or volume. The choice of Ω and the model is crucial.', pages: [6, 25] },
];

export const questionBuilder = {
  pages: [4, 5, 6, 9, 10, 17, 20, 24, 27, 34, 37, 48, 53, 58],
  aspects: ['a term', 'a step', 'why it works', 'how to use it'],
};
