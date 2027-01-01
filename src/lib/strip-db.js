const DB_NAME = 'flashback-booth-db';
const DB_VERSION = 1;
const STORE_NAME = 'strips';

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        store.createIndex('createdAt', 'createdAt');
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/* A record is { id, createdAt, image, base, thumb, decor }: the finished picture, the bare print,
   a small copy for lists, and what was stuck on. Pictures are Blobs. Strips saved by older
   versions hold data URLs instead, so every read goes through tidy(). */
const tidy = (r) => r && { id: r.id, createdAt: r.createdAt, image: r.image ?? r.dataUrl, base: r.base ?? r.baseUrl ?? r.image ?? r.dataUrl, thumb: r.thumb ?? r.image ?? r.dataUrl, decor: r.decor ?? { items: [], strokes: [] } };

export async function saveStrip(strip) {
  if (!strip?.image) return;

  const db = await openDb();

  const id = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.add({ ...strip, createdAt: Date.now() });

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);

    tx.onerror = () => reject(tx.error);
  });

  db.close();
  return id;
}

export async function getRecentStrips(limit = 12) {
  const db = await openDb();

  const rows = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });

  db.close();

  return rows
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit)
    .map(tidy);
}

export async function clearAllStrips() {
  const db = await openDb();

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  db.close();
}

export async function getStripById(id) {
  const db = await openDb();

  const row = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(id);

    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });

  db.close();
  return tidy(row);
}

async function write(fn) {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      fn(tx.objectStore(STORE_NAME));
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

/** Change a saved strip in place. Does nothing if it has since been deleted. */
export const updateStrip = (id, patch) => write((store) => {
  const r = store.get(id);
  r.onsuccess = () => { if (r.result) store.put({ ...r.result, ...patch }); };
});

export const deleteStrip = (id) => write((store) => { store.delete(id); });
