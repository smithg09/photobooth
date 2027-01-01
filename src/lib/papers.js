/** Film stocks. `css` is the live preview, `tone` is the real per-pixel version used on the print. */
export const FILMS = [
  { id: 'bw', name: 'Black & white', css: 'grayscale(1) contrast(1.16) brightness(1.04)' },
  { id: 'color', name: 'Colour', css: 'contrast(1.05) saturate(1.08)' },
  { id: 'sepia', name: 'Sepia', css: 'grayscale(1) contrast(1.08) sepia(.62) brightness(1.02)' },
  { id: 'faded', name: 'Faded', css: 'contrast(.86) saturate(.78) brightness(1.07) sepia(.16)' },
];

const curve = (v, k) => { const x = v / 255 - 0.5; return (0.5 + x * k) * 255; };

export function toneImage(data, film) {
  const p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    let r = p[i], g = p[i + 1], b = p[i + 2];
    const grain = (Math.random() - 0.5) * (film === 'color' ? 9 : 17);
    if (film === 'bw' || film === 'sepia') {
      const l = curve(r * 0.36 + g * 0.54 + b * 0.1, film === 'bw' ? 1.2 : 1.1) + 5 + grain;
      if (film === 'bw') { r = l * 0.985 + 7; g = l * 0.975 + 6; b = l * 0.955 + 6; }
      else { const n = Math.max(0, Math.min(1, l / 255)); r = 46 + n * 202; g = 27 + n * 196; b = 15 + n * 172; }
    } else if (film === 'faded') {
      const l = r * 0.3 + g * 0.59 + b * 0.11;
      r = curve(l + (r - l) * 0.78, 0.84) + 20 + grain; g = curve(l + (g - l) * 0.78, 0.84) + 11 + grain; b = curve(l + (b - l) * 0.7, 0.8) + 6 + grain;
    } else { r = curve(r, 1.06) + grain; g = curve(g, 1.06) + grain; b = curve(b, 1.04) - 2 + grain; }
    p[i] = r; p[i + 1] = g; p[i + 2] = b;
  }
  return data;
}

/* Print layout, in strip units. Exactly 1:3, so it prints as a real 2 x 6 inch strip (405 dpi at 3x).
   The photos are landscape, which keeps nearly all of what a 4:3 webcam sees. */
export const LAYOUT = { w: 270, h: 810, side: 16, top: 18, pw: 238, ph: 180, gap: 8, foot: 48 };
export const cellY = (i) => LAYOUT.top + i * (LAYOUT.ph + LAYOUT.gap);

const { w: W, h: H, side, pw, ph } = LAYOUT;
const each = (f) => { for (let i = 0; i < 4; i++) f(cellY(i), i); };
// Steady pseudo-random so a paper looks the same every time it is drawn.
const rnd = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

function heart(c, x, y, s) { c.beginPath(); c.moveTo(x, y + s * 0.3); c.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3); c.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.75, x, y + s); c.bezierCurveTo(x, y + s * 0.75, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3); c.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3); c.fill(); }
function star(c, x, y, r, rot = 0) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fill(); }
function margins(c, f) { for (let i = 0; i < 26; i++) { f(8, 24 + i * 48, i * 2); f(W - 8, 48 + i * 48, i * 2 + 1); } }

