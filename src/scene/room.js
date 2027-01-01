import * as THREE from 'three';
import { board, plane } from './geo.js';
import * as tex from './textures.js';

export const WALL_Z = -0.72;

export function buildRoom(M) {
  const g = new THREE.Group(); const api = { group: g };
  const add = (geo, mat, x, y, z, parent = g, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m; };
  const W = 16;
  const floor = add(plane(W, 11, 1.5), M.terrazzo, 0, 0, 4.2, g, false); floor.rotation.x = -Math.PI / 2;
  // wall: glazed tile, dark dado, skirting
  add(plane(W, 3.0, 1.2), M.tile, 0, 2.55, WALL_Z, g, false);
  add(plane(W, 0.9, 1.2), M.tileDark, 0, 0.6, WALL_Z + 0.006, g, false);
  add(board(W, 0.045, 0.035, { r: 0.012, grain: 'x' }), M.tileTrim, 0, 1.065, WALL_Z + 0.014);
  add(board(W, 0.15, 0.04, { r: 0.012, grain: 'x' }), M.tileTrim, 0, 0.075, WALL_Z + 0.02);

  // contact shadow under the booth
  const sh = new THREE.MeshBasicMaterial({ map: tex.softShadow(), transparent: true, depthWrite: false, opacity: 0.85 });
  const c = add(new THREE.PlaneGeometry(3.3, 1.65), sh, 0, 0.004, 0, g, false); c.rotation.x = -Math.PI / 2;
  const wsh = add(new THREE.PlaneGeometry(3.5, 3.1), sh.clone(), 0.05, 1.1, WALL_Z + 0.03, g, false); wsh.material.opacity = 0.6;

  // framed poster
  const p = new THREE.Group(); p.position.set(-2.02, 1.72, WALL_Z + 0.03); g.add(p);
  add(board(0.62, 0.85, 0.03, { r: 0.008 }), M.black, 0, 0, 0, p);
  add(new THREE.PlaneGeometry(0.57, 0.798), new THREE.MeshPhysicalMaterial({ map: tex.poster(), roughness: 0.6, clearcoat: 0.8, clearcoatRoughness: 0.08 }), 0, 0, 0.0165, p, false);

  // working clock
  const k = new THREE.Group(); k.position.set(1.78, 2.5, WALL_Z + 0.02); g.add(k);
  const rim = add(new THREE.CylinderGeometry(0.2, 0.205, 0.06, 64), M.brass, 0, 0, 0.02, k); rim.rotation.x = Math.PI / 2;
  add(new THREE.CircleGeometry(0.182, 64), new THREE.MeshStandardMaterial({ map: tex.clockFace(), roughness: 0.5 }), 0, 0, 0.0515, k, false);
  const hand = (w, h, z, mat = M.black) => { const q = new THREE.Group(); q.position.z = z; add(new THREE.BoxGeometry(w, h, 0.003), mat, 0, h / 2 - 0.02, 0, q); k.add(q); return q; };
  api.hands = { h: hand(0.011, 0.11, 0.056), m: hand(0.008, 0.16, 0.06) };
  api.tick = () => { const d = new Date(), m = d.getMinutes(), h = (d.getHours() % 12) + m / 60; api.hands.m.rotation.z = (-m * Math.PI) / 30; api.hands.h.rotation.z = (-h * Math.PI) / 6; };
  api.tick();

  // slatted waiting bench by the wall
  const b = new THREE.Group(); b.position.set(2.45, 0, WALL_Z + 0.3); g.add(b);
  for (let i = 0; i < 5; i++) add(board(1.5, 0.025, 0.066, { r: 0.008, grain: 'x', seed: i }), M.wood, 0, 0.45, -0.15 + i * 0.076, b);
  for (const x of [-0.6, 0.6]) { add(board(0.035, 0.03, 0.4, { r: 0.006 }), M.black, x, 0.42, 0, b); for (const z of [-0.16, 0.16]) add(board(0.035, 0.42, 0.035, { r: 0.006 }), M.black, x, 0.21, z, b); }

  // opal pendant lamps
  api.globes = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffdca6, emissiveIntensity: 1.5, roughness: 0.3 });
  for (const x of [-2.9, 1.7, 5.2]) {
    const l = new THREE.Group(); l.position.set(x, 3.12, 0.55); g.add(l);
    add(new THREE.SphereGeometry(0.17, 40, 28), api.globes, 0, 0, 0, l, false);
    add(new THREE.CylinderGeometry(0.06, 0.085, 0.08, 32), M.brass, 0, 0.17, 0, l); add(new THREE.CylinderGeometry(0.009, 0.009, 1.4, 12), M.brass, 0, 0.9, 0, l);
  }
  return api;
}
