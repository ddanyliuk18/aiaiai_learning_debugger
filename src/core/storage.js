// Namespaced JSON storage on top of localStorage, with an in-memory fallback
// (private browsing, blocked storage, tests). Never throws to callers.

const NS = 'ald:v1:';

export function createStorage(backend = safeLocalStorage()) {
  const memory = new Map();
  let usingMemory = !backend;

  function rawGet(key) {
    if (usingMemory) return memory.has(key) ? memory.get(key) : null;
    try { return backend.getItem(NS + key); } catch { usingMemory = true; return memory.get(key) ?? null; }
  }
  function rawSet(key, value) {
    if (usingMemory) { memory.set(key, value); return true; }
    try { backend.setItem(NS + key, value); return true; } catch (err) {
      // Quota exceeded or blocked: keep working in memory for this session.
      console.warn('[storage] falling back to memory:', err?.name || err);
      usingMemory = true; memory.set(key, value); return false;
    }
  }

  return {
    get(key) {
      const raw = rawGet(key);
      if (raw == null) return null;
      try { return JSON.parse(raw); } catch { return null; }
    },
    set(key, value) { return rawSet(key, JSON.stringify(value)); },
    remove(key) {
      memory.delete(key);
      if (!usingMemory) { try { backend.removeItem(NS + key); } catch { /* ignore */ } }
    },
    clearAll() {
      memory.clear();
      if (usingMemory || !backend) return;
      try {
        const keys = [];
        for (let i = 0; i < backend.length; i++) { const k = backend.key(i); if (k && k.startsWith(NS)) keys.push(k); }
        keys.forEach((k) => backend.removeItem(k));
      } catch { /* ignore */ }
    },
    get isPersistent() { return !usingMemory; },
  };
}

function safeLocalStorage() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const probe = NS + '__probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch { return null; }
}

/** Plain in-memory backend with the localStorage interface (used by tests). */
export function memoryBackend() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
  };
}
