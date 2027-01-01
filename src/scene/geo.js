import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Booth footprint: a stadium, flat front and back with a bullnose at each end. */
export const L = 0.85;   // half length of the straight part
export const R = 0.4;    // end radius = half depth

/** Arc round one end, from the front face to the back. side: -1 left, 1 right */
export function endPath(side, a0 = 0, a1 = Math.PI, n = 40, lead = 0) {
  const pts = [];
  if (lead) pts.push({ x: side * (L - lead), z: R, nx: 0, nz: 1 });
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push({ x: side * (L + R * Math.sin(a)), z: R * Math.cos(a), nx: side * Math.sin(a), nz: Math.cos(a) });
  }
  return pts;
}

export function stadiumPath() {
  const left = endPath(-1), right = endPath(1).reverse();
  return [{ x: L, z: R, nx: 0, nz: 1 }, ...left, ...right];
}

/** Rounded band section: sits proud of the wall by `t`, from y0 to y1. */
export function bandProfile(t, y0, y1, r = 0.012, inset = 0) {
  const p = [{ o: -inset, y: y0, no: 0, ny: -1 }];
  const arc = (cx, cy, from) => { for (let i = 0; i <= 5; i++) { const a = from + (i / 5) * (Math.PI / 2); p.push({ o: cx + r * Math.cos(a), y: cy + r * Math.sin(a), no: Math.cos(a), ny: Math.sin(a) }); } };
  arc(t - r, y0 + r, -Math.PI / 2);
  arc(t - r, y1 - r, 0);
  p.push({ o: -inset, y: y1, no: 0, ny: 1 });
  return p;
}

export const wallProfile = (o, y0, y1) => [{ o, y: y0, no: 1, ny: 0 }, { o, y: y1, no: 1, ny: 0 }];

/** Sweep a section along a path. uv: 'grainV' (boards), 'grainU' (bands) or 'unit' (printed sheet). */
export function sweep(path, prof, uv = 'grainU', { flipU = false, inward = false } = {}) {
  const P = [], N = [], U = [], I = [];
  const us = [0], vs = [0];
  for (let i = 1; i < path.length; i++) us.push(us[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
  for (let j = 1; j < prof.length; j++) vs.push(vs[j - 1] + Math.hypot(prof[j].o - prof[j - 1].o, prof[j].y - prof[j - 1].y));
  const ul = us.at(-1), vl = vs.at(-1), m = prof.length, s = inward ? -1 : 1;
  path.forEach((p, i) => prof.forEach((q, j) => {
    P.push(p.x + p.nx * q.o, q.y, p.z + p.nz * q.o);
    N.push(s * p.nx * q.no, s * q.ny, s * p.nz * q.no);
    if (uv === 'unit') U.push(flipU ? 1 - us[i] / ul : us[i] / ul, vs[j] / vl);
    else if (uv === 'grainV') U.push(us[i], vs[j]);
    else U.push(vs[j] + 0.17, us[i]);
  }));
  const v = (k) => new THREE.Vector3(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
  const nrm = (k) => new THREE.Vector3(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]);
  for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + m, c = a + 1, d = b + 1;
    const f = new THREE.Vector3().crossVectors(v(b).sub(v(a)), v(d).sub(v(a)));
    if (f.dot(nrm(a).add(nrm(d))) > 0) I.push(a, b, d, a, d, c); else I.push(a, d, b, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}

/** Board with eased edges. UVs are in metres with the grain along `grain` ('x' | 'y' | 'z'). */
export function board(w, h, d, { r = 0.006, grain = 'y', seed = 0 } = {}) {
  const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const c = { x: p.getX(i), y: p.getY(i), z: p.getZ(i) };
    const an = { x: Math.abs(n.getX(i)), y: Math.abs(n.getY(i)), z: Math.abs(n.getZ(i)) };
    const face = an.x > an.y && an.x > an.z ? 'x' : an.y > an.z ? 'y' : 'z';
    const rest = ['x', 'y', 'z'].filter((k) => k !== face);
    const along = rest.includes(grain) ? grain : rest[1];
    const across = rest.find((k) => k !== along);
    u.setXY(i, c[across] + 0.31 + seed * 0.37, c[along] + seed * 0.61);
  }
  return g;
}

/** Plain box with metre UVs, for tiled or enamelled surfaces. */
export function plane(w, h, tile = 1) {
  const g = new THREE.PlaneGeometry(w, h);
  const u = g.attributes.uv;
  for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * w) / tile, (u.getY(i) * h) / tile);
  return g;
}
