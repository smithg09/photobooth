import { writable, get } from 'svelte/store';

/** Every noise the booth makes is synthesised here, so there are no audio files. */
export const muted = writable(localStorage.getItem('booth-muted') === '1');
muted.subscribe((v) => localStorage.setItem('booth-muted', v ? '1' : '0'));

let ac, out, noiseBuf, hum;
function ctx() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    out = ac.createGain(); out.gain.value = 0.55; out.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
muted.subscribe((v) => { if (v) stopHum(); });
const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };

function noise({ at = 0, a = 0.005, d = 0.2, peak = 0.3, f = 1000, f2, q = 0.8, type = 'bandpass' }) {
  const c = ctx(), t = c.currentTime + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  env(g, t, a, peak, d); s.connect(fl).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
}
function tone({ at = 0, a = 0.003, d = 0.2, peak = 0.2, f = 440, f2, type = 'sine' }) {
  const c = ctx(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  env(g, t, a, peak, d); o.connect(g).connect(out); o.start(t); o.stop(t + a + d + 0.05);
}
function stopHum() { if (!hum) return; const { o, g } = hum; hum = null; g.gain.setTargetAtTime(0, ac.currentTime, 0.12); o.forEach((x) => x.stop(ac.currentTime + 0.8)); }

const bank = {
  click: () => { noise({ d: 0.03, peak: 0.25, f: 2600 }); tone({ d: 0.04, peak: 0.12, f: 240, f2: 120, type: 'triangle' }); },
  curtain: () => { noise({ a: 0.25, d: 0.7, peak: 0.16, f: 1500, f2: 4200, q: 0.5 }); for (let i = 0; i < 9; i++) tone({ at: 0.06 + i * 0.075, d: 0.05, peak: 0.025, f: 2900 + Math.random() * 1500, type: 'triangle' }); },
  coin: () => { for (const [at, f, p] of [[0, 3150, 0.14], [0.09, 2700, 0.1], [0.2, 3500, 0.07], [0.3, 2400, 0.05]]) { tone({ at, d: 0.28, peak: p, f }); tone({ at, d: 0.18, peak: p * 0.6, f: f * 1.51 }); } noise({ at: 0.42, d: 0.07, peak: 0.35, f: 420 }); tone({ at: 0.42, d: 0.1, peak: 0.3, f: 130, f2: 70 }); },
  tick: () => { noise({ d: 0.025, peak: 0.4, f: 1800, q: 2 }); tone({ d: 0.07, peak: 0.12, f: 880, type: 'square' }); },
  flash: () => { noise({ a: 0.001, d: 0.06, peak: 0.9, f: 3000, q: 0.3 }); noise({ d: 0.35, peak: 0.25, f: 600, f2: 180 }); tone({ at: 0.05, a: 0.1, d: 1.1, peak: 0.03, f: 2200, f2: 7200 }); noise({ at: 0.16, d: 0.05, peak: 0.35, f: 900 }); },
  dip: () => { noise({ a: 0.06, d: 0.32, peak: 0.2, f: 900, f2: 300, q: 1.4 }); for (let i = 0; i < 4; i++) tone({ at: 0.1 + Math.random() * 0.3, d: 0.07, peak: 0.05, f: 300 + Math.random() * 300, f2: 700 }); },
  clunk: () => { noise({ d: 0.06, peak: 0.4, f: 300 }); tone({ d: 0.13, peak: 0.35, f: 110, f2: 52 }); },
  door: () => { for (let i = 0; i < 7; i++) tone({ at: i * 0.08, a: 0.03, d: 0.06, peak: 0.018, f: 380 + i * 28 + Math.random() * 30, type: 'sawtooth' }); noise({ d: 0.05, peak: 0.25, f: 900 }); },
  drop: () => { noise({ a: 0.05, d: 0.22, peak: 0.18, f: 2200, f2: 900 }); noise({ at: 0.28, d: 0.05, peak: 0.4, f: 700 }); tone({ at: 0.28, d: 0.1, peak: 0.22, f: 190, f2: 90 }); tone({ at: 0.5, d: 0.9, peak: 0.1, f: 1568 }); tone({ at: 0.5, d: 0.6, peak: 0.05, f: 3136 }); },
  stick: () => { noise({ d: 0.05, peak: 0.3, f: 1700 }); tone({ d: 0.05, peak: 0.12, f: 330, f2: 200 }); },
  peel: () => noise({ a: 0.02, d: 0.16, peak: 0.2, f: 1800, f2: 5000, q: 1.5 }),
};

export function play(name) { if (get(muted)) return; try { bank[name]?.(); } catch { /* audio is a garnish */ } }
export function motor(on) {
  if (!on) return stopHum();
  if (get(muted) || hum) return;
  try {
    const c = ctx(), g = c.createGain(), lp = c.createBiquadFilter(); g.gain.value = 0; g.gain.setTargetAtTime(0.07, c.currentTime, 0.3); lp.type = 'lowpass'; lp.frequency.value = 340; g.connect(out);
    const o = [55, 110.6, 164].map((f, i) => { const x = c.createOscillator(); x.type = i ? 'sawtooth' : 'square'; x.frequency.value = f; x.connect(lp); x.start(); return x; }); lp.connect(g); hum = { o, g };
  } catch { /* ignore */ }
}
