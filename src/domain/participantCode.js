// Participant codes are typed or pasted by people: from chat apps (en dashes, non-breaking spaces,
// quotes), on phones (lowercase, autocorrect) and often with a Cyrillic keyboard layout, where
// Т, Е, А, М… look exactly like their Latin twins. Both the browser and the server normalize codes
// with this function, so the same human-readable code always means the same participant.

const CYRILLIC_TO_LATIN = {
  'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P',
  'С': 'C', 'Т': 'T', 'Х': 'X', 'І': 'I', 'Ј': 'J', 'Ѕ': 'S', 'У': 'Y',
};
const DASHES = /[‐-―−﹘﹣－]/g;
const INVISIBLE = /[\s ​-‍⁠﻿]/g;

/** 3–40 characters: Latin letters, digits, dashes, underscores; starts and ends with a letter or digit. */
export const PARTICIPANT_CODE_PATTERN = '^[A-Z0-9][A-Z0-9_-]{1,38}[A-Z0-9]$';
const PATTERN = new RegExp(PARTICIPANT_CODE_PATTERN);

export function normalizeParticipantCode(raw) {
  return String(raw ?? '')
    .normalize('NFKC')
    .replace(INVISIBLE, '')
    .replace(DASHES, '-')
    .toUpperCase()
    .replace(/[Ѐ-ӿ]/g, (c) => CYRILLIC_TO_LATIN[c] || c)
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''); // quotes, brackets, trailing full stops
}

/**
 * @returns {{ code: string, ok: boolean, reason: null|'empty'|'non_latin'|'format' }}
 */
export function checkParticipantCode(raw) {
  const code = normalizeParticipantCode(raw);
  if (!code) return { code, ok: false, reason: 'empty' };
  if (/[^\x20-\x7E]/.test(code)) return { code, ok: false, reason: 'non_latin' };
  if (!PATTERN.test(code)) return { code, ok: false, reason: 'format' };
  return { code, ok: true, reason: null };
}
