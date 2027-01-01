/** Opens the front camera. close() is safe at any time, even while the permission prompt is still up. */
export function openCamera() {
  let stream = null, closed = false;
  const stop = () => stream?.getTracks().forEach((t) => t.stop());
  const ready = (async () => {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
    // 4:3 and uncropped: the glass is upright, so the taller the picture, the more of you fits
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1440 }, resizeMode: { ideal: 'none' }, facingMode: 'user' }, audio: false });
    if (closed) { stop(); throw new Error('closed'); }
    return stream;
  })();
  return { ready, close() { closed = true; stop(); } };
}

export function cameraMessage(err) {
  if (err?.name === 'NotAllowedError') return 'The camera is blocked. Allow it in your browser\u2019s address bar, then try again.';
  if (err?.name === 'NotFoundError') return 'No camera was found on this device.';
  if (err?.name === 'NotReadableError') return 'Another app is using the camera. Close it, then try again.';
  return 'This browser can\u2019t open a camera here.';
}

/** At seat height 0 the glass shows the camera's full height. Raising or lowering the seat crops in just enough to move. */
export const seatView = (seat) => { const zoom = 1 + Math.abs(seat) * 0.14; return { zoom, shift: Math.sign(seat) * (1 - 1 / zoom) / 2 }; };

/** Grab exactly what the glass shows: mirrored, portrait, at the current seat height (-1 to 1). */
export async function grab(video, seat, ratio) {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || video.readyState < 2) return null;
  const { zoom, shift } = seatView(seat), full = Math.min(vh, vw / ratio), h = full / zoom, w = h * ratio;
  const x = (vw - w) / 2, y = (vh - h) / 2 + shift * full;
  const c = document.createElement('canvas'); c.height = Math.round(Math.min(1152, h)); c.width = Math.round(c.height * ratio);
  const ctx = c.getContext('2d'); ctx.translate(c.width, 0); ctx.scale(-1, 1);
  ctx.drawImage(video, x, y, w, h, 0, 0, c.width, c.height);
  return URL.createObjectURL(await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.94)));
}
