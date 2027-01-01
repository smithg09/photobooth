/* Die-cut stickers. Shapes are drawn here; words are set in the booth's own lettering. */
const R = '#a3262a', C = '#f6ead0', K = '#231a14', G = '#2f5d4e', Y = '#e0a638', B = '#2f4f74', P = '#e79a93';
const star5 = (cx, cy, r, q = 0.42) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r * q : r; return `${(cx + Math.cos(a) * d).toFixed(1)},${(cy + Math.sin(a) * d).toFixed(1)}`; }).join(' ');

const SHAPES = {
  heart: ['Heart', `<path d="M50 84C18 60 12 44 14 32c3-16 26-20 36-3 10-17 33-13 36 3 2 12-4 28-36 52z" fill="${R}"/><path d="M26 32c1-6 7-9 12-7" stroke="${P}" stroke-width="5" fill="none" stroke-linecap="round"/>`],
  star: ['Star', `<polygon points="${star5(50, 53, 42)}" fill="${Y}"/><polygon points="${star5(50, 53, 23)}" fill="${C}" opacity=".55"/>`],
  camera: ['Camera', `<path d="M34 26l6-10h20l6 10z" fill="${K}"/><rect x="10" y="25" width="80" height="54" rx="7" fill="${K}"/><rect x="10" y="36" width="80" height="30" fill="#8a4a2c"/><circle cx="50" cy="51" r="21" fill="#cfc8b8"/><circle cx="50" cy="51" r="16" fill="${K}"/><circle cx="50" cy="51" r="9" fill="${G}"/><circle cx="45" cy="46" r="3.4" fill="#fff"/><rect x="73" y="29" width="10" height="5" rx="1" fill="${C}"/>`],
  cherries: ['Cherries', `<path d="M34 62C36 38 50 24 66 14M68 66C70 44 68 30 66 14" stroke="${G}" stroke-width="4.5" fill="none"/><path d="M66 15c8-8 20-6 25 2-9 6-19 6-25-2z" fill="${G}"/><circle cx="31" cy="71" r="18" fill="${R}"/><circle cx="69" cy="75" r="18" fill="${R}"/><path d="M21 68c1-5 5-8 9-8M59 72c1-5 5-8 9-8" stroke="${P}" stroke-width="4" fill="none" stroke-linecap="round"/>`],
  lips: ['Lips', `<path d="M8 48c12-6 20-20 30-20 6 0 9 4 12 4s6-4 12-4c10 0 18 14 30 20-10 18-24 28-42 28S18 66 8 48z" fill="${R}"/><path d="M14 48c16 2 24-4 36-2 12-2 20 4 36 2-14 8-24 9-36 9s-22-1-36-9z" fill="${K}"/><path d="M26 48c14 1 34 1 48 0-8 5-16 5-24 5s-16 0-24-5z" fill="${C}"/>`],
  glasses: ['Glasses', `<path d="M4 38c14-8 32-8 42-2h8c10-6 28-6 42 2l-3 8c-2 16-10 24-22 24-13 0-19-10-20-22h-2c-1 12-7 22-20 22C17 70 9 62 7 46z" fill="${K}"/><path d="M14 43c8-3 18-3 25 0-1 11-4 19-12 19-7 0-12-6-13-19zM61 43c7-3 17-3 25 0-1 13-6 19-13 19-8 0-11-8-12-19z" fill="${G}"/><path d="M19 46l8 10M66 46l8 10" stroke="#9fc2b2" stroke-width="3.4" stroke-linecap="round"/>`],
  moustache: ['Moustache', `<path d="M50 44c-8-12-24-10-28 2-3 8-12 10-19 4 2 18 20 24 33 16 7-4 11-9 14-14 3 5 7 10 14 14 13 8 31 2 33-16-7 6-16 4-19-4-4-12-20-14-28-2z" fill="${K}"/>`],
  crown: ['Crown', `<path d="M12 74L8 30l22 18L50 18l20 30 22-18-4 44z" fill="${Y}"/><rect x="12" y="70" width="76" height="11" rx="2" fill="${R}"/><circle cx="50" cy="58" r="6" fill="${R}"/><circle cx="29" cy="60" r="4" fill="${B}"/><circle cx="71" cy="60" r="4" fill="${B}"/>`],
  flower: ['Flower', `${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="50" cy="26" rx="13" ry="19" fill="${C}" stroke="${Y}" stroke-width="1.5" transform="rotate(${a} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="12" fill="${Y}"/><circle cx="50" cy="50" r="6" fill="#a86a1e"/>`],
  bow: ['Bow', `<path d="M50 50C34 26 14 22 10 32c-3 10-3 26 0 36 4 10 24 6 40-18zM50 50c16-24 36-28 40-18 3 10 3 26 0 36-4 10-24 6-40-18z" fill="${R}"/><path d="M46 56L32 90l12-6 6-20 6 20 12 6-14-34z" fill="#7c191d"/><rect x="41" y="40" width="18" height="20" rx="6" fill="#c03a3a"/>`],
  bolt: ['Flash', `<path d="M58 6L18 56h24L34 94l46-54H54z" fill="${Y}"/><path d="M56 17L30 50h18" stroke="${C}" stroke-width="4" fill="none" stroke-linecap="round"/>`],
  popcorn: ['Popcorn', `<g fill="${C}" stroke="${Y}" stroke-width="1.6"><circle cx="30" cy="32" r="12"/><circle cx="50" cy="23" r="13"/><circle cx="70" cy="32" r="12"/><circle cx="41" cy="36" r="11"/><circle cx="60" cy="37" r="11"/></g><path d="M18 40h64l-9 52H27z" fill="${C}"/><path d="M18 40h13l3 52h-7zM43 40h14l-2 52H45zM69 40h13l-9 52h-7z" fill="${R}"/>`],
};
const WORDS = {
  wow: ['Wow!', { f: 'Yellowtail', c: R }], darling: ['Darling', { f: 'Yellowtail', c: G }],
  again: ['ONE MORE TIME', { f: '"League Gothic"', c: C, bg: R }], best: ['BEST OF FOUR', { f: '"League Gothic"', c: K, bg: Y }],
};

