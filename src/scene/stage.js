import * as THREE from 'three';
import gsap from 'gsap/gsap-core.js';
import { createBaker } from './textures.js';
import { loadFonts, bitmap } from '../lib/offthread.js';
import { buildBooth, GLASS, PANEL_X, CASE } from './booth.js';
import { buildRoom, WALL_Z } from './room.js';
import { buildMachine, TANKS } from './machine.js';
import { buildDesk, DESK_Y } from './desk.js';

const FRONT = 0.4;              // z of the booth's front face
const MAX_PIXELS = 2.9e6;

/**
 * The whole 3D booth. It never touches the page, so it can run in a worker.
 * Nothing is drawn unless something changed: see invalidate() and tick().
 */
export async function createStage(canvas, { w, h, dpr, low, calm: still, samples, emit }) {
  const calm = () => still, play = (n) => emit('sound', n), motor = (v) => emit('motor', v);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.localClippingEnabled = true;
  await loadFonts();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d0b09);
  scene.environment = makeEnv(renderer);
  scene.environmentIntensity = 0.34;
  const M = makeMaterials(createBaker(renderer), low ? 512 : 1024);

  const room = buildRoom(M); scene.add(room.group);
  const booth = await buildBooth(M, { samples }); scene.add(booth.group);
  const machine = buildMachine(M, booth.group);
  const desk = buildDesk(M); scene.add(desk.group); desk.group.visible = false;

  /* ---- lights ------------------------------------------------------ */
  const spot = (color, i, pos, to, angle, pen, shadow) => {
    const l = new THREE.SpotLight(color, i, 14, angle, pen, 1.7); l.position.set(...pos); l.target.position.set(...to);
    if (shadow) { l.castShadow = true; l.shadow.mapSize.set(low ? 1024 : 1536, low ? 1024 : 1536); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.012; l.shadow.radius = 5; l.shadow.camera.near = 0.5; l.shadow.camera.far = 9; }
    scene.add(l, l.target); return l;
  };
  const key = spot(0xffe0b8, 50, [-2.9, 3.5, 3.4], [-0.2, 0.9, 0], 0.62, 0.8, true);
  const fill = spot(0xcfe0e6, 12, [4.4, 3.0, 4.2], [0.9, 1.0, 0], 0.7, 1, false);
  const wash = spot(0xffdcb0, 15, [1.9, 3.1, 1.5], [2.4, 1.1, WALL_Z], 0.75, 1, false);
  const wash2 = spot(0xffdcb0, 9, [-2.9, 3.1, 1.2], [-2.3, 1.2, WALL_Z], 0.75, 1, false);
  const signGlow = new THREE.PointLight(0xffd9a0, 0.9, 3, 1.8); signGlow.position.set(0, 2.35, 0.55); scene.add(signGlow);
  const cabin = new THREE.PointLight(0xffe6c4, 1.15, 2.6, 1.6); cabin.position.set(0.15, 1.72, -0.02); scene.add(cabin);
  const spill = spot(0xffd6a0, 7, [0.25, 1.75, 0.0], [0.25, 0, 1.0], 0.72, 0.7, true); spill.shadow.mapSize.set(512, 512); spill.shadow.camera.near = 0.1;
  const flashLight = new THREE.PointLight(0xffffff, 0, 5, 1.2); flashLight.position.set(0.0, 1.35, 0); scene.add(flashLight);

  const deskLight = spot(0xffe2b8, 0, [-1.0, DESK_Y + 1.9, -0.9], [0, DESK_Y, 0], 0.75, 0.9, true); deskLight.shadow.camera.near = 0.3;
  const base = new Map([key, fill, wash, wash2, signGlow, cabin, spill].map((l) => [l, l.intensity]));
  const env0 = scene.environmentIntensity;
  const mood = { hall: 1, cabin: 1, red: 0, desk: 0 };
  function applyMood() {
    for (const [l, v] of base) l.intensity = v * (l === cabin || l === spill ? mood.cabin : mood.hall);
    scene.environmentIntensity = env0 * (0.3 + 0.7 * Math.max(mood.hall, mood.desk));
    machine.red.intensity = 2.6 * mood.red; machine.work.intensity = 0.55 * mood.red; machine.bulb.emissiveIntensity = 0.3 + mood.red * 3;
    deskLight.intensity = 15 * mood.desk;
  }

  /* ---- camera rig --------------------------------------------------- */
  const camera = new THREE.PerspectiveCamera(35, 1, 0.03, 40);
  const rig = { px: 0, py: 1.5, pz: 5, lx: 0, ly: 1.2, lz: 0, vis: 1, sx: 0, sy: 0 };
  let vw = w, vh = h, mode = 'lobby';
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const sway = { k: 1 };

  // A pose is a position, a target, a vertical fov and a screen shift (fraction of the view).
  const portrait = () => vw / vh < 0.85;
  const poses = {
    lobby: () => portrait()
      ? { p: [-1.75, 1.5, 5.0], l: [-0.1, 1.15, 0], f: 46, s: [0, 0.1] }
      : { p: [-1.75, 1.5, 4.5], l: [0.1, 1.24, 0], f: 36, s: [0.12, 0] },
    door: () => ({ p: [0.3, 1.4, 1.45], l: [0.22, 1.25, -0.2], f: portrait() ? 62 : 48, s: [0, 0] }),
    studio: () => seated(0.86, 1.13, true),
    shoot: () => seated(0.58, GLASS.y - 0.03),
    machine: () => ({ p: [-0.48, 1.0, portrait() ? 2.1 : 2.15], l: [-0.535, portrait() ? 0.98 : 1.0, 0], f: portrait() ? 46 : 41, s: portrait() ? [0, 0.08] : [0.12, 0] }),
    chute: () => ({ p: [-0.43, 0.8, portrait() ? 1.3 : 1.22], l: [-0.535, 0.68, FRONT], f: portrait() ? 44 : 38, s: portrait() ? [0, 0.045] : [0.1, 0] }),
    desk: () => ({ p: [0, DESK_Y + 1.3, 0.05], l: [0, DESK_Y, 0], f: 36, s: [0, 0] }),
    // close enough that the cork fills the screen
    wall: () => { const a = vw / vh, H = Math.min(CASE.h * 0.97, (CASE.w * 0.97) / a); return { p: [CASE.x, CASE.y, CASE.z + H / 2 / Math.tan(Math.PI / 12)], l: [CASE.x, CASE.y, CASE.z], f: 30, s: [0, 0] }; },
  };
  function seated(visH, y, controls) {
    if (portrait()) {   // the glass fills the width, high enough to clear the controls
      const h = Math.max((GLASS.w + 0.1) / (vw / vh), 0.7), d = h / 2 / Math.tan((58 * Math.PI) / 360);
      return { p: [PANEL_X + d, GLASS.y, 0], l: [PANEL_X, GLASS.y, 0], f: 58, s: [0, 0.2] };
    }
    // on wide screens the booth panel sits centred in the space left of the controls
    const side = controls && vw > 760 ? Math.min(500, vw * 0.48) : 0, h = Math.max(visH, (0.75 * vh) / (vw - side)), d = h / 2 / Math.tan((46 * Math.PI) / 360);
    return { p: [PANEL_X + d, y, 0], l: [PANEL_X, y, 0], f: 46, s: [controls ? -side / 2 / vw : -0.05, 0] };
  }
  const flat = (o) => ({ px: o.p[0], py: o.p[1], pz: o.p[2], lx: o.l[0], ly: o.l[1], lz: o.l[2], f: o.f, sx: o.s[0], sy: o.s[1] });
  const snap = (name) => { Object.assign(rig, flat(poses[name]())); mode = name; };

  function applyRig() {
    pointer.x += (pointer.tx - pointer.x) * 0.07; pointer.y += (pointer.ty - pointer.y) * 0.07;
    const k = sway.k;
    camera.position.set(rig.px + pointer.x * 0.28 * k, rig.py - pointer.y * 0.12 * k, rig.pz);
    camera.lookAt(rig.lx, rig.ly, rig.lz);
    camera.fov = rig.f; camera.aspect = vw / vh;
    camera.setViewOffset(vw, vh, -rig.sx * vw, -rig.sy * vh * -1, vw, vh);
    camera.updateProjectionMatrix();
  }

  /* ---- size ---------------------------------------------------------- */
  let scale = 1;   // drops below 1 if this machine can't keep up
  function fit() {
    const r = Math.min(dpr, 1.5, Math.sqrt(MAX_PIXELS / (vw * vh))) * scale;
    renderer.setPixelRatio(r); renderer.setSize(vw, vh, false);
  }
  function resize(nw, nh, nd) {
    if (nw === vw && nh === vh && nd === dpr) return;
    vw = nw; vh = nh; dpr = nd; fit();
    if (!tl) snap(mode);
    invalidate();
  }

  /* ---- loop: runs only while something is moving ---------------------- */
  const cloth = { open: 0.3, sway: 0 };
  const last = { open: -1, sway: -1 };
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame.bind(globalThis) : (f) => setTimeout(() => f(performance.now()), 16);
  let dirty = true, queued = false, disposed = false, shadowsDue = true, drawn = 0, lastDraw = 0, lastTick = 0, slow = 0, steady = 0;
  function invalidate() { dirty = true; if (!queued && !disposed) { queued = true; raf(tick); } }
  const drifting = () => sway.k > 0.01 && Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.004;
  // Anything unfinished counts, including what was created a moment ago and hasn't had its first tick.
  // (isActive() is false until then, which used to put the loop to sleep with the animation still to run.)
  const animating = () => tl !== null || gsap.globalTimeline.getChildren(false, true, true).some((t) => !t.paused() && t.totalProgress() < 1);

  function tick(now) {
    queued = false;
    if (disposed) return;
    const busy = animating() || drifting();
    // never draw faster than 60 a second, even on a 120 Hz screen
    if (now - lastDraw < 14 && (busy || dirty)) { queued = true; raf(tick); return; }
    if (busy || dirty) {
      dirty = false; draw();
      const dt = now - lastTick;
      if (busy && lastTick && dt < 250) { steady++; if (dt > 25) slow++; if (steady === 30) { if (slow > 12 && scale > 0.55) { scale *= 0.8; fit(); } steady = slow = 0; } }
      lastDraw = lastTick = now;
    }
    if (busy) { queued = true; raf(tick); } else lastTick = 0;
  }

  let oldGlass = '';
  function draw() {
    if (Math.abs(last.open - cloth.open) > 1e-4 || Math.abs(last.sway - cloth.sway) > 0.002) {
      if (mode !== 'wall' && mode !== 'desk') booth.curtain.set(cloth.open, cloth.sway);
      if (drawn % 2 === 0 || !tl) shadowsDue = true;
      last.open = cloth.open; last.sway = cloth.sway;
    }
    if (shadowsDue) { renderer.shadowMap.needsUpdate = true; shadowsDue = false; }
    applyRig(); drawn++;
    renderer.render(scene, camera);
    if (inside(mode)) { const g = glassRect(), k = `${g.x.toFixed(1)},${g.y.toFixed(1)},${g.w.toFixed(1)}`; if (k !== oldGlass) { oldGlass = k; emit('glass', g); } }
  }
  const clock = setInterval(() => { if (mode === 'lobby') { room.tick(); invalidate(); } }, 20000);

  /* ---- moves --------------------------------------------------------- */
  let tl = null; const ray = new THREE.Raycaster();
  const begin = () => { if (tl) { const o = tl; tl = null; o.kill(); o.data?.(false); } const t = gsap.timeline(); tl = t; invalidate(); return t; };
  const run = (t) => new Promise((res) => { t.data = res; t.eventCallback('onComplete', () => { if (tl === t) tl = null; invalidate(); res(true); }); });
  const inside = (m) => m === 'studio' || m === 'shoot';
  const moodFor = (m) => ({ hall: m === 'desk' ? 0 : m === 'machine' ? 0.22 : inside(m) ? 0.5 : 1, cabin: m === 'machine' ? 0.12 : m === 'desk' ? 0 : 1, red: m === 'machine' ? 1 : 0, desk: m === 'desk' ? 1 : 0 });
  const clothFor = (m) => (inside(m) || m === 'machine' || m === 'chute' ? 0 : 0.3);
  const doorFor = (m) => (m === 'machine' ? -2.05 : 0);
  function setWorld(m) { const d = m === 'desk'; desk.group.visible = d; booth.group.visible = room.group.visible = !d; booth.pinned.visible = booth.pane.visible = m !== 'wall'; shadowsDue = true; }

  function cut(name) {
    begin(); tl = null; motor(false);
    setWorld(name); snap(name); Object.assign(mood, moodFor(name)); applyMood();
    cloth.open = clothFor(name); cloth.sway = 0; booth.door.rotation.y = doorFor(name); sway.k = inside(name) || name === 'desk' || name === 'wall' ? 0 : 1;
    booth.lens.visible = !inside(name); shadowsDue = true; invalidate();
  }

  async function goTo(name) {
    if (name === mode && !tl) return true;
    const from = mode;
    if (calm() || name === 'desk' || from === 'desk') { cut(name); return true; }
    const to = flat(poses[name]()); setWorld(name === 'wall' ? 'lobby' : name);
    const t = begin(); const mm = moodFor(name);
    mode = name;
    if (!inside(from) && inside(name)) {
      const d = flat(poses.door());
      t.call(() => play('curtain'), null, 0.25)
        .to(cloth, { open: 1, duration: 1.15, ease: 'power2.inOut' }, 0.15)
        .fromTo(cloth, { sway: 0 }, { sway: -0.9, duration: 0.5, ease: 'sine.out' }, 0.3).to(cloth, { sway: 0, duration: 1.3, ease: 'elastic.out(1,.35)' }, 0.95)
        .to(rig, { ...d, duration: 1.7, ease: 'power2.inOut' }, 0)
        .to(sway, { k: 0, duration: 1 }, 0.6)
        .to(rig, { pz: to.pz, lz: to.lz, duration: 1.75, ease: 'power2.inOut' }, 1.55)
        .to(rig, { px: to.px, duration: 1.75, ease: 'power3.in' }, 1.55)
        .to(rig, { py: to.py, ly: to.ly, lx: to.lx, f: to.f, sx: to.sx, sy: to.sy, duration: 1.75, ease: 'power2.inOut' }, 1.55)
        .to(mood, { ...mm, duration: 1.4, onUpdate: applyMood }, 1.6)
        .call(() => play('curtain'), null, 2.9).to(cloth, { open: 0, duration: 0.9, ease: 'power2.inOut' }, 2.8);
    } else if (inside(from) && !inside(name)) {
      const d = flat(poses.door());
      t.call(() => play('curtain'), null, 0.05).to(cloth, { open: 1, duration: 0.8, ease: 'power2.inOut' }, 0)
        .to(rig, { px: d.px, duration: 1.3, ease: 'power3.out' }, 0.45).to(rig, { pz: d.pz, lx: d.lx, lz: d.lz, py: d.py, ly: d.ly, f: d.f, sx: d.sx, sy: d.sy, duration: 1.4, ease: 'power2.in' }, 0.45)
        .to(rig, { ...to, duration: 1.5, ease: 'power2.out' }, 1.85)
        .to(mood, { ...mm, duration: 1.2, onUpdate: applyMood }, 1.2)
        .to(cloth, { open: clothFor(name), duration: 1, ease: 'power2.inOut' }, 2.0).to(sway, { k: 1, duration: 1 }, 2.2);
    } else {
      const dur = inside(name) ? 0.9 : 1.7;
      t.to(rig, { ...to, duration: dur, ease: 'power2.inOut' }, 0).to(mood, { ...mm, duration: dur, onUpdate: applyMood }, 0)
        .to(cloth, { open: clothFor(name), duration: dur, ease: 'power2.inOut' }, 0).to(sway, { k: inside(name) || name === 'wall' ? 0 : 1, duration: dur }, 0);
      if (name === 'wall') t.call(() => setWorld('wall'), null, dur - 0.05);
    }
    if (doorFor(name) !== booth.door.rotation.y) { t.call(() => play('door'), null, inside(from) ? 1.9 : 0.2).to(booth.door.rotation, { y: doorFor(name), duration: 1.1, ease: 'power2.inOut', onUpdate: () => (shadowsDue = true) }, inside(from) ? 1.9 : 0.2); }
    booth.lens.visible = !inside(name);
    return run(t);
  }

  async function stripTexture(src) {
    const t = new THREE.Texture(await bitmap(src, { imageOrientation: 'flipY', resizeWidth: 405, resizeQuality: 'high' }));
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  let ownStrip = null;
  async function loadStrip(url) {
    const t = await stripTexture(url); ownStrip?.dispose(); ownStrip = t;
    for (const m of [booth.strip.material, machine.strip.material]) { m.map = t; m.needsUpdate = true; }
    machine.strip.material.emissiveMap = t;
  }

  /** Paper is pulled, cut and dipped through six tanks. Calls back with each bath's name. */
  async function develop(url) {
    const onBath = (b) => emit('bath', b);
    await loadStrip(url);
    machine.veil.opacity = 1; machine.ring.rotation.y = 0; machine.arm.position.y = 0.93; machine.strip.visible = true;
    if (calm()) { cut('machine'); for (const b of TANKS) { onBath(b); machine.veil.opacity -= 1 / 6; invalidate(); await new Promise((r) => setTimeout(r, 350)); } return true; }
    if (!(await goTo('machine'))) return false;
    const t = begin(); motor(true);
    const spin = { v: 0 }; let prev = 0;
    t.to(spin, { v: 1, duration: 0.9 + TANKS.length * 1.3, ease: 'none', onUpdate: () => { const d = (spin.v - prev) * 26; prev = spin.v; machine.gears.forEach((g) => (g.rotation.z += d * g.userData.v * 0.05)); } }, 0);
    t.to(machine.reel.rotation, { z: -5.5, duration: 1.1, ease: 'power2.inOut' }, 0).call(() => play('clunk'), null, 1.0);
    const left = [0.94, 0.86, 0.6, 0.38, 0.14, 0];
    TANKS.forEach((b, i) => {
      const at = 0.9 + i * 1.3;
      if (i) t.to(machine.ring.rotation, { y: (-i * Math.PI) / 3, duration: 0.42, ease: 'power2.inOut', onStart: () => play('clunk') }, at - 0.32);
      t.call(() => { onBath(b); play('dip'); }, null, at + 0.1).to(machine.arm.position, { y: 0.69, duration: 0.34, ease: 'power2.in' }, at + 0.1)
        .to(machine.arm.position, { y: 0.72, duration: 0.1, yoyo: true, repeat: 1 }, at + 0.46)
        .set(machine.veil, { opacity: left[i] }, at + 0.55).to(machine.arm.position, { y: 0.93, duration: 0.36, ease: 'power2.out' }, at + 0.66);
    });
    let n = 0; t.eventCallback('onUpdate', () => { if (n++ % 3 === 0) shadowsDue = true; });
    const ok = await run(t); motor(false); return ok;
  }

  const slot = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.66 + 0.18);
  booth.strip.material.clippingPlanes = [slot];
  /** Door shuts and the finished strip drops into the chute outside. */
  async function deliver(url) {
    if (!booth.strip.material.map || url) await loadStrip(url);
    booth.strip.visible = false; booth.strip.rotation.set(0, 0, 0); booth.strip.position.set(0, 0.36, 0.014);
    if (calm()) { cut('chute'); booth.strip.visible = true; booth.strip.position.y = -0.008; booth.readyLamp.emissiveIntensity = 3; invalidate(); return true; }
    if (!(await goTo('chute'))) return false;
    booth.strip.visible = true;
    const t = begin();
    t.to(booth.strip.position, { y: 0.3, duration: 0.5, ease: 'power1.in' }, 0.25).call(() => play('drop'), null, 0.72)
      .to(booth.strip.position, { y: -0.008, duration: 0.34, ease: 'power2.in' }, 0.75)
      .to(booth.strip.position, { y: 0.012, duration: 0.1, ease: 'power1.out', yoyo: true, repeat: 1 }, 1.09)
      .to(booth.strip.rotation, { z: 0.03, duration: 0.2 }, 1.1).to(booth.readyLamp, { emissiveIntensity: 3, duration: 0.15, repeat: 4, yoyo: true }, 1.2);
    return run(t);
  }
  function clearChute() { booth.strip.visible = false; booth.readyLamp.emissiveIntensity = 0; invalidate(); }

  function lamps(n) { booth.lamps.forEach((m, i) => { m.emissiveIntensity = i < n ? 2.2 : 0; }); invalidate(); }
  function flash() {
    const soft = calm(); invalidate();
    gsap.killTweensOf([flashLight, booth.flashMat]);
    gsap.fromTo(flashLight, { intensity: soft ? 1 : 9 }, { intensity: 0, duration: 0.55, ease: 'power2.out' });
    gsap.fromTo(booth.flashMat, { emissiveIntensity: soft ? 2 : 7 }, { emissiveIntensity: 1.1, duration: 0.7, ease: 'power2.out' });
  }
  function coin() {
    play('coin'); if (calm()) return Promise.resolve(); invalidate();
    const c = booth.coin; c.visible = true; c.rotation.set(0, 0, Math.PI / 2); c.position.set(-0.03, -0.14, 0.2);
    gsap.fromTo(booth.startButton.position, { z: 0.026 }, { z: 0.02, duration: 0.09, yoyo: true, repeat: 1, delay: 0.5 });
    return new Promise((r) => gsap.timeline({ onComplete: () => { c.visible = false; r(); } })
      .to(c.position, { y: 0.045, z: 0.05, duration: 0.42, ease: 'power2.out' }).to(c.rotation, { x: Math.PI * 2, duration: 0.42, ease: 'power1.out' }, 0).to(c.position, { z: 0.01, duration: 0.14, ease: 'power2.in' }));
  }
  function seat(level) { play('click'); invalidate(); gsap.to(booth.seat.position, { y: 0.4 + level * 0.02, duration: 0.5 }); gsap.to(booth.seat.rotation, { y: level * 2.2, duration: 0.5 }); }

  /** Where the viewing glass sits on screen, in CSS pixels. */
  const corner = new THREE.Vector3();
  function glassRect() {
    applyRig(); booth.group.updateMatrixWorld(); camera.updateMatrixWorld();
    const pt = (x, y) => { corner.set(x, GLASS.y + y, 0.004); booth.panel.localToWorld(corner); corner.project(camera); return [(corner.x * 0.5 + 0.5) * vw, (0.5 - corner.y * 0.5) * vh]; };
    const [x0, y0] = pt(-GLASS.w / 2, GLASS.h / 2), [x1, y1] = pt(GLASS.w / 2, -GLASS.h / 2);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /** Pin strips in the door case: a few hang large, more are packed in two rows. */
  async function pin(list) {
    const few = list.length <= 3, show = list.slice(0, few ? 3 : 8), texs = await Promise.all(show.map((u) => stripTexture(u).catch(() => null)));
    if (disposed) return;
    for (const m of [...booth.pinned.children]) { m.geometry.dispose(); if (m.material.map) { m.material.map.image?.close?.(); m.material.map.dispose(); m.material.dispose(); } booth.pinned.remove(m); }
    const good = texs.filter(Boolean), per = few ? good.length : Math.ceil(good.length / 2);
    const gap = Math.min(few ? 0.2 : 0.11, (CASE.w - 0.02) / Math.max(1, per)), slim = Math.min(...good.map((t) => t.image.height / t.image.width)), hh = Math.min(few ? 0.57 : 0.285, (gap - 0.01) * slim);
    good.forEach((t, i) => {
      const row = few ? 0 : Math.floor(i / per), col = i % per, n = few ? good.length : Math.min(per, good.length - row * per);
      const ww = (hh * t.image.width) / t.image.height;
      const x = (col - (n - 1) / 2) * gap, y = few ? -0.008 : row ? -0.163 : 0.15, r = [0.022, -0.016, 0.01, -0.025, 0.018][i % 5];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 })); m.position.set(x, y, 0.002 + i * 0.0002); m.rotation.z = r; m.castShadow = m.receiveShadow = true; booth.pinned.add(m);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 16, 12), [M.buttonRed, M.brass, M.tileTrim][i % 3]); p.position.set(x - Math.sin(r) * (hh / 2 - 0.01), y + hh / 2 - 0.01, 0.008); p.castShadow = true; booth.pinned.add(p);
    });
    shadowsDue = true; invalidate();
  }

  /* ---- start --------------------------------------------------------- */
  fit(); applyMood(); cut('lobby');
  await renderer.compileAsync(scene, camera);
  invalidate();

  return {
    goTo, cut, develop, deliver, clearChute, lamps, flash, coin, seat, pin, resize,
    pointer(x, y) { pointer.tx = (x / vw) * 2 - 1; pointer.ty = (y / vh) * 2 - 1; if (drifting()) invalidate(); },
    finish() { const t = tl; if (!t) return; tl = null; t.progress(1, true); t.kill(); applyMood(); shadowsDue = true; invalidate(); t.data?.(true); },
    /** What is under the pointer: 'booth', 'board', 'start' or null. */
    pick(x, y) {
      ray.setFromCamera(new THREE.Vector2((x / vw) * 2 - 1, 1 - (y / vh) * 2), camera);
      if (inside(mode)) return ray.intersectObject(booth.coinBox, true).length ? 'start' : null;
      if (mode !== 'lobby') return mode === 'chute' && ray.intersectObject(booth.chute, true).length ? 'strip' : null;
      return ray.intersectObject(booth.kase, true).length ? 'case' : ray.intersectObject(booth.group, true).length ? 'booth' : null;
    },
    stats: () => ({ drawn, scale, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, ratio: renderer.getPixelRatio(), mode }),
    dispose() { disposed = true; clearInterval(clock); tl?.kill(); renderer.dispose(); },
  };
}

