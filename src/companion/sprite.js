// The learning companion: an original pixel-art "debug moth".
// (In 1947 the Harvard Mark II team taped a moth into their logbook: "First actual case of bug
// being found." Our moth finds bugs in understanding.)
// The sprite is drawn from character grids and rendered as crisp SVG: no image files.

import { s, pixelPath } from '../ui/h.js';

// Left half (13 columns); the right half is mirrored. 26 × 19 pixels.
const HALF = [
  '...oo........',
  '...oo........',
  '.....o.......',
  '......o......',
  '..ooo..o.....',
  '.owwwo..o....',
  'owwdwwo..oooo',
  'owdddwwwobbbb',
  'owdddwwobbbbb',
  'owwddwwobbbbb',
  'owwwwwwobbbbb',
  '.owwwwwobbbbb',
  '..oooooobbbbb',
  '.owwwwwoccbbb',
  'owwddwwobbbbb',
  'owdddwwobbbbb',
  '..owwwwooffff',
  '...oooo..oooo',
  '..........o..',
];
const BASE = HALF.map((row) => row + [...row].reverse().join(''));
export const SPRITE_W = 26;
export const SPRITE_H = 19;

export const INK = '#2a2135';
const BODY = '#fbf4e2';
const FLUFF = '#e6d6b3';
const CHEEK = '#efa3a0';

export const PALETTES = {
  paper: { label: 'Paper', wing: '#efe0bd', dark: '#c49a5c' },
  lavender: { label: 'Lavender', wing: '#cdb8e6', dark: '#8564b5' },
  sage: { label: 'Sage', wing: '#c3d6a4', dark: '#6f9450' },
  rose: { label: 'Rose', wing: '#f2c0bd', dark: '#c2646f' },
  luna: { label: 'Luna', wing: '#b9e2c9', dark: '#4f9c79' },
  night: { label: 'Night', wing: '#6a7aa0', dark: '#34405f' },
};

export const WEARABLES = {
  none: { label: 'Nothing' },
  glasses: { label: 'Round glasses' },
  scarf: { label: 'Knitted scarf' },
  beanie: { label: 'Tiny beanie' },
  bow: { label: 'Bow' },
};

export const MOODS = ['idle', 'curious', 'reading', 'thinking', 'investigating', 'explaining', 'waiting', 'celebrating', 'encouraging'];

// ----- layers (coordinates in sprite space) -----
const EYES = {
  open: { [INK]: [[9, 9], [10, 9], [9, 10], [10, 10], [15, 9], [16, 9], [15, 10], [16, 10]], '#ffffff': [] },
  happy: { [INK]: [[9, 10], [10, 9], [11, 10], [14, 10], [15, 9], [16, 10]] },
  closed: { [INK]: [[9, 10], [10, 10], [15, 10], [16, 10]] },
  up: { [INK]: [[9, 8], [10, 8], [9, 9], [10, 9], [15, 8], [16, 8], [15, 9], [16, 9]] },
};
const HIGHLIGHTS = { open: [[10, 9], [16, 9]], up: [[10, 8], [16, 8]] };
const MOUTHS = {
  neutral: { [INK]: [[12, 12], [13, 12]] },
  smile: { [INK]: [[11, 12], [14, 12], [12, 13], [13, 13]] },
  open: { [INK]: [[12, 12], [13, 12]], [CHEEK]: [[12, 13], [13, 13]] },
  small: { [INK]: [[12, 13], [13, 13]] },
};

