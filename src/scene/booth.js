import * as THREE from 'three';
import { L, R, endPath, stadiumPath, bandProfile, wallProfile, sweep, board, plane } from './geo.js';
import * as tex from './textures.js';

export const PANEL_X = -0.24;                    // face the sitter looks at
export const GLASS = { y: 1.21, w: 0.38, h: (0.38 * 180) / 238 }; // viewing window, same ratio as one photo
export const DOOR = { x0: -0.823, x1: -0.262 };
/** Glazed case in the door where finished strips are pinned. */
export const CASE = { x: (-0.823 - 0.262) / 2, y: 1.43, w: 0.425, h: 0.665, z: 0.4 };

export async function buildBooth(M, { samples }) {
  const g = new THREE.Group();
  const api = { group: g, lamps: [], flashes: [] };
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = g, shadow = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
  };
  const full = stadiumPath();

  /* ---- carcass ---------------------------------------------------- */
  add(sweep(full, bandProfile(0.03, 0.02, 0.13, 0.01, 0.03)), M.woodDark);
  add(sweep(full, bandProfile(0.036, 0.018, 0.045, 0.006, 0.01)), M.brass);      // kick strip
  add(sweep(full, bandProfile(0.045, 1.93, 2.05, 0.03, 0.2)), M.woodBand);      // cornice
  add(sweep(full, bandProfile(0.049, 1.955, 1.967, 0.005, 0.01)), M.brass);
  const cap = new THREE.Shape();
  cap.moveTo(L, R); cap.lineTo(-L, R); cap.absarc(-L, 0, R, Math.PI / 2, Math.PI * 1.5); cap.lineTo(L, -R); cap.absarc(L, 0, R, -Math.PI / 2, Math.PI / 2);
  const roof = add(new THREE.ShapeGeometry(cap, 24), M.woodDark, 0, 2.045, 0); roof.rotation.x = -Math.PI / 2;
  const ceil = add(new THREE.ShapeGeometry(cap, 24), M.cream, 0, 1.9, 0); ceil.rotation.x = Math.PI / 2;
  const floor = add(new THREE.ShapeGeometry(cap, 24), M.floorboard, 0, 0.1, 0); floor.rotation.x = -Math.PI / 2;

  const display = new THREE.MeshPhysicalMaterial({ map: await tex.stripDisplay(samples), roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xffffff, emissiveIntensity: 0.18 });
  display.emissiveMap = display.map;
  const poses = tex.posesSign();
  const signMat = new THREE.MeshPhysicalMaterial({ map: poses, emissive: 0xffe2b0, emissiveMap: poses, emissiveIntensity: 0.4, roughness: 0.35, clearcoat: 0.6 });

  for (const s of [-1, 1]) {
    const arc = endPath(s, 0, Math.PI, 48, 0.0);
    add(sweep(arc, wallProfile(0, 0.1, 1.5), 'grainV'), M.wood);
    add(sweep(arc, wallProfile(-0.035, 0.1, 1.95), 'grainV', { inward: true }), s < 0 ? M.black : M.backdrop);
    add(sweep(arc, bandProfile(0.026, 1.478, 1.535, 0.014, 0.01)), M.woodBand);
    add(sweep(arc, bandProfile(0.026, 1.735, 1.778, 0.014, 0.01)), M.woodBand);
    add(sweep(arc, wallProfile(0.002, 1.53, 1.74), 'unit', { flipU: s < 0 }), display, 0, 0, 0, g, false);
    add(sweep(arc, wallProfile(0.004, 1.772, 1.935), 'unit', { flipU: s < 0 }), signMat, 0, 0, 0, g, false);
    for (const y of [1.533, 1.737, 1.776, 1.93]) add(sweep(arc, bandProfile(0.012, y - 0.004, y + 0.004, 0.003, 0.01)), M.brass);
    // stiles framing the display at the flat front
    for (const z of [R, -R]) add(board(0.06, 1.85, 0.05, { r: 0.01, seed: s + z }), M.woodBand, s * (L - 0.005), 1.02, z > 0 ? R : -R);
  }
  // back, front header, front infill
  add(board(2 * L, 1.84, 0.03, { grain: 'y' }), M.wood, 0, 1.02, -R + 0.005);
  const inner = add(plane(0.96, 1.8, 0.42), M.cream, 0.24, 1.0, -R + 0.03); inner.castShadow = false;
  add(board(2 * L - 0.06, 0.09, 0.05, { grain: 'x', seed: 3 }), M.woodBand, 0, 1.885, R);
  add(board(0.05, 1.75, 0.07, { r: 0.012, seed: 5 }), M.woodBand, PANEL_X + 0.005, 0.975, R - 0.01);
  add(board(0.05, 1.75, 0.07, { r: 0.012, seed: 6 }), M.woodBand, 0.795, 0.975, R - 0.01);
  const sill = add(board(1.0, 0.03, 0.09, { r: 0.008 }), M.brass, 0.28, 0.115, R - 0.01);

  /* ---- roof sign -------------------------------------------------- */
  const sign = new THREE.Group(); sign.position.set(-0.02, 2.05, 0.06); g.add(sign);
  for (const x of [-0.32, 0.32]) add(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 16), M.chrome, x, 0.05, 0, sign);
  add(board(1.12, 0.4, 0.15, { r: 0.018 }), M.black, 0, 0.29, 0, sign);
  const roofTex = tex.roofSign();
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, emissive: 0xffe0aa, emissiveMap: roofTex, emissiveIntensity: 0.62, roughness: 0.4 });
  add(new THREE.PlaneGeometry(1.06, 0.353), roofMat, 0, 0.29, 0.0765, sign, false);
  for (const [w, h, x, y] of [[1.1, 0.014, 0, 0.475], [1.1, 0.014, 0, 0.105], [0.014, 0.384, -0.543, 0.29], [0.014, 0.384, 0.543, 0.29]]) add(board(w, h, 0.016, { r: 0.005 }), M.chrome, x, y, 0.079, sign);
  api.roofMat = roofMat; api.signMat = signMat;

  /* ---- service door: mirror, chute and hinge ---------------------- */
  const dw = DOOR.x1 - DOOR.x0;
  const door = new THREE.Group(); door.position.set(DOOR.x0, 0, R); g.add(door); api.door = door;
  const dx = dw / 2;
  for (const x of [0.035, dw - 0.035]) add(board(0.07, 1.71, 0.045, { r: 0.01, seed: x }), M.woodBand, x, 0.985, 0, door);
  for (const [y, h] of [[1.8, 0.08], [1.07, 0.06], [0.18, 0.1]]) add(board(dw - 0.12, h, 0.042, { r: 0.01, grain: 'x', seed: y }), M.woodBand, dx, y, 0, door);
  add(board(dw - 0.12, 0.84, 0.02, { seed: 9 }), M.wood, dx, 0.64, -0.006, door);
  const kase = new THREE.Group(); kase.position.set(dx, CASE.y, 0); door.add(kase); api.kase = kase;
  add(plane(CASE.w, CASE.h, 0.3), M.cork, 0, 0, -0.012, kase);
  for (const s of [-1, 1]) {   // reveal round the recess
    const v = add(new THREE.PlaneGeometry(0.03, CASE.h), M.woodDark, s * (CASE.w / 2), 0, 0.003, kase, false); v.rotation.y = -s * Math.PI / 2;
    const h = add(new THREE.PlaneGeometry(CASE.w, 0.03), M.woodDark, 0, s * (CASE.h / 2), 0.003, kase, false); h.rotation.x = s * Math.PI / 2;
  }
  api.pinned = new THREE.Group(); api.pinned.position.z = -0.0105; kase.add(api.pinned);
  const pane = add(new THREE.PlaneGeometry(CASE.w, CASE.h), M.pane, 0, 0, 0.014, kase, false); pane.receiveShadow = false; api.pane = pane;
  const caseTex = tex.plate(640, 112, [{ t: 'YOUR STRIPS', y: 60, f: '76px "League Gothic"', s: 10, c: '#2a1c0e' }]);
  add(new THREE.PlaneGeometry(0.2, 0.035), new THREE.MeshStandardMaterial({ map: caseTex, metalness: 0.65, roughness: 0.38 }), dx, 1.8, 0.0225, door, false);
  for (const y of [0.45, 1.0, 1.6]) { const h = add(new THREE.CylinderGeometry(0.009, 0.009, 0.08, 12), M.brass, 0.001, y, 0.026, door); h.castShadow = false; }
  const knob = add(new THREE.CylinderGeometry(0.013, 0.016, 0.02, 24), M.chrome, dw - 0.035, 1.02, 0.03, door); knob.rotation.x = Math.PI / 2;

  // delivery chute
  const chute = new THREE.Group(); chute.position.set(dx, 0.66, 0.006); door.add(chute); api.chute = chute;
  const cw = 0.13, ch = 0.36;
  add(new THREE.PlaneGeometry(cw, ch), M.black, 0, 0, 0.001, chute, false);
  const shade = add(new THREE.PlaneGeometry(cw, ch), new THREE.MeshBasicMaterial({ map: tex.canvasTexture(64, 128, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#4a3526'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }) }), 0, 0, 0.002, chute, false);
  shade.receiveShadow = false;
  for (const x of [-1, 1]) add(board(0.02, ch + 0.05, 0.034, { r: 0.008 }), M.chrome, x * (cw / 2 + 0.008), 0, 0.014, chute);
  add(board(cw + 0.055, 0.03, 0.045, { r: 0.01 }), M.chrome, 0, ch / 2 + 0.01, 0.018, chute);
  add(board(cw + 0.055, 0.045, 0.05, { r: 0.012 }), M.chrome, 0, -ch / 2, 0.02, chute);
  for (const y of [-0.05, 0.075]) { const b = add(new THREE.CylinderGeometry(0.0035, 0.0035, cw + 0.02, 10), M.chrome, 0, y, 0.03, chute); b.rotation.z = Math.PI / 2; }
  const pTex = tex.plate(640, 130, [{ t: 'PHOTOS DELIVERED HERE', x: 320, y: 68, f: '66px "League Gothic"', s: 5, c: '#2a1c0e' }]);
  add(new THREE.PlaneGeometry(0.26, 0.053), new THREE.MeshStandardMaterial({ map: pTex, metalness: 0.65, roughness: 0.38 }), 0, ch / 2 + 0.075, 0.006, chute, false);
  const ready = new THREE.MeshStandardMaterial({ color: 0x3a0d08, emissive: 0xff4a22, emissiveIntensity: 0, roughness: 0.3 });
  const rl = add(new THREE.SphereGeometry(0.012, 20, 12), ready, 0.155, ch / 2 + 0.075, 0.012, chute, false); rl.scale.z = 0.6;
  add(new THREE.TorusGeometry(0.014, 0.0035, 10, 28), M.chrome, 0.155, ch / 2 + 0.075, 0.009, chute, false);
  api.readyLamp = ready;

  // the strip that will drop here
  const stripMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
  const strip = add(new THREE.PlaneGeometry(0.1033, 0.31, 1, 12), stripMat, 0, 0, 0.014, chute); strip.visible = false;
  const pos = strip.geometry.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.006 * Math.pow(pos.getY(i) / 0.155, 2)); strip.geometry.computeVertexNormals();
  api.strip = strip;

  /* ---- partition and control panel (faces +x) --------------------- */
  const panel = new THREE.Group(); panel.position.set(PANEL_X, 0, 0); panel.rotation.y = Math.PI / 2; g.add(panel); api.panel = panel;
  // in panel space: +x is the back wall... mirrored to the sitter's right; y up; +z toward the sitter
  add(new THREE.BoxGeometry(0.76, 1.82, 0.02), M.cream, 0, 1.0, -0.0125, panel);
  add(plane(0.76, 1.82, 0.42), M.enamel, 0, 1.0, 0, panel, false);
  const glassHole = add(new THREE.PlaneGeometry(GLASS.w, GLASS.h), M.glass, 0, GLASS.y, 0.004, panel, false); api.glass = glassHole;
  const fw = 0.034;
  for (const s of [-1, 1]) {
    add(board(fw, GLASS.h + fw * 2, 0.034, { r: 0.007, seed: s }), M.woodRed, s * (GLASS.w / 2 + fw / 2), GLASS.y, 0.014, panel);
    add(board(GLASS.w, fw, 0.034, { r: 0.007, grain: 'x', seed: s + 4 }), M.woodRed, 0, GLASS.y + s * (GLASS.h / 2 + fw / 2), 0.014, panel);
  }
  // lens behind the glass, seen until the picture comes up
  const lens = new THREE.Group(); lens.position.set(0, GLASS.y + 0.02, 0.006); panel.add(lens); api.lens = lens;
  [[0.05, M.chrome, 0], [0.044, M.black, 0.001], [0.036, M.chrome, 0.002], [0.032, M.lens, 0.003]].forEach(([r, m, z]) => add(new THREE.CircleGeometry(r, 48), m, 0, 0, z, lens, false));

  // flash panels: a wide one above, a tall one each side
  const flashMat = new THREE.MeshStandardMaterial({ color: 0xfff6e2, emissive: 0xffe9c4, emissiveIntensity: 1.1, roughness: 0.5 });
  api.flashMat = flashMat;
  for (const [x, y, w, h] of [[0, 1.51, 0.58, 0.15], [-0.316, 1.21, 0.068, 0.36], [0.316, 1.21, 0.068, 0.36]]) {
    add(board(w + 0.028, h + 0.028, 0.02, { r: 0.008 }), M.chrome, x, y, 0.004, panel);
    add(board(w, h, 0.022, { r: 0.006 }), flashMat, x, y, 0.008, panel, false);
    const n = w > h ? 3 : 2; for (let i = 1; i < n + 1; i++) { const v = i / (n + 1) - 0.5; add(w > h ? new THREE.BoxGeometry(0.004, h, 0.004) : new THREE.BoxGeometry(w, 0.004, 0.004), M.chrome, x + (w > h ? v * w : 0), y + (w > h ? 0 : v * h), 0.02, panel, false); }
  }
  const metalPlate = (t, w, h, x, y, z = 0.003) => add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, metalness: 0.55, roughness: 0.4 }), x, y, z, panel, false);
  const arrowPlate = (dir, label) => {
    const t = tex.canvasTexture(360, 120, (c, w, h) => {
      c.translate(w / 2, h / 2); c.scale(dir, 1); c.fillStyle = '#c9a45a'; c.beginPath(); c.moveTo(178, 0); c.lineTo(112, -58); c.lineTo(112, -40); c.lineTo(-178, -40); c.lineTo(-178, 40); c.lineTo(112, 40); c.lineTo(112, 58); c.fill();
      c.scale(dir, 1); tex.text(c, label, -dir * 24, 3, { font: '56px "League Gothic"', fill: '#231a14', spacing: 4, max: 260 });
    });
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, metalness: 0.5, roughness: 0.4 });
  };
  // eye-level arrows, let into the sides of the frame
  const tri = new THREE.Shape(); tri.moveTo(-0.0095, 0.012); tri.lineTo(-0.0095, -0.012); tri.lineTo(0.0115, 0); tri.closePath();
  for (const s of [-1, 1]) { const t = add(new THREE.ShapeGeometry(tri), new THREE.MeshBasicMaterial({ color: 0xe8c98a }), s * (GLASS.w / 2 + fw / 2), GLASS.y + 0.03, 0.0322, panel, false); if (s > 0) t.rotation.z = Math.PI; }
  add(new THREE.PlaneGeometry(0.2, 0.0667), arrowPlate(-1, 'PHOTOS OUTSIDE'), -0.25, 0.825, 0.003, panel, false);

  // countdown lamps
  const bar = add(board(0.3, 0.05, 0.016, { r: 0.008 }), M.chromeDark, 0, 0.985, 0.005, panel);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.MeshStandardMaterial({ color: 0x4a120c, emissive: 0xff3a1c, emissiveIntensity: 0, roughness: 0.25 });
    const b = add(new THREE.SphereGeometry(0.014, 24, 16), m, -0.105 + i * 0.07, 0.985, 0.014, panel, false); b.scale.z = 0.7;
    add(new THREE.TorusGeometry(0.0165, 0.004, 10, 32), M.chrome, -0.105 + i * 0.07, 0.985, 0.014, panel, false);
    api.lamps.push(m);
  }

  // coin mechanism
  const coinBox = new THREE.Group(); coinBox.position.set(0.235, 0.86, 0.004); panel.add(coinBox); api.coinBox = coinBox;
  add(board(0.15, 0.2, 0.024, { r: 0.012 }), M.chromeDark, 0, 0, 0.006, coinBox);
  add(board(0.05, 0.075, 0.02, { r: 0.008 }), M.chrome, -0.03, 0.04, 0.018, coinBox);
  add(new THREE.BoxGeometry(0.005, 0.04, 0.004), M.void, -0.03, 0.045, 0.028, coinBox, false);
  const btn = add(new THREE.CylinderGeometry(0.021, 0.023, 0.016, 40), M.buttonRed, 0.037, 0.04, 0.026, coinBox); btn.rotation.x = Math.PI / 2; api.startButton = btn;
  const ring = add(new THREE.TorusGeometry(0.026, 0.005, 12, 40), M.chrome, 0.037, 0.04, 0.02, coinBox);
  add(new THREE.PlaneGeometry(0.12, 0.034), new THREE.MeshStandardMaterial({ map: tex.plate(480, 136, [{ t: 'FREE PLAY', y: 72, f: '92px "League Gothic"', s: 8, c: '#f4ead2' }], { bg: '#8f1d22', fg: '#f4ead2' }), roughness: 0.4 }), 0, -0.03, 0.0195, coinBox, false);
  add(board(0.06, 0.035, 0.012, { r: 0.006 }), M.void, 0, -0.075, 0.016, coinBox);
  const coin = add(new THREE.CylinderGeometry(0.0165, 0.0165, 0.003, 40), M.brass, 0, 0, 0, coinBox); coin.visible = false; api.coin = coin;

  metalPlate(tex.instructions(), 0.2, 0.271, 0.0, 0.8);
  metalPlate(tex.plate(420, 420, [{ t: 'QUIET', y: 130, f: '110px "League Gothic"', s: 6 }, { t: 'PLEASE', y: 228, f: '92px "League Gothic"', s: 6 }, { t: 'lens at work', y: 322, f: '64px Yellowtail', c: '#8f1d22' }], { bg: '#eddcb4' }), 0.09, 0.09, -0.25, 0.935);
  for (const [x, y] of [[-0.36, 1.85], [0.36, 1.85], [-0.36, 0.2], [0.36, 0.2], [-0.36, 1.03], [0.36, 1.03]]) { const s = add(new THREE.SphereGeometry(0.007, 14, 10), M.chrome, x, y, 0.001, panel, false); s.scale.z = 0.5; }

  /* ---- stool ------------------------------------------------------- */
  const stool = new THREE.Group(); stool.position.set(0.6, 0.1, 0); g.add(stool); api.stool = stool;
  const prof = [[0, 0], [0.13, 0], [0.13, 0.012], [0.05, 0.03], [0.026, 0.05], [0.026, 0.1]].map((p) => new THREE.Vector2(...p));
  add(new THREE.LatheGeometry(prof, 48), M.chrome, 0, 0, 0, stool);
  const screw = add(new THREE.CylinderGeometry(0.017, 0.017, 0.34, 24), M.chromeDark, 0, 0.24, 0, stool);
  const pts = []; for (let i = 0; i <= 320; i++) { const a = i * 0.35; pts.push(new THREE.Vector3(Math.cos(a) * 0.018, 0.1 + i * 0.00092, Math.sin(a) * 0.018)); }
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 420, 0.0026, 4), M.chrome, 0, 0, 0, stool);
  const seat = new THREE.Group(); seat.position.y = 0.4; stool.add(seat); api.seat = seat;
  add(new THREE.LatheGeometry([[0, 0], [0.14, 0], [0.168, 0.006], [0.172, 0.014], [0.168, 0.022]].map((p) => new THREE.Vector2(...p)), 56), M.chrome, 0, 0, 0, seat);
  add(new THREE.LatheGeometry([[0.168, 0.02], [0.176, 0.034], [0.172, 0.052], [0.15, 0.066], [0.08, 0.073], [0, 0.074]].map((p) => new THREE.Vector2(...p)), 56), M.vinyl, 0, 0, 0, seat);

  /* ---- curtain ----------------------------------------------------- */
  const rod = add(new THREE.CylinderGeometry(0.011, 0.011, 1.0, 20), M.chrome, 0.28, 1.815, R - 0.055); rod.rotation.z = Math.PI / 2;
  api.curtain = makeCurtain(M.velvet, { right: 0.765, width: 0.975, top: 1.808, bottom: 0.4, folds: 11 });
  api.curtain.mesh.position.z = R - 0.055; g.add(api.curtain.mesh);
  // backdrop behind the sitter
  const back = makeCurtain(M.backdropCloth, { right: 0.36, width: 0.72, top: 1.86, bottom: 0.14, folds: 9 });
  back.set(0.0, 0); back.mesh.rotation.y = -Math.PI / 2; back.mesh.position.set(1.02, 0, 0); g.add(back.mesh);

  return api;
}

