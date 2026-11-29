// The study corner: a small pixel room where the companion works.
// Two things in it mirror real product state (never rewards):
//   • the corkboard shows open cases (yellow notes) and closed ones (green notes);
//   • the stack of folders on the desk shows completed topics.
// Everything else is cosmetic and available from the start.

import { s } from '../ui/h.js';
import { companionGroup } from './sprite.js';

const LAMP = { brass: ['#c89b3c', '#8f6a22'], green: ['#3f7a52', '#2a5538'], rose: ['#d07a8a', '#9c4f5e'] };
const RUG = { plum: ['#6b4a8a', '#8a68a8'], moss: ['#5d7f3d', '#7d9c58'] };

// Theme-dependent colours are CSS variables, applied through the style property (CSP-safe).
function r(x, y, w, h, fill, extra = {}) {
  const paint = fill.startsWith('var(') ? { style: { fill } } : { fill };
  return s('rect', { x, y, width: w, height: h, ...paint, ...extra });
}

function timeOfDay(date) {
  const hr = date.getHours();
  if (hr >= 7 && hr < 17) return 'day';
  if (hr >= 17 && hr < 20) return 'dusk';
  return 'night';
}

/**
 * @param {object} o
 * @param {object} o.companion   preferences (palette, wearable, decor)
 * @param {string} o.mood
 * @param {number} o.openCases
 * @param {number} o.closedCases
 * @param {number} o.topicsDone
 * @param {string} o.label       accessible description
 */