const WEAR = {
  glasses: { [INK]: [[9, 8], [10, 8], [9, 11], [10, 11], [8, 9], [8, 10], [11, 9], [11, 10], [12, 9], [13, 9], [15, 8], [16, 8], [15, 11], [16, 11], [14, 9], [14, 10], [17, 9], [17, 10]] },
  scarf: {
    '#c8492e': [...range(8, 17).map((x) => [x, 15]), ...range(9, 16).map((x) => [x, 16]), [15, 17], [16, 17], [15, 18]],
    '#f3ead7': [[10, 15], [13, 15], [16, 15], [11, 16], [14, 16]],
  },
  beanie: {
    '#4a6fa5': [...range(11, 14).map((x) => [x, 4]), ...range(10, 15).map((x) => [x, 5]), ...range(9, 16).map((x) => [x, 6])],
    '#2f4a73': range(8, 17).map((x) => [x, 7]),
    '#f3ead7': [[12, 3], [13, 3], [12, 2], [13, 2]],
  },
  bow: {
    '#e0708a': [[6, 5], [7, 5], [9, 5], [10, 5], [6, 6], [7, 6], [9, 6], [10, 6], [6, 7], [7, 7], [9, 7], [10, 7]],
    '#b04a66': [[8, 6]],
  },
};

// Props live in canvas space (sprite offset is +4, +6), so they may sit outside the moth.
const GOLD = '#e2a93b';
const PROPS = {
  question: { [INK]: [[29, 0], [30, 0], [31, 0], [31, 1], [30, 2], [31, 2], [30, 4]] },
  dots: { [INK]: [[27, 3], [29, 3], [31, 3]] },
  thought: { '#8d7f9c': [[25, 6], [27, 4], [28, 4], [27, 3], [28, 3], [29, 0], [30, 0], [31, 0], [29, 1], [30, 1], [31, 1], [29, 2], [30, 2], [31, 2]] },
  sparkles: { [GOLD]: [...plus(2, 3), ...plus(31, 9), ...plus(30, 1), [6, 0]] },
  heart: { '#e0708a': [[28, 1], [30, 1], [27, 2], [28, 2], [29, 2], [30, 2], [31, 2], [27, 3], [28, 3], [29, 3], [30, 3], [31, 3], [28, 4], [29, 4], [30, 4], [29, 5]] },
  magnifier: {
    [INK]: [[29, 12], [30, 12], [31, 12], [28, 13], [32, 13], [28, 14], [32, 14], [28, 15], [32, 15], [29, 16], [30, 16], [31, 16]],
    '#bfe1ef': [[29, 13], [30, 13], [31, 13], [29, 14], [30, 14], [31, 14], [29, 15], [30, 15], [31, 15]],
    '#8a5a2b': [[27, 17], [26, 18], [25, 19]],
    '#ffffff': [[29, 13]],
  },
  book: {
    '#c8492e': [...range(11, 22).map((x) => [x, 20]), ...range(11, 22).map((x) => [x, 23]), [11, 21], [11, 22], [22, 21], [22, 22], [16, 21], [17, 21], [16, 22], [17, 22]],
    '#fbf6ea': [[12, 21], [13, 21], [14, 21], [15, 21], [18, 21], [19, 21], [20, 21], [21, 21]],
    '#b9ad97': [[12, 22], [13, 22], [14, 22], [15, 22], [18, 22], [19, 22], [20, 22], [21, 22]],
  },
  pointer: { '#8a5a2b': [[27, 12], [28, 11], [29, 10], [30, 9]], [GOLD]: [[31, 8]] },
};

const MOOD_PARTS = {
  idle: { eyes: 'open', mouth: 'neutral', props: [] },
  curious: { eyes: 'open', mouth: 'small', props: ['question'] },
  reading: { eyes: 'closed', mouth: 'neutral', props: ['book'] },
  thinking: { eyes: 'up', mouth: 'small', props: ['thought'] },
  investigating: { eyes: 'open', mouth: 'neutral', props: ['magnifier'] },
  explaining: { eyes: 'open', mouth: 'open', props: ['pointer'] },
  waiting: { eyes: 'open', mouth: 'neutral', props: ['dots'] },
  celebrating: { eyes: 'happy', mouth: 'smile', props: ['sparkles'] },
  encouraging: { eyes: 'happy', mouth: 'smile', props: ['heart'] },
};

