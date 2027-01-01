import * as THREE from 'three';
import { board, plane } from './geo.js';

export const DESK_Y = -6;

/** A worktop seen from above. The strip itself is laid over it as real page content. */
export function buildDesk(M) {
  const g = new THREE.Group(); g.position.y = DESK_Y;
  const add = (geo, mat, x, y, z, p = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
  for (let i = -4; i <= 4; i++) add(board(3.2, 0.03, 0.198, { r: 0.004, grain: 'x', seed: i * 1.7 }), M.woodDesk, 0, -0.015, i * 0.2);
  const props = new THREE.Group(); g.add(props);
  // pocket change
  [[-0.6, -0.27, 0], [-0.55, -0.245, 0], [-0.585, -0.255, 1], [-0.64, -0.2, 0], [-0.53, -0.19, 0]].forEach(([x, z, k], i) => { const c = add(new THREE.CylinderGeometry(0.017, 0.017, 0.0028, 48), i % 2 ? M.brass : M.chromeDark, x, 0.0016 + k * 0.003, z, props); c.rotation.y = i; const r = add(new THREE.TorusGeometry(0.0155, 0.0009, 8, 48), i % 2 ? M.brass : M.chromeDark, x, 0.003 + k * 0.003, z, props); r.rotation.x = Math.PI / 2; });
  // loupe
  const l = new THREE.Group(); l.position.set(-0.6, 0, 0.24); props.add(l);
  const ring = add(new THREE.TorusGeometry(0.05, 0.006, 16, 60), M.brass, 0, 0.012, 0, l); ring.rotation.x = Math.PI / 2;
  const len = add(new THREE.SphereGeometry(0.05, 40, 16, 0, 7, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.16, clearcoat: 1, envMapIntensity: 2 }), 0, 0.01, 0, l); len.scale.y = 0.25; len.castShadow = false;
  const hd = add(new THREE.CylinderGeometry(0.009, 0.0115, 0.13, 24), M.black, -0.085, 0.012, 0.085, l); hd.rotation.set(Math.PI / 2, 0, Math.PI / 4 * -1 + 0.0, 'YXZ'); hd.rotation.y = -Math.PI / 4; hd.rotation.z = 0;
  return { group: g };
}
