import * as THREE from 'three';
import { board } from './geo.js';
import * as tex from './textures.js';

export const TANKS = ['DEVELOP', 'STOP', 'BLEACH', 'CLEAR', 'TONE', 'WASH'];

/** The works behind the service door: paper reel, camera, gears and the dip-and-dunk tanks. */
export function buildMachine(M, parent) {
  const g = new THREE.Group(); g.position.set(-0.535, 0, 0); parent.add(g);
  const api = { group: g };
  const add = (geo, mat, x = 0, y = 0, z = 0, p = g, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; p.add(m); return m; };
  const cyl = (r, h, mat, x, y, z, axis = 'y', p = g, n = 40) => { const m = add(new THREE.CylinderGeometry(r, r, h, n), mat, x, y, z, p); if (axis === 'z') m.rotation.x = Math.PI / 2; if (axis === 'x') m.rotation.z = Math.PI / 2; return m; };
  const steel = new THREE.MeshStandardMaterial({ color: 0xa3a196, metalness: 0.7, roughness: 0.4, envMapIntensity: 2.2 });

  add(new THREE.BoxGeometry(0.56, 1.76, 0.01), steel, 0, 1.0, -0.34);
  add(board(0.54, 0.02, 0.6, { r: 0.005 }), steel, 0, 1.17, -0.03);

  /* paper reel */
  const reel = new THREE.Group(); reel.position.set(-0.13, 1.47, 0.08); g.add(reel); api.reel = reel;
  cyl(0.098, 0.05, new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.8 }), 0, 0, 0, 'z', reel, 64);
  for (const z of [-0.032, 0.032]) {
    const s = new THREE.Shape(); s.absarc(0, 0, 0.118, 0, Math.PI * 2);
    for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5, h = new THREE.Path(); h.absarc(Math.cos(a) * 0.068, Math.sin(a) * 0.068, 0.026, 0, Math.PI * 2, true); s.holes.push(h); }
    const hub = new THREE.Path(); hub.absarc(0, 0, 0.013, 0, Math.PI * 2, true); s.holes.push(hub);
    add(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, curveSegments: 40 }), M.chromeDark, 0, 0, z - 0.002, reel);
  }
  cyl(0.02, 0.1, M.brass, 0, 0, 0.01, 'z', reel);

  /* camera: bellows, brass barrel, facing the sitter */
  const cam = new THREE.Group(); cam.position.set(0.1, 1.45, 0.06); g.add(cam);
  add(board(0.1, 0.16, 0.16, { r: 0.008 }), M.woodRed, -0.02, 0, 0, cam);
  for (let i = 0; i < 6; i++) add(board(0.01, 0.13 - i * 0.008, 0.13 - i * 0.008, { r: 0.004 }), M.black, 0.04 + i * 0.011, 0, 0, cam);
  cyl(0.04, 0.05, M.brass, 0.125, 0, 0, 'x', cam); cyl(0.045, 0.01, M.brass, 0.148, 0, 0, 'x', cam);
  // paper leader from reel to camera
  const curve = new THREE.CatmullRomCurve3([[-0.13, 1.567, 0.08], [-0.05, 1.585, 0.08], [0.02, 1.57, 0.07], [0.07, 1.53, 0.06]].map((v) => new THREE.Vector3(...v)));
  const ribbon = new THREE.PlaneGeometry(1, 0.044, 24, 1); const rp = ribbon.attributes.position;
  for (let i = 0; i < rp.count; i++) { const q = curve.getPoint(rp.getX(i) + 0.5); rp.setXYZ(i, q.x, q.y, q.z + rp.getY(i)); } ribbon.computeVertexNormals();
  add(ribbon, new THREE.MeshStandardMaterial({ color: 0xf0e6cc, roughness: 0.7, side: THREE.DoubleSide }));

  /* gear train */
  api.gears = [];
  const gear = (r, teeth, x, y, z, mat, dir) => {
    const s = new THREE.Shape(); const n = teeth * 4;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, rr = i % 4 < 2 ? r : r - 0.008; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
    for (let i = 0; i < 4; i++) { const h = new THREE.Path(), a = (i * Math.PI) / 2; h.absarc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.22, 0, 7, true); s.holes.push(h); }
    const m = add(new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1 }), mat, x, y, z); m.userData.v = dir / r; api.gears.push(m);
    cyl(0.008, 0.035, M.chrome, x, y, z + 0.01, 'z'); return m;
  };
  gear(0.062, 24, -0.155, 1.27, 0.12, M.brass, 1); gear(0.038, 15, -0.06, 1.27, 0.12, M.chromeDark, -1); gear(0.05, 20, 0.022, 1.245, 0.12, M.brass, 1);
  cyl(0.045, 0.1, M.black, 0.14, 1.235, 0.08, 'x');

  /* tanks on a turntable */
  const ring = new THREE.Group(); ring.position.set(0, 0.34, 0); g.add(ring); api.ring = ring;
  cyl(0.245, 0.02, steel, 0, -0.02, 0, 'y', ring, 64);
  const liquid = [0x7a2b12, 0x8a7a3a, 0x8a3a12, 0x8f8a6a, 0x5d3a1a, 0x3a5458];
  TANKS.forEach((name, i) => {
    const a = (i * Math.PI) / 3, t = new THREE.Group(); t.position.set(Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17); t.rotation.y = a; ring.add(t);
    for (const s of [-1, 1]) { add(board(0.006, 0.3, 0.07, { r: 0.002 }), steel, s * 0.053, 0.14, 0, t); add(board(0.11, 0.3, 0.006, { r: 0.002 }), steel, 0, 0.14, s * 0.034, t); }
    const liq = add(new THREE.PlaneGeometry(0.1, 0.062), new THREE.MeshPhysicalMaterial({ color: liquid[i], roughness: 0.05, clearcoat: 1 }), 0, 0.262, 0, t, false); liq.rotation.x = -Math.PI / 2;
    const p = add(new THREE.PlaneGeometry(0.092, 0.03), new THREE.MeshStandardMaterial({ map: tex.plate(368, 120, [{ t: name, y: 64, f: '84px "League Gothic"', s: 6, c: '#231a14' }], { bg: '#f0e2c0' }), roughness: 0.5 }), 0, 0.21, 0.0385, t, false); p.castShadow = false;
  });

  /* transport arm */
  cyl(0.013, 1.0, M.chrome, 0, 0.74, 0);
  const arm = new THREE.Group(); arm.position.y = 0.93; g.add(arm); api.arm = arm;
  cyl(0.032, 0.035, M.brass, 0, 0, 0, 'y', arm);
  const blank = new THREE.MeshStandardMaterial({ color: 0xcdbf9d, roughness: 0.5, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3, h = new THREE.Group(); h.rotation.y = a; arm.add(h);
    add(board(0.012, 0.012, 0.17, { r: 0.003 }), M.chromeDark, 0, 0, 0.085, h);
    add(board(0.03, 0.016, 0.012, { r: 0.003 }), M.brass, 0, -0.008, 0.17, h);
    if (i === 0) {
      const sm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, clearcoat: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0 });
      const st = add(new THREE.PlaneGeometry(0.0767, 0.23), sm, 0, -0.128, 0.17, h); api.strip = st;
      const veil = new THREE.MeshPhysicalMaterial({ color: 0xe8d3b4, transparent: true, roughness: 0.25, clearcoat: 0.8 }); api.veil = veil;
      add(new THREE.PlaneGeometry(0.0767, 0.23), veil, 0, -0.128, 0.1708, h, false);
    } else if (i % 2 === 0) add(new THREE.PlaneGeometry(0.045, 0.21), blank, 0, -0.118, 0.17, h);
  }

  /* hoses, safelight */
  const hose = (pts, r, mat) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), 50, r, 10), mat);
  hose([[0.24, 1.15, -0.2], [0.22, 0.9, -0.24], [0.25, 0.6, -0.26], [0.18, 0.2, -0.24]], 0.011, M.black);
  hose([[-0.24, 1.15, -0.2], [-0.25, 0.95, -0.27], [-0.2, 0.6, -0.28], [-0.24, 0.2, -0.2]], 0.008, M.vinyl);
  hose([[0.05, 1.3, 0.02], [0.13, 1.34, 0.1], [0.2, 1.3, 0.06], [0.2, 1.25, 0.06]], 0.005, M.buttonRed);
  add(board(0.4, 0.06, 0.2, { r: 0.01 }), M.black, 0, 0.17, 0.05);
  const bulb = new THREE.MeshStandardMaterial({ color: 0x5a0c06, emissive: 0xff2a10, emissiveIntensity: 0.3, roughness: 0.3 }); api.bulb = bulb;
  const b = add(new THREE.SphereGeometry(0.032, 28, 20), bulb, 0.02, 1.76, 0.14, g, false); b.scale.y = 1.15; cyl(0.026, 0.05, M.brass, 0.02, 1.81, 0.14);
  const red = new THREE.PointLight(0xff3214, 0, 1.9, 1.3); red.position.set(0.0, 1.66, 0.3); g.add(red); api.red = red;
  const work = new THREE.PointLight(0xffd9a0, 0, 1.4, 1.5); work.position.set(0.02, 0.98, 0.52); g.add(work); api.work = work;
  return api;
}
