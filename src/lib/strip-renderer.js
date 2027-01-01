import { LAYOUT, cellY, paperById, toneImage } from './papers.js';
import { makeCanvas, toBlob, bitmap, loadFonts } from './offthread.js';

/* Pixel work for the strips. Runs in print.worker.js; printer.js is the page's side of it. */
const PRINT_SCALE = 3;

function drawCover(ctx, image, dw, dh) {
  const s = Math.max(dw / image.width, dh / image.height);
  ctx.drawImage(image, (dw - image.width * s) / 2, (dh - image.height * s) / 2, image.width * s, image.height * s);
}

/** Black or cream, whichever reads better on a custom paper colour. */
function inkFor(hex) {
  const n = parseInt(hex.slice(1), 16), l = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255;
  return l > 0.5 ? '#2b1d10' : '#f6ead0';
}

/** The four exposures, toned for the chosen film. */
async function develop(photos, film, scale) {
  const list = photos.slice(0, 4);
  while (list.length < 4) list.push(list.at(-1));
  const w = Math.round(LAYOUT.pw * scale), h = Math.round(LAYOUT.ph * scale);
  return Promise.all(list.map(async (src) => {
    const im = await bitmap(src), c = makeCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    drawCover(x, im, w, h); im.close();
    x.putImageData(toneImage(x.getImageData(0, 0, w, h), film), 0, 0);
    const v = x.createRadialGradient(w / 2, h * 0.46, w * 0.35, w / 2, h / 2, h * 0.72);
    v.addColorStop(0, 'rgba(20,12,6,0)'); v.addColorStop(1, 'rgba(20,12,6,.34)');
    x.fillStyle = v; x.fillRect(0, 0, w, h);
    return c;
  }));
}

function lay(cells, { paper, emoji, color, label }, scale) {
  const { w, h, side, pw, ph, foot } = LAYOUT, P = paperById(paper);
  const canvas = makeCanvas(Math.round(w * scale), Math.round(h * scale)), ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  const bg = P.custom && color ? color : P.bg;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.save(); P.under?.(ctx, { emoji }); ctx.restore();
  cells.forEach((c, i) => { ctx.save(); ctx.beginPath(); ctx.roundRect(side, cellY(i), pw, ph, 3); ctx.clip(); ctx.drawImage(c, side, cellY(i), pw, ph); ctx.restore(); });
  ctx.save(); P.over?.(ctx, { emoji }); ctx.restore();
  if (label) {
    ctx.fillStyle = P.custom ? inkFor(bg) : P.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 21px "Barlow Condensed"'; ctx.fillText(label, w / 2, h - foot / 2 + 3, pw - 6);
  }
  return canvas;
}

async function thumbOf(canvas) {
  const t = makeCanvas(270, Math.round((270 * canvas.height) / canvas.width)), x = t.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, t.width, t.height);
  return toBlob(t, 'image/jpeg', 0.88);
}

export const printer = {
  /** Full-size strip. */
  async strip({ photos, film, ...look }) {
    await loadFonts();
    const c = lay(await develop(photos, film, PRINT_SCALE), look, PRINT_SCALE);
    return { image: await toBlob(c), thumb: await thumbOf(c) };
  },
  /** Small samples of every paper. The photos are toned once and reused. */
  async samples({ photos, film, emoji, color, papers }) {
    const scale = 0.42, cells = await develop(photos, film, scale), out = {};
    for (const paper of papers) out[paper] = await toBlob(lay(cells, { paper, emoji, color }, scale), 'image/jpeg', 0.85);
    return out;
  },
  /** Flatten stickers, notes and pen lines onto a strip. Positions are fractions of its size. */
  async compose(base, { items, strokes }, bitmaps) {
    const img = await bitmap(base), c = makeCanvas(img.width, img.height), ctx = c.getContext('2d'), W = c.width, H = c.height;
    ctx.drawImage(img, 0, 0); img.close();
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const s of strokes) { ctx.strokeStyle = s.color; ctx.lineWidth = s.width * W; ctx.beginPath(); s.pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * W, y * H)); if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] * W + 0.1, s.pts[0][1] * H); ctx.stroke(); }
    items.forEach((it, i) => {
      const im = bitmaps[i], w = it.s * W, h = (w * im.height) / im.width;
      ctx.save(); ctx.translate(it.x * W, it.y * H); ctx.rotate((it.r * Math.PI) / 180);
      ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = W * 0.008; ctx.shadowOffsetY = W * 0.004;
      ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore(); im.close();
    });
    return { image: await toBlob(c), thumb: await thumbOf(c) };
  },
  /** Shrink an uploaded picture once, so big phone photos don't slow every redraw. */
  async shrink(file) {
    const im = await bitmap(file), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = makeCanvas(Math.round(im.width * k), Math.round(im.height * k));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im.close();
    return toBlob(c, 'image/jpeg', 0.93);
  },
  async png(src) { const im = await bitmap(src), c = makeCanvas(im.width, im.height); c.getContext('2d').drawImage(im, 0, 0); im.close(); return toBlob(c, 'image/png'); },
};
