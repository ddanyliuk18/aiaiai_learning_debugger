// Stable, collision-resistant identifiers.

export function uid(prefix = 'id') {
  let core;
  if (globalThis.crypto?.randomUUID) core = globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  else core = (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(0, 16);
  return `${prefix}-${core}`;
}