export const STICKERS = [
  ...['heart', 'camera', 'star', 'cherries'].map((id) => ({ id, name: SHAPES[id][0], s: 0.3 })), { id: 'wow', name: 'Wow!', s: 0.5 },
  ...['lips', 'glasses', 'moustache', 'crown'].map((id) => ({ id, name: SHAPES[id][0], s: 0.34 })), { id: 'again', name: 'One more time', s: 0.56 },
  ...['flower', 'bow', 'bolt', 'popcorn'].map((id) => ({ id, name: SHAPES[id][0], s: 0.3 })), { id: 'darling', name: 'Darling', s: 0.5 }, { id: 'best', name: 'Best of four', s: 0.56 },
];

const cache = new Map();
function word(text, { f, c, bg, note }) {
  const px = note ? 110 : 150, cv = document.createElement('canvas'); let x = cv.getContext('2d');
  x.font = `400 ${px}px ${f}`; const w = Math.ceil(x.measureText(text).width), pad = note ? 16 : 44;
  cv.width = w + pad * 2; cv.height = px * (note ? 1.15 : 1.1) + pad * (note ? 1 : 1.3);
  x = cv.getContext('2d'); x.font = `400 ${px}px ${f}`; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const y = cv.height / 2 + px * 0.03;
  if (bg) { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(2, 2, cv.width - 4, cv.height - 4, 30); x.fill(); x.fillStyle = bg; x.beginPath(); x.roundRect(14, 14, cv.width - 28, cv.height - 28, 20); x.fill(); }
  else if (note) { x.strokeStyle = /^#[c-f]/i.test(note) ? 'rgba(25,14,8,.6)' : 'rgba(255,250,236,.8)'; x.lineWidth = 9; x.strokeText(text, pad, y); }
  else if (!note) { x.strokeStyle = '#fff'; x.lineWidth = 38; x.strokeText(text, pad, y); }
  x.fillStyle = c; x.fillText(text, pad, y);
  return cv.toDataURL('image/png');
}

/** Image URL for a sticker or a handwritten note. */
export async function stickerImage({ id, text, color }) {
  const key = id === 'note' ? `note:${color}:${text}` : id;
  if (cache.has(key)) return cache.get(key);
  let url;
  if (id === 'note') { await document.fonts.load('400 100px "Covered By Your Grace"', text); url = word(text, { f: '"Covered By Your Grace"', c: color, note: color }); }
  else if (WORDS[id]) { const [t, o] = WORDS[id]; await document.fonts.load(`400 100px ${o.f}`); url = word(t, o); }
  else {
    const m = SHAPES[id][1];
    url = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -4 116 108" width="464" height="432"><style>.o *{fill:#fff!important;stroke:#fff!important;stroke-width:12px!important;stroke-linejoin:round;opacity:1!important}</style><g class="o">${m}</g>${m}</svg>`);
  }
  cache.set(key, url); return url;
}

/** The same picture as pixels, ready to hand to the printing thread. */
export async function stickerBitmap(item) {
  const img = new Image(); img.src = await stickerImage(item); await img.decode();
  return createImageBitmap(img);
}
