/* Helpers that behave the same in a worker and on the page. */
import yellow from '@fontsource/yellowtail/files/yellowtail-latin-400-normal.woff2?url';
import league from '@fontsource/league-gothic/files/league-gothic-latin-400-normal.woff2?url';
import barlow from '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2?url';

export const inWorker = typeof document === 'undefined';

export function makeCanvas(w, h) {
  if (inWorker) return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
export const toBlob = (c, type = 'image/jpeg', quality = 0.95) => (c.convertToBlob ? c.convertToBlob({ type, quality }) : new Promise((r) => c.toBlob(r, type, quality)));
/** Decode a Blob or any URL (http, blob, data) without touching the page. */
export const bitmap = async (src, opts) => createImageBitmap(src instanceof Blob ? src : await (await fetch(src)).blob(), opts);

let fonts;
/** The page gets its fonts from CSS; a worker has to load its own. */
export function loadFonts() {
  return (fonts ??= (async () => {
    const list = [['Yellowtail', yellow, '400'], ['League Gothic', league, '400'], ['Barlow Condensed', barlow, '600']];
    if (!inWorker) return Promise.all(list.map(([f, , w]) => document.fonts.load(`${w} 40px "${f}"`).catch(() => null)));
    return Promise.all(list.map(async ([f, url, weight]) => { try { const face = new FontFace(f, `url(${new URL(url, self.location.href).href})`, { weight }); self.fonts.add(await face.load()); } catch { /* falls back to the system face */ } }));
  })());
}

/** Answer { id, fn, args } messages with the functions in `api`. */
export function serve(api) {
  self.onmessage = async ({ data: { id, fn, args } }) => {
    try { const value = await api[fn](...args); self.postMessage({ id, value }); } catch (e) { self.postMessage({ id, error: e?.message || String(e) }); }
  };
}
/** Call those functions from the page. Anything without an id is an event. */
export function connect(worker, onEvent) {
  const waiting = new Map(); let n = 0;
  worker.onmessage = ({ data }) => { if (data.id === undefined) return onEvent?.(data); const w = waiting.get(data.id); waiting.delete(data.id); data.error ? w?.rej(new Error(data.error)) : w?.res(data.value); };
  worker.onerror = (e) => { for (const w of waiting.values()) w.rej(new Error(e.message || 'worker failed')); waiting.clear(); };
  return (fn, args = [], transfer = []) => new Promise((res, rej) => { const id = ++n; waiting.set(id, { res, rej }); worker.postMessage({ id, fn, args }, transfer); });
}
