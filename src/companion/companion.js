// Companion preferences (stored locally) and the short lines it says in each situation.
// The companion never comments on research answers and never praises confirmations or ratings.

const KEY = 'companion';

export const DECOR = {
  plant: { label: 'Plant', options: { fern: 'Fern', cactus: 'Cactus', none: 'No plant' } },
  wallItem: { label: 'On the wall', options: { omega: 'Ω poster', stars: 'Star chart', none: 'Nothing' } },
  lamp: { label: 'Desk lamp', options: { brass: 'Brass', green: 'Banker’s green', rose: 'Rose' } },
  rug: { label: 'Rug', options: { plum: 'Plum', moss: 'Moss', none: 'Bare floor' } },
};

export const DEFAULT_COMPANION = {
  name: 'Lumi',
  palette: 'paper',
  wearable: 'none',
  decor: { plant: 'fern', wallItem: 'omega', lamp: 'brass', rug: 'plum' },
  quiet: false, // hide speech bubbles
};

export function loadCompanion(storage) {
  const saved = storage.get(KEY) || {};
  return { ...DEFAULT_COMPANION, ...saved, decor: { ...DEFAULT_COMPANION.decor, ...(saved.decor || {}) } };
}

export function saveCompanion(storage, prefs) {
  const name = String(prefs.name || '').trim().slice(0, 20) || DEFAULT_COMPANION.name;
  storage.set(KEY, { ...prefs, name });
}

// {name} is replaced by the companion's name.
const LINES = {
  welcome: ['Hi! I’m {name}. I find bugs, the kind that hide in understanding.'],
  workspaceIdle: ['Ready when you are. Small steps count.', 'Pick up where you left off, or start something new.'],
  workspaceGaps: ['We have a few open cases. No rush: one at a time.'],
  workspaceClear: ['Nothing open right now. A good moment to explore a new topic.'],
  diagnosticIntro: ['No grades here. Wrong answers are clues: they show us where to look.'],
  diagnostic: ['Take your time. “I don’t know” is a useful answer too.', 'Answer the way you’d actually think about it.'],
  followUp: ['Your last answer could mean a few things. This one helps me tell them apart.'],
  analyzing: ['Looking at the clues…'],
  findings: ['Here’s what I think is going on. You know your own head best: tell me if I’m wrong.'],
  noGaps: ['I didn’t find anything to investigate this time. That’s a fine result.'],
  rejected: ['Got it. I’ve dropped that hypothesis.'],
  explaining: ['Let’s look at this from the angle that fits what we found.'],
  unclear: ['Fair enough. Let’s try a different angle, not just different words.'],
  practice: ['Practice only. It helps you check yourself and isn’t graded.'],
  practiceWrong: ['That’s useful evidence. The case stays open, and that’s fine.'],
  formalIntro: ['This check was written by the course team, not by an AI.'],
  formalFailed: ['Not closed yet. That tells us where to look next. Want another angle?'],
  celebrate: ['Verified. That bug is fixed.'],
  chat: ['Ask me anything about your slides. If they don’t cover it, I’ll tell you.'],
  error: ['Something went wrong on my side. Your progress is saved.'],
};

export function line(key, name = DEFAULT_COMPANION.name, seed = 0) {
  const list = LINES[key] || LINES.workspaceIdle;
  return list[Math.abs(seed) % list.length].replace(/\{name\}/g, name);
}
