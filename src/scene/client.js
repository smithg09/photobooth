import { connect } from '../lib/offthread.js';
import { play, motor } from '../lib/sound.js';

/** Starts the 3D booth in its own thread, or on the page where a browser can't do that. */
export async function startStage(canvas, samples) {
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL 2 is not available');
  const size = () => ({ w: canvas.clientWidth || innerWidth, h: canvas.clientHeight || innerHeight, dpr: devicePixelRatio || 1 });
  const on = {};
  const hear = ({ ev, data }) => { if (ev === 'sound') play(data); else if (ev === 'motor') motor(data); else if (ev === 'glass') { api.glass = data; on.glass?.(data); } else on[ev]?.(data); };
  const opts = {
    ...size(), samples: samples.map((s) => new URL(s, location.href).href),
    low: matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) < 4,
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
  let call, worker, local;
  const threaded = typeof OffscreenCanvas !== 'undefined' && canvas.transferControlToOffscreen && typeof Worker !== 'undefined' && !/Version\/(1[0-6])\b.*Safari/.test(navigator.userAgent);
  if (threaded) {
    worker = new Worker(new URL('./stage.worker.js', import.meta.url), { type: 'module' });
    call = connect(worker, hear);
    const off = canvas.transferControlToOffscreen();
    await call('init', [off, opts], [off]);
  } else {
    const { createStage } = await import('./stage.js');
    local = await createStage(canvas, { ...opts, emit: (ev, data) => hear({ ev, data }) });
    call = async (fn, args = []) => local[fn](...args);
  }

  const api = { threaded, glass: null, on: (ev, f) => { on[ev] = f; if (ev === 'glass' && f && api.glass) f(api.glass); } };
  for (const fn of ['goTo', 'cut', 'develop', 'deliver', 'clearChute', 'lamps', 'flash', 'coin', 'seat', 'pin', 'finish', 'pick', 'stats']) api[fn] = (...a) => call(fn, a);

  // At most one pointer and one resize message per frame
  let ptr = null, due = 0;
  const flush = () => { due = 0; if (ptr) { call('pointer', ptr); ptr = null; } };
  const onMove = (e) => { if (e.pointerType === 'touch' || opts.calm) return; ptr = [e.clientX, e.clientY]; due ||= requestAnimationFrame(flush); };
  const ro = new ResizeObserver(() => { const s = size(); call('resize', [s.w, s.h, s.dpr]); });
  ro.observe(canvas); addEventListener('pointermove', onMove, { passive: true });
  api.dispose = () => { ro.disconnect(); removeEventListener('pointermove', onMove); cancelAnimationFrame(due); worker ? worker.terminate() : local.dispose(); };
  return api;
}