export function studyCorner({ companion, mood = 'idle', openCases = 0, closedCases = 0, topicsDone = 0, label, now = new Date() }) {
  const tod = timeOfDay(now);
  const sky = { day: '#a8d4ea', dusk: '#f1b48a', night: '#29325a' }[tod];
  const decor = companion.decor;
  const els = [];

  // wall & wallpaper
  els.push(r(0, 0, 160, 80, 'var(--scene-wall)'));
  for (let x = 4; x < 160; x += 10) els.push(r(x, 0, 1, 80, 'var(--scene-wall-line)'));
  els.push(r(0, 74, 160, 3, 'var(--scene-trim)'));
  // floor
  els.push(r(0, 77, 160, 23, 'var(--scene-floor)'));
  for (let y = 82; y < 100; y += 6) els.push(r(0, y, 160, 1, 'var(--scene-floor-line)'));
  for (let i = 0; i < 6; i++) els.push(r(13 + i * 27 + (i % 2) * 8, 77 + (i % 3) * 6, 1, 6, 'var(--scene-floor-line)'));

  // window
  els.push(r(8, 10, 34, 30, '#5a3d2a'));
  els.push(r(10, 12, 30, 26, sky));
  if (tod === 'night') {
    [[14, 16], [22, 14], [33, 18], [28, 24], [16, 30], [36, 31]].forEach(([x, y]) => els.push(r(x, y, 1, 1, '#f3ead7')));
    // crescent moon
    [[33, 14, 2, 1], [32, 15, 2, 1], [31, 16, 2, 2], [32, 18, 2, 1], [33, 19, 2, 1]].forEach(([x, y, w, hh]) => els.push(r(x, y, w, hh, '#f6e7b8')));
  } else if (tod === 'day') {
    els.push(r(14, 18, 8, 2, '#ffffff'), r(16, 16, 5, 2, '#ffffff'), r(29, 27, 7, 2, '#ffffff'));
  } else {
    els.push(r(26, 30, 8, 8, '#f6d27a'), r(10, 34, 30, 4, '#d98b6a'));
  }
  els.push(r(24, 12, 2, 26, '#5a3d2a'), r(10, 24, 30, 2, '#5a3d2a'));
  els.push(r(6, 40, 38, 3, '#6d4a33'));

  // wall item
  if (decor.wallItem === 'omega') {
    els.push(r(100, 12, 13, 17, '#2a2135'), r(101, 13, 11, 15, '#e8d3a8'));
    // Ω in pixels
    [[104, 16], [105, 15], [106, 15], [107, 15], [108, 16], [103, 17], [109, 17], [103, 18], [109, 18], [104, 19], [108, 19], [104, 20], [108, 20], [103, 21], [104, 21], [108, 21], [109, 21]]
      .forEach(([x, y]) => els.push(r(x, y, 1, 1, '#6b4a8a')));
    els.push(r(103, 24, 7, 1, '#b9ad97'), r(103, 26, 5, 1, '#b9ad97'));
  } else if (decor.wallItem === 'stars') {
    els.push(r(100, 12, 13, 17, '#2a2135'), r(101, 13, 11, 15, '#232a4d'));
    [[103, 15], [106, 17], [109, 15], [104, 21], [108, 23], [106, 25], [110, 20]].forEach(([x, y]) => els.push(r(x, y, 1, 1, '#f3ead7')));
    els.push(r(103, 15, 1, 0.5, '#f3ead7'));
  }

  // corkboard with case notes (real state)
  els.push(r(52, 8, 44, 30, '#6d4a33'), r(54, 10, 40, 26, '#c99a63'));
  for (let i = 0; i < 9; i++) els.push(r(56 + ((i * 13) % 36), 12 + ((i * 7) % 22), 1, 1, '#b07f4c'));
  const notes = [];
  for (let i = 0; i < Math.min(openCases, 8); i++) notes.push('open');
  for (let i = 0; i < Math.min(closedCases, 8 - notes.length); i++) notes.push('closed');
  notes.forEach((kind, i) => {
    const x = 57 + (i % 4) * 9; const y = 13 + Math.floor(i / 4) * 11;
    const fill = kind === 'open' ? '#f2d478' : '#a9cf8a';
    els.push(r(x, y, 7, 8, fill), r(x + 1, y + 3, 5, 1, 'rgba(42,33,53,.35)'), r(x + 1, y + 5, 4, 1, 'rgba(42,33,53,.35)'));
    els.push(r(x + 3, y - 1, 1, 2, kind === 'open' ? '#c8492e' : '#3f6528'));
  });

  // bookshelf
  els.push(r(118, 10, 34, 64, '#6d4a33'), r(120, 12, 30, 60, '#4d3423'));
  const spines = ['#c8492e', '#4a6fa5', '#e2a93b', '#5d7f3d', '#6b4a8a', '#d07a8a', '#3f7a52', '#b9ad97'];
  [12, 31, 50].forEach((sy, row) => {
    let x = 121;
    for (let i = 0; i < 8 && x < 147; i++) {
      const w = 2 + ((i + row) % 3); const hgt = 14 - ((i * 3 + row) % 5);
      els.push(r(x, sy + 18 - hgt, w, hgt, spines[(i + row * 3) % spines.length]));
      x += w + 1;
    }
    els.push(r(120, sy + 18, 30, 1, '#6d4a33'));
  });

  // rug
  if (RUG[decor.rug]) {
    const [a, b] = RUG[decor.rug];
    els.push(r(48, 88, 64, 8, a), r(50, 90, 60, 4, b), r(52, 91, 56, 2, a));
  }

  // desk
  els.push(r(40, 62, 74, 4, '#7a5236'), r(40, 66, 74, 2, '#5a3d2a'), r(43, 68, 3, 20, '#5a3d2a'), r(108, 68, 3, 20, '#5a3d2a'));
  // lamp + glow
  const [lampA, lampB] = LAMP[decor.lamp] || LAMP.brass;
  els.push(s('polygon', { points: '50,48 40,62 66,62 58,48', fill: 'rgba(255,220,140,.28)', class: 'lamp-glow' }));
  els.push(r(46, 60, 8, 2, lampB), r(49, 50, 2, 10, lampB), r(47, 44, 12, 5, lampA), r(48, 49, 10, 1, lampB));
  // folders = completed topics (real state)
  for (let i = 0; i < Math.min(topicsDone, 5); i++) els.push(r(92, 59 - i * 2, 14, 2, i % 2 ? '#d9b36c' : '#c89b3c'), r(92, 59 - i * 2, 4, 1, '#8f6a22'));
  // mug
  els.push(r(84, 56, 5, 6, '#f3ead7'), r(89, 57, 2, 3, '#f3ead7'), r(85, 57, 3, 1, '#7a5236'));

  // plant
  if (decor.plant === 'fern') {
    els.push(r(16, 82, 12, 9, '#b05a3c'), r(15, 81, 14, 2, '#8a4430'));
    [[21, 66, 2, 15], [16, 70, 6, 2], [14, 68, 3, 2], [23, 70, 6, 2], [28, 68, 3, 2], [18, 74, 4, 2], [23, 74, 5, 2], [19, 64, 2, 3], [24, 66, 2, 3]].forEach(([x, y, w, hh]) => els.push(r(x, y, w, hh, '#4f7a34')));
    els.push(r(15, 72, 2, 2, '#6f9a4c'), r(27, 72, 2, 2, '#6f9a4c'));
  } else if (decor.plant === 'cactus') {
    els.push(r(17, 84, 10, 7, '#b05a3c'), r(16, 83, 12, 2, '#8a4430'));
    els.push(r(20, 70, 4, 13, '#5d7f3d'), r(17, 74, 3, 2, '#5d7f3d'), r(17, 72, 2, 3, '#5d7f3d'), r(24, 76, 3, 2, '#5d7f3d'), r(25, 74, 2, 3, '#5d7f3d'));
    els.push(r(21, 69, 2, 1, '#e0708a'));
  }

  // companion at the desk
  els.push(companionGroup({ palette: companion.palette, wearable: companion.wearable, mood, x: 62, y: 43 }));

  return s('svg', { viewBox: '0 0 160 100', class: 'scene', role: 'img', 'aria-label': label, 'shape-rendering': 'crispEdges', preserveAspectRatio: 'xMidYMid meet' }, els);
}
