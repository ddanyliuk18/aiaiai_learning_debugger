// Source Validator: every reference a model makes is checked against the passages that were
// actually supplied with the request. Unknown references, and quotations that don't appear in
// the cited passage, never reach the student as "from your material": they are relabelled as
// outside knowledge instead.

export const SOURCE_VALIDATOR_VERSION = 'source-validator-1';

export const EXTERNAL_LABEL = 'Not from your material';

const norm = (s) => String(s || '')
  .normalize('NFKC')
  .toLowerCase()
  .replace(/[‘’“”«»"'`]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

/**
 * True if `quote` is supported by `passageText`: an exact match after normalization, or (to
 * tolerate PDF extraction artefacts in formulas) at least 80% of its words in order-insensitive
 * overlap, with a minimum of 3 words.
 */
export function quoteSupported(quote, passageText) {
  const q = norm(quote);
  const p = norm(passageText);
  if (!q || !p) return false;
  if (p.includes(q)) return true;
  const words = q.split(' ').filter((w) => w.length > 1);
  if (words.length < 3) return false;
  const have = new Set(p.split(' '));
  const hit = words.filter((w) => have.has(w)).length;
  return hit / words.length >= 0.8;
}

export function externalRef(label = EXTERNAL_LABEL) {
  return { kind: 'external', materialId: null, page: null, label };
}

export function refFromPassage(p) {
  return { kind: 'material', materialId: p.materialId, page: p.page, label: p.label };
}

/**
 * Resolves a model citation ({ ref, quote }) to a SourceRef.
 * @returns {{ source: object, verified: boolean, reason: string|null }}
 */
export function resolveCitation(knowledge, ref, quote, { requireQuote = true } = {}) {
  if (!ref) return { source: externalRef(), verified: false, reason: 'no_ref' };
  const p = (knowledge.passages || []).find((x) => x.ref === ref);
  if (!p) return { source: externalRef(), verified: false, reason: 'unknown_ref' };
  if (requireQuote && !quote) return { source: externalRef('Not verified in your material'), verified: false, reason: 'no_quote' };
  if (quote && !quoteSupported(quote, p.text)) return { source: externalRef('Not verified in your material'), verified: false, reason: 'quote_not_found' };
  return { source: refFromPassage(p), verified: true, reason: null };
}

/** Label for a page reference built from trusted knowledge (not from model text). */
export function labelFor(knowledge, materialId, page) {
  const mats = knowledge.materials || [];
  const m = mats.find((x) => x.id === materialId);
  const unit = m?.unitLabel || 'Page';
  return mats.length > 1 && m ? `${m.title.slice(0, 40)} · ${unit} ${page}` : `${unit} ${page}`;
}

/** Sources for a concept, from the concept's own (analysis- or team-provided) pages. */
export function conceptSources(knowledge, conceptId, max = 3) {
  const c = (knowledge.concepts || []).find((x) => x.id === conceptId);
  if (!c || !c.materialId) return [];
  return c.pages.slice(0, max).map((page) => ({ kind: 'material', materialId: c.materialId, page, label: labelFor(knowledge, c.materialId, page) }));
}