/** Pleated cloth on a rod. set(open, sway): open 0 = drawn across, 1 = bunched to the right. */
function makeCurtain(mat, { right, width, top, bottom, folds }) {
  const nx = 154, ny = 12;
  const geo = new THREE.PlaneGeometry(1, 1, nx, ny);
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  const p = geo.attributes.position, uv = geo.attributes.uv;
  const jit = Array.from({ length: folds + 2 }, (_, i) => Math.sin(i * 12.9898) * 0.5);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width * 2.2, (1 - uv.getY(i)) * (top - bottom));
  const api = {
    mesh, open: -1,
    set(open, sway = 0) {
      api.open = open;
      const w = width * (1 - open * 0.83), amp = 0.017 + open * 0.02;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const k = j * (nx + 1) + i, s = i / nx, v = j / ny; // v: 0 top, 1 hem
        const f = (s + Math.sin(s * 9.4) * 0.018 * s * (1 - s) * 4) * folds, a = f * Math.PI * 2, fi = Math.floor(f);
        const loose = 0.45 + v * 0.75;
        const wob = (jit[fi] * (1 - (f - fi)) + jit[fi + 1] * (f - fi)) * 0.3;
        const own = 0.72 + 0.5 * Math.abs(Math.sin(fi * 4.7 + 1)); const lag = sway * v * v * 0.09;
        p.setXYZ(k,
          right - w * (1 - s) + Math.sin(a * 2) * 0.004 * loose + wob * 0.02 * v + lag * (1 - s),
          top - v * (top - bottom) - Math.cos(a) * 0.004 * v,
          Math.sin(a + v * wob * 2.2) * amp * loose * own + Math.sin(a * 0.5 + 1) * 0.006 * v + sway * 0.05 * v * Math.sin(s * 5));
        
      }
      p.needsUpdate = true; geo.computeVertexNormals();
    },
  };
  api.set(0);
  return api;
}
