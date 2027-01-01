import { connect } from './offthread.js';
import { stickerBitmap } from './stickers.js';

let call;
function start() {
  const canThread = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && (() => { try { return !!new OffscreenCanvas(1, 1).getContext('2d'); } catch { return false; } })();
  if (canThread) return connect(new Worker(new URL('./print.worker.js', import.meta.url), { type: 'module' }));
  const local = import('./strip-renderer.js');
  return async (fn, args) => (await local).printer[fn](...args);
}
const run = (fn, args, transfer) => (call ??= start())(fn, args, transfer);

export const printStrip = (o) => run('strip', [o]);
export const printSamples = (o) => run('samples', [o]);
export const shrink = (file) => run('shrink', [file]);
export const toPng = (blob) => run('png', [blob]);
export async function compose(base, decor) { const bits = await Promise.all(decor.items.map(stickerBitmap)); return run('compose', [base, decor, bits], bits); }

/** One object URL per blob. Strings (old data URLs) pass straight through. */
const urls = new WeakMap();
export function urlOf(src) { if (!src || typeof src === 'string') return src || ''; if (!urls.has(src)) urls.set(src, URL.createObjectURL(src)); return urls.get(src); }

let mocks;
/** Stand-in sitters for the paper samples, until there are real photos. */
export function samplePhotos() {
  if (mocks) return mocks;
  mocks = [0, 1, 2, 3].map((k) => {
    const c = document.createElement('canvas'); c.width = 238; c.height = 180; const x = c.getContext('2d');
    for (let i = 0; i < 238; i++) { const v = 150 + Math.sin(i / 7) * 16 + Math.sin(i / 2.9) * 5; x.fillStyle = `rgb(${v},${v * 0.97},${v * 0.9})`; x.fillRect(i, 0, 1, 180); }
    const sit = (px, py, s, hair, coat, tilt) => {
      x.save(); x.translate(px, py * 0.58); x.scale(s * 0.72, s * 0.72); x.rotate(tilt);
      x.fillStyle = coat; x.beginPath(); x.moveTo(-88, 190); x.bezierCurveTo(-86, 92, -48, 84, -20, 72); x.lineTo(20, 72); x.bezierCurveTo(48, 84, 86, 92, 88, 190); x.fill();
      x.fillStyle = '#c99f80'; x.fillRect(-16, 38, 32, 42);
      x.fillStyle = '#dcb494'; x.beginPath(); x.ellipse(0, 4, 38, 48, 0, 0, 7); x.fill();
      x.fillStyle = hair; x.beginPath(); x.moveTo(-42, 14); x.bezierCurveTo(-52, -62, 52, -64, 43, 14); x.bezierCurveTo(34, -18, 8, -22, -14, -20); x.bezierCurveTo(-32, -16, -38, 0, -42, 14); x.fill();
      x.restore();
    };
    if (k === 0) sit(119, 140, 1, '#3a241a', '#37564c', 0);
    if (k === 1) { sit(78, 150, 0.84, '#6b3b1e', '#8f2a2a', -0.12); sit(166, 138, 0.86, '#1e1815', '#37564c', 0.1); }
    if (k === 2) sit(112, 146, 1.1, '#3a241a', '#37564c', -0.16);
    if (k === 3) { sit(84, 138, 0.92, '#1e1815', '#37564c', 0.2); sit(160, 152, 0.86, '#6b3b1e', '#8f2a2a', -0.18); }
    return c.toDataURL('image/jpeg', 0.92);
  });
  return mocks;
}