function makeEnv(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12), new THREE.MeshBasicMaterial({ color: 0x2b2a22, side: THREE.BackSide })));
  const card = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  card(3, 1.2, -3.4, 2.4, 3.6, 0xffdcae, 11); card(1.1, 3.4, 5, 0.6, 2.5, 0xbfd8dd, 5); card(6, 0.5, 0, 2.8, 1, 0xffe6c2, 7);
  card(0.5, 3, -5, 0.4, -1, 0xffe0b0, 5); card(3, 3, 0, 0.5, 5.8, 0x6d5a40, 1.4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ color: 0x6b6252 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -2.4; s.add(floor);
  const pm = new THREE.PMREMGenerator(renderer); const t = pm.fromScene(s, 0.02).texture; pm.dispose(); return t;
}

function makeMaterials(bake, size) {
  const wood = bake('wood', size), tile = bake('tile', size), terr = bake('terrazzo', size), en = bake('enamel', 512), vel = bake('velvet', 512), cork = bake('cork', 1024);
  const P = (o) => new THREE.MeshPhysicalMaterial(o), S = (o) => new THREE.MeshStandardMaterial(o);
  const woodOf = (color, extra = {}) => P({ map: wood.map, bumpMap: wood.aux, bumpScale: 0.6, roughnessMap: wood.aux, roughness: 1.05, color, clearcoat: 0.42, clearcoatRoughness: 0.26, ...extra });
  const tileOf = (color) => S({ map: tile.map, bumpMap: tile.aux, bumpScale: 1.6, roughnessMap: tile.aux, roughness: 1, color, envMapIntensity: 1.3 });
  return {
    woodDesk: woodOf(0xa8876e, { clearcoat: 0.06, bumpScale: 0.25, roughness: 1.5 }),
    wood: woodOf(0xffffff), woodBand: woodOf(0xf2d2b0), woodDark: woodOf(0x6a4a38), woodRed: woodOf(0xc4805f),
    floorboard: woodOf(0xb89a80, { clearcoat: 0.1 }),
    tile: tileOf(0xffffff), tileDark: tileOf(0x4d7565), tileTrim: P({ color: 0x1d3a31, roughness: 0.2, clearcoat: 0.8 }),
    terrazzo: S({ map: terr.map, roughnessMap: terr.aux, roughness: 1, envMapIntensity: 1.1 }),
    enamel: P({ map: en.map, bumpMap: en.aux, bumpScale: 0.5, roughnessMap: en.aux, roughness: 1, color: 0xf4efe2, clearcoat: 0.3 }),
    cream: S({ map: en.map, color: 0xf0e4c8, roughness: 0.75 }),
    backdrop: S({ color: 0x4a5a58, roughness: 0.95, side: THREE.DoubleSide }),
    backdropCloth: S({ map: vel.map, color: 0x7d9189, roughness: 0.95, side: THREE.DoubleSide }),
    velvet: P({ map: vel.map, bumpMap: vel.aux, bumpScale: 0.35, color: 0x7a151b, roughness: 0.85, sheen: 1, sheenRoughness: 0.42, sheenColor: new THREE.Color(0xb83c42), side: THREE.DoubleSide, envMapIntensity: 0.5 }),
    brass: S({ color: 0xc79a4e, metalness: 1, roughness: 0.27, envMapIntensity: 1.9 }),
    chrome: S({ color: 0xe6e4de, metalness: 1, roughness: 0.12, envMapIntensity: 2.0 }),
    chromeDark: S({ color: 0x9a9890, metalness: 1, roughness: 0.34, envMapIntensity: 1.6 }),
    pane: P({ color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0.03, clearcoat: 1, envMapIntensity: 2.4, depthWrite: false }),
    black: P({ color: 0x14110f, roughness: 0.42, clearcoat: 0.3 }), void: S({ color: 0x030202, roughness: 1 }),
    glass: P({ color: 0x0b0d0c, roughness: 0.06, metalness: 0, clearcoat: 1, envMapIntensity: 0.9 }),
    lens: P({ color: 0x14232a, roughness: 0.03, clearcoat: 1, iridescence: 0.8, envMapIntensity: 2 }),
    buttonRed: P({ color: 0xb3231f, roughness: 0.25, clearcoat: 1, emissive: 0x8a0f08, emissiveIntensity: 0.5 }),
    vinyl: P({ color: 0x5d1518, roughness: 0.38, clearcoat: 0.35 }),
    cork: S({ map: cork.map, bumpMap: cork.aux, bumpScale: 1.2, roughness: 1 }),
  };
}