/** under() paints before the photos, over() after. */
export const PAPERS = [
  { id: 'white', name: 'White border', bg: '#f5efe2', ink: '#3a2d25' },
  { id: 'black', name: 'Black border', bg: '#171412', ink: '#e9dcc3' },
  { id: 'film', name: 'Film edge', bg: '#1b1613', ink: '#e8a24a',
    under(c) { c.fillStyle = '#efe5d2'; for (let y = 8; y < H; y += 21) for (const x of [3.5, W - 11.5]) { c.beginPath(); c.roundRect(x, y, 8, 11, 2); c.fill(); } } },
  { id: 'album', name: 'Photo corners', bg: '#b99e78', ink: '#2e2117',
    under(c) { for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${rnd(i) > 0.5 ? '70,45,20' : '240,220,180'},.16)`; c.fillRect(rnd(i + 2000) * W, rnd(i + 4000) * H, 2 + rnd(i) * 5, 0.8); } },
    over(c) { c.fillStyle = '#211a15'; const s = 20, o = 4; each((y) => { for (const [x, yy, a, b] of [[side - o, y - o, 1, 1], [side + pw + o, y - o, -1, 1], [side - o, y + ph + o, 1, -1], [side + pw + o, y + ph + o, -1, -1]]) { c.beginPath(); c.moveTo(x, yy); c.lineTo(x + a * s, yy); c.lineTo(x, yy + b * s); c.fill(); } }); } },
  { id: 'fair', name: 'Fairground', bg: '#f6ead0', ink: '#8f1d22',
    under(c) { c.fillStyle = '#a3262a'; for (let y = 0; y < H - 46; y += 32) { c.fillRect(0, y, W, 16); } c.fillStyle = '#f6ead0'; c.fillRect(side - 4, 12, pw + 8, H); c.fillRect(0, H - 46, W, 46); } },
  { id: 'diner', name: 'Diner check', bg: '#f5efe2', ink: '#1c1815',
    under(c) { c.fillStyle = '#1c1815'; const s = 8; for (let y = 0; y * s < H - 46; y++) for (const x of [0, 1, W / s - 2, W / s - 1]) if ((Math.floor(x) + y) % 2 === 0) c.fillRect(x * s, y * s, s, s); } },
  { id: 'valentine', name: 'Valentine', bg: '#edbdb6', ink: '#8f1d22',
    under(c) { margins(c, (x, y, i) => { c.fillStyle = i % 3 ? '#a3262a' : '#fff3e8'; heart(c, x, y - 6, 12); }); } },
  { id: 'matinee', name: 'Matinee stars', bg: '#1d2c44', ink: '#e7c77c',
    under(c) { c.fillStyle = '#e7c77c'; margins(c, (x, y, i) => star(c, x, y, i % 3 ? 4.2 : 7, rnd(i))); } },
  { id: 'leaves', name: 'Pressed leaves', bg: '#e6e2cd', ink: '#3c5238',
    over(c) { c.lineWidth = 1.2; for (const [x, dir] of [[8, 1], [W - 8, -1]]) { c.strokeStyle = '#5c7350'; c.beginPath(); for (let y = 14; y < H - 48; y += 6) c.lineTo(x + Math.sin(y / 42) * 2.5, y); c.stroke(); for (let y = 26, i = 0; y < H - 54; y += 17, i++) { c.fillStyle = i % 3 ? '#6b8459' : '#8d9c68'; c.beginPath(); c.ellipse(x + (i % 2 ? 3.5 : -3.5) * dir, y, 2.7, 7, (i % 2 ? 0.7 : -0.7) * dir, 0, 7); c.fill(); } } } },
  { id: 'airmail', name: 'Airmail', bg: '#f4eedf', ink: '#28476b',
    under(c) { const s = 15; for (const x of [0, W - 10]) for (let y = -10, i = 0; y < H; y += s, i++) { if (i % 2) continue; c.fillStyle = i % 4 ? '#28476b' : '#a3262a'; c.beginPath(); c.moveTo(x, y + 10); c.lineTo(x + 10, y); c.lineTo(x + 10, y + s); c.lineTo(x, y + s + 10); c.fill(); } } },
  { id: 'ledger', name: 'Ledger', bg: '#f3ead0', ink: '#2f4668',
    under(c) { c.lineWidth = 0.9; c.strokeStyle = 'rgba(70,110,140,.5)'; for (let y = 12; y < H; y += 12) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } c.strokeStyle = 'rgba(170,50,45,.65)'; for (const x of [9, 11.5, W - 10]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } } },
  { id: 'pencil', name: 'Pencil line', bg: '#f2ecdd', ink: '#4a4541',
    over(c) { c.strokeStyle = '#57514b'; c.lineWidth = 1.1; each((y, i) => { for (let k = 0; k < 2; k++) { const j = (n) => (rnd(i * 20 + k * 7 + n) - 0.5) * 6; c.beginPath(); c.moveTo(side - 5 + j(1), y - 3 + j(2)); c.lineTo(side + pw + 5 + j(3), y - 3 + j(4)); c.lineTo(side + pw + 4 + j(5), y + ph + 3 + j(6)); c.lineTo(side - 4 + j(7), y + ph + 3 + j(8)); c.closePath(); c.stroke(); } }); } },
  { id: 'custom', name: 'Your own', bg: '#d9a441', ink: '#2b1d10', custom: true,
    over(c, { emoji }) { c.font = '19px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#000'; for (let i = 0; i < 9; i++) { c.fillText(emoji || '\u2605', 11, 52 + i * 92); c.fillText(emoji || '\u2605', W - 11, 98 + i * 92); } } },
];

export const paperById = (id) => PAPERS.find((p) => p.id === id) || PAPERS[0];
