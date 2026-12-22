// Saves reports and rules in this browser (IndexedDB). Nothing is uploaded.
const NAME = 'investor-research';
let opening;
function open() {
  opening ??= new Promise((ok, no) => {
    const r = indexedDB.open(NAME, 2);
    // Adds only what is missing, so saved reports survive an update.
    r.onupgradeneeded = () => { for (const s of ['runs', 'rules', 'notes', 'formats']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  return opening;
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
export const all = (s) => tx(s, 'readonly', (o) => o.getAll());
export const put = (s, v) => tx(s, 'readwrite', (o) => o.put(JSON.parse(JSON.stringify(v))));
export const remove = (s, id) => tx(s, 'readwrite', (o) => o.delete(id));

const P = 'investor-research:';
export const setting = {
  get(k, fallback = '') { try { return localStorage.getItem(P + k) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(P + k, v); } catch { /* private mode: lasts for this visit only */ } },
};

// The key is kept for this tab only, unless the investor chooses to remember it.
let memoryKey = '';
export const apiKey = {
  get() { try { return sessionStorage.getItem(P + 'key') || localStorage.getItem(P + 'key') || memoryKey; } catch { return memoryKey; } },
  remembered() { try { return !!localStorage.getItem(P + 'key'); } catch { return false; } },
  set(v, remember) {
    memoryKey = v;
    try {
      sessionStorage.removeItem(P + 'key'); localStorage.removeItem(P + 'key');
      if (v) (remember ? localStorage : sessionStorage).setItem(P + 'key', v);
    } catch { /* kept in memory */ }
  },
};
