// Minimal, safe DOM builder. Strings always become text nodes: user input and AI output are
// never parsed as HTML. There is deliberately no innerHTML anywhere in the UI.

const SVG_NS = 'http://www.w3.org/2000/svg';

function applyProps(el, props, isSvg) {
  if (!props) return;
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.setAttribute('class', Array.isArray(v) ? v.filter(Boolean).join(' ') : v);
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'style') for (const [sk, sv] of Object.entries(v)) el.style.setProperty(sk, sv);
    else if (k === 'dataset') for (const [dk, dv] of Object.entries(v)) el.dataset[dk] = dv;
    else if (k === 'ref') v(el);
    else if (!isSvg && (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected')) el[k] = v;
    // camelCase (ariaLabel) → aria-label. Hyphenated keys ('aria-label') fall through unchanged:
    // '-' equals its own upper case, so a plain k[4] case test turned them into "aria--label".
    else if (/^aria[A-Z]/.test(k)) el.setAttribute('aria-' + k.slice(4).toLowerCase(), v === true ? 'true' : String(v));
    else el.setAttribute(k, v === true ? '' : String(v));
  }
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false || c === true) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function h(tag, props, ...children) {
  if (props instanceof Node || typeof props === 'string' || Array.isArray(props)) { children.unshift(props); props = null; }
  const el = document.createElement(tag);
  applyProps(el, props, false);
  append(el, children);
  return el;
}

export function s(tag, props, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  applyProps(el, props, true);
  append(el, children);
  return el;
}

export function frag(...children) {
  const f = document.createDocumentFragment();
  append(f, children);
  return f;
}

/** Path string for a set of 1×1 pixels: "M x y h1 v1 h-1 z" per pixel (merged per row run). */
export function pixelPath(pixels) {
  // pixels: array of [x, y]; merge horizontal runs for smaller output
  const rows = new Map();
  for (const [x, y] of pixels) { if (!rows.has(y)) rows.set(y, []); rows.get(y).push(x); }
  let d = '';
  for (const [y, xs] of rows) {
    xs.sort((a, b) => a - b);
    let start = xs[0]; let prev = xs[0];
    for (let i = 1; i <= xs.length; i++) {
      if (i < xs.length && xs[i] === prev + 1) { prev = xs[i]; continue; }
      d += `M${start} ${y}h${prev - start + 1}v1h-${prev - start + 1}z`;
      start = xs[i]; prev = xs[i];
    }
  }
  return d;
}