function range(a, b) { const out = []; for (let i = a; i <= b; i++) out.push(i); return out; }
function plus(x, y) { return [[x, y - 1], [x - 1, y], [x, y], [x + 1, y], [x, y + 1]]; }

function addLayer(acc, layer, dx = 0, dy = 0) {
  for (const [color, pts] of Object.entries(layer)) {
    if (!acc.has(color)) acc.set(color, []);
    for (const [x, y] of pts) acc.get(color).push([x + dx, y + dy]);
  }
}

/** Builds { color: pixels[] } maps for the base body, the open eyes, and the blink frame. */
function compose({ palette = 'paper', wearable = 'none', mood = 'idle', withProps = true }) {
  const pal = PALETTES[palette] || PALETTES.paper;
  const colors = { o: INK, w: pal.wing, d: pal.dark, b: BODY, f: FLUFF, c: CHEEK };
  const base = new Map();
  BASE.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = colors[ch];
    if (!c) return;
    if (!base.has(c)) base.set(c, []);
    base.get(c).push([x, y]);
  }));
  const parts = MOOD_PARTS[mood] || MOOD_PARTS.idle;
  const face = new Map();
  addLayer(face, EYES[parts.eyes]);
  if (HIGHLIGHTS[parts.eyes]) addLayer(face, { '#ffffff': HIGHLIGHTS[parts.eyes] });
  addLayer(face, MOUTHS[parts.mouth]);
  const wear = new Map();
  if (WEAR[wearable]) addLayer(wear, WEAR[wearable]);
  const props = new Map();
  if (withProps) for (const p of parts.props) addLayer(props, PROPS[p], -4, -6);
  // blink frame: cover eyes with body colour and draw closed lids
  const blink = new Map();
  if (parts.eyes === 'open' || parts.eyes === 'up') {
    addLayer(blink, { [BODY]: [...EYES[parts.eyes][INK]] });
    addLayer(blink, EYES.closed);
  }
  return { base, face, wear, props, blink };
}

function group(map, cls) {
  return s('g', { class: cls }, [...map].map(([color, pts]) => s('path', { d: pixelPath(pts), fill: color })));
}

/**
 * The companion as an inline SVG.
 * @param {{palette?: string, wearable?: string, mood?: string, size?: number, title?: string, withProps?: boolean}} o
 */
export function companionSvg({ palette, wearable, mood = 'idle', size = 4, title = null, withProps = true } = {}) {
  const { base, face, wear, props, blink } = compose({ palette, wearable, mood, withProps });
  // canvas: 34 × 26 (sprite at +4,+6) so props can stick out
  const W = 34; const H = 26;
  const svg = s('svg', {
    viewBox: `0 0 ${W} ${H}`, width: W * size, height: H * size, class: `companion mood-${mood}`,
    'shape-rendering': 'crispEdges', role: title ? 'img' : null, 'aria-hidden': title ? null : 'true', focusable: 'false',
  },
  title ? s('title', null, title) : null,
  s('g', { class: 'companion-body', transform: 'translate(4 6)' },
    group(base, 'c-base'), group(face, 'c-face'), group(wear, 'c-wear'), blink.size ? group(blink, 'c-blink') : null),
  s('g', { class: 'companion-props', transform: 'translate(4 6)' }, group(props, 'c-props')),
  );
  return svg;
}

/** Sprite-only group for embedding inside another SVG (the study corner). */
export function companionGroup({ palette, wearable, mood = 'idle', x = 0, y = 0 }) {
  const { base, face, wear, blink } = compose({ palette, wearable, mood, withProps: false });
  return s('g', { class: `companion mood-${mood}`, transform: `translate(${x} ${y})` },
    s('g', { class: 'companion-body' }, group(base, 'c-base'), group(face, 'c-face'), group(wear, 'c-wear'), blink.size ? group(blink, 'c-blink') : null));
}
