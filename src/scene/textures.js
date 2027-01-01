import * as THREE from 'three';
import { makeCanvas, bitmap } from '../lib/offthread.js';

/* ------------------------------------------------------------------ */
/* Materials are baked once on the GPU from small procedural shaders.  */
/* Each bake gives a linear colour map plus an "aux" map:              */
/*   R = height (bump), G = roughness.                                 */
/* ------------------------------------------------------------------ */

const NOISE = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uRep;   // lattice period so every bake tiles
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p+n+7.1)); }
float vn(vec2 p, vec2 per){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  #define W(o) h21(mod(i+o, per))
  return mix(mix(W(vec2(0,0)),W(vec2(1,0)),f.x), mix(W(vec2(0,1)),W(vec2(1,1)),f.x), f.y);
}
float fbm(vec2 uv, vec2 per){
  float a = .5, s = 0.; 
  for(int i=0;i<5;i++){ s += a*vn(uv*per, per); per *= 2.; a *= .5; }
  return s;
}
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
`;

const SHADERS = {
  // Plain-sawn teak. Growth rings are sliced by a nearly parallel plane, which is
  // what makes the long cathedral arches on real veneer.
  wood: /* glsl */ `
  void surf(vec2 uv, out vec3 col, out float hgt, out float rough){
    float lowA = fbm(uv + .13, vec2(2.,2.));
    float lowB = fbm(uv + .57, vec2(5.,2.));
    float leaf = abs(fract(uv.x*2.)-.5)*2.;               // two book-matched leaves
    float px = (leaf - .10 + (lowA-.5)*.30);
    float along = sin(uv.y*6.2831853)*.10 + (lowB-.5)*.13;
    float r = sqrt(px*px*.9 + pow(.15 + along, 2.));
    float fib = fbm(uv+.7, vec2(190.,4.));
    float fib2 = fbm(uv+.2, vec2(60.,2.));
    float ring = r*44. + (fib2-.5)*1.5 + (fbm(uv+.31, vec2(30.,5.))-.5)*.8;
    float g = fract(ring);
    float strength = .35 + .65*h21(vec2(floor(ring), 4.));
    float late = smoothstep(.1,.85,g) * (1.-smoothstep(.85,1.,g)) * strength;
    float pore = smoothstep(.72,.86, vn(uv*vec2(720.,34.), vec2(720.,34.)))*.45;
    float streak = fbm(uv+.9, vec2(12.,1.));
    vec3 light = vec3(.655,.425,.262), mid = vec3(.535,.320,.185), dark = vec3(.335,.180,.100);
    col = mix(light, mid, smoothstep(.25,.75,streak));
    col = mix(col, dark, late*.46);
    col = mix(col, dark, smoothstep(.55,.75,fib2)*.22);
    col *= .86 + fib*.28;
    col = mix(col, dark*.5, pore*.42);
    col = lin(col);
    hgt = .6 + fib*.1 - pore*.3;
    rough = .33 + fib*.14 + pore*.2 + (lowA-.5)*.16;
  }`,
  // Hand-glazed square wall tile, 8 x 8 per bake
  tile: /* glsl */ `
  void surf(vec2 uv, out vec3 col, out float hgt, out float rough){
    vec2 g = uv*8.; vec2 id = floor(g); vec2 f = fract(g)-.5;
    float rnd = h21(id+3.7), rnd2 = h21(id+19.1);
    f += (vec2(rnd,rnd2)-.5)*.012;
    vec2 q = abs(f)-vec2(.445); float d = length(max(q,0.))+min(max(q.x,q.y),0.)-.02;
    float t = 1.-smoothstep(-.012,.012,d);
    float pool = smoothstep(-.10,0.,d);
    float mott = fbm(uv+rnd, vec2(18.));
    vec3 a = vec3(.55,.655,.60), b = vec3(.485,.60,.55);
    vec3 glaze = mix(a,b,rnd*.75 + (mott-.5)*.7);
    glaze *= 1.-pool*.26; glaze *= .93+.14*rnd2;
    float speck = smoothstep(.83,.9,vn(uv*300.,vec2(300.)))*.3;
    glaze *= 1.-speck*.5;
    vec3 grout = vec3(.42,.41,.37)*(.75+.4*mott);
    col = lin(mix(grout, glaze, t));
    float tilt = dot(f, (vec2(rnd,rnd2)-.5))*.9;
    hgt = t*(.62 + tilt + (mott-.5)*.16 - pool*.18) ;
    rough = mix(.9, .13 + mott*.10, t);
  }`,
  terrazzo: /* glsl */ `
  void surf(vec2 uv, out vec3 col, out float hgt, out float rough){
    vec3 base = vec3(.60,.57,.515)*(.92+.16*fbm(uv,vec2(30.)));
    for(int k=0;k<3;k++){
      float n = k==0?44.: (k==1?80.:130.);
      vec2 g=uv*n, i=floor(g), f=fract(g); float md=9., md2=9.; vec2 mid;
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
        vec2 o=vec2(x,y); vec2 c=mod(i+o,vec2(n)); vec2 r=o+h22(c+float(k)*17.)-f; float d=dot(r,r);
        if(d<md){ md2=md; md=d; mid=c; } else if(d<md2) md2=d;
      }
      float e = sqrt(md2)-sqrt(md); float pick = h21(mid+float(k)*5.3);
      float chip = smoothstep(.10,.16,e)*step(.42,pick);
      vec3 c = pick>.95? vec3(.50,.27,.20) : pick>.86? vec3(.33,.40,.36) : pick>.72? vec3(.40,.37,.33) : vec3(.76,.72,.65);
      base = mix(base, c*(.9+.16*h21(mid+2.)), chip*.72);
    }
    // brass divider strips
    vec2 q = abs(uv-.5); float s = smoothstep(.4985,.4992,max(q.x,q.y));
    col = lin(mix(base, vec3(.66,.50,.25), s));
    hgt = .5; rough = .30 + .22*fbm(uv+.2, vec2(9.)) - s*.1;
  }`,
  // Stove enamel with a fine orange-peel
  enamel: /* glsl */ `
  void surf(vec2 uv, out vec3 col, out float hgt, out float rough){
    float n = vn(uv*190., vec2(190.)), m = vn(uv*80.+3., vec2(80.)), w = fbm(uv,vec2(4.));
    float sp = smoothstep(.72,.8,vn(uv*360.,vec2(360.)));
    col = lin(vec3(.90,.875,.80)*(.965+.05*w) * (1.-sp*.05));
    hgt = .5 + (n-.5)*.28 + (m-.5)*.3; rough = .42 + .14*w;
  }`,
  cork: /* glsl */ `
  void surf(vec2 uv, out vec3 col, out float hgt, out float rough){
    float a=fbm(uv,vec2(90.)), b=vn(uv*230.,vec2(230.)), c=vn(uv*340.+2.,vec2(340.)), w=fbm(uv+.4,vec2(3.));
    vec3 k=mix(vec3(.66,.47,.29),vec3(.54,.36,.21),smoothstep(.35,.65,a));
    k=mix(k,vec3(.30,.18,.10),smoothstep(.72,.9,b)*.5); k=mix(k,vec3(.78,.60,.40),smoothstep(.78,.9,c)*.5);
    col=lin(k*(.86+.28*w)); hgt=.5+(a-.5)*.5-smoothstep(.74,.86,b)*.3; rough=.95;
  }`,
  velvet: /* glsl */ `
  void surf(vec2 uv, out vec3 col, out float hgt, out float rough){
    float a = vn(uv*vec2(260.,90.), vec2(260.,90.)), b = fbm(uv, vec2(5.,2.));
    col = lin(vec3(1.)*(.80+.16*a+.16*b)); 
    hgt = a; rough = .9;
  }`,
};

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`;

export function createBaker(renderer) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const scene = new THREE.Scene();
  scene.add(quad);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  function pass(body, main, size, srgb) {
    const rt = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.UnsignedByteType, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, generateMipmaps: true, depthBuffer: false,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso,
    });
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: NOISE + body + main,
      uniforms: { uRep: { value: new THREE.Vector2(1, 1) } }, toneMapped: false,
    });
    quad.material = mat;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    mat.dispose();
    return rt.texture;
  }

  return (name, size = 1024) => {
    const body = SHADERS[name];
    const head = 'void main(){ vec3 c; float h, r; surf(vUv, c, h, r); gl_FragColor = ';
    return {
      map: pass(body, head + 'vec4(c,1.); }', size, true),
      aux: pass(body, head + 'vec4(h, r, 0., 1.); }', size),
    };
  };
}

/* ------------------------------------------------------------------ */
/* Printed things: signs, plates and cards                            */
/* ------------------------------------------------------------------ */

export const INK = { ruby: '#8f1d22', cream: '#f4ead2', dark: '#231a14', brass: '#c9a45a', green: '#24463b' };

export function canvasTexture(w, h, draw, { srgb = true } = {}) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function text(ctx, str, x, y, { font, fill = INK.dark, align = 'center', spacing = 0, max } = {}) {
  ctx.font = font; ctx.fillStyle = fill; ctx.textAlign = align; ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(str, x + (align === 'center' ? spacing / 2 : 0), y, max);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function age(ctx, w, h, amount = 1) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.62);
  g.addColorStop(0, 'rgba(120,80,20,0)');
  g.addColorStop(1, `rgba(110,70,20,${0.22 * amount})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

export const roofSign = () => canvasTexture(1536, 512, (c, w, h) => {
  c.fillStyle = '#fff3d4'; c.fillRect(0, 0, w, h);
  c.strokeStyle = INK.ruby; c.lineWidth = 12; c.strokeRect(34, 34, w - 68, h - 68);
  c.lineWidth = 4; c.strokeRect(54, 54, w - 108, h - 108);
  c.save(); c.translate(w / 2, 212); c.rotate(-0.045);
  text(c, 'Flashback', 8, 10, { font: '300px Yellowtail', fill: '#e0b98a' });
  text(c, 'Flashback', 0, 0, { font: '300px Yellowtail', fill: INK.ruby });
  c.restore();
  text(c, 'PHOTO BOOTH', w / 2, 404, { font: '104px "League Gothic"', fill: INK.dark, spacing: 26 });
});

export const posesSign = () => canvasTexture(1400, 190, (c, w, h) => {
  c.fillStyle = '#fbf0d6'; c.fillRect(0, 0, w, h);
  // one copy at each end: whichever way the sheet is wrapped, a full sign faces the hall
  for (const ox of [24, w - 560]) {
    text(c, '4', ox + 40, h / 2 + 4, { font: '178px "League Gothic"', fill: INK.ruby });
    c.save(); c.translate(ox + 312, 66); c.rotate(-0.03);
    text(c, 'different poses', 4, 5, { font: '82px Yellowtail', fill: '#dcc08f' });
    text(c, 'different poses', 0, 0, { font: '82px Yellowtail', fill: INK.dark });
    c.restore();
    text(c, 'TAKE YOUR OWN PHOTO', ox + 312, 158, { font: '42px "League Gothic"', fill: INK.ruby, spacing: 4 });
  }
});

/** Rows of sample strips, silver-toned, as they sit behind the display glass. */
export async function stripDisplay(urls) {
  const imgs = await Promise.all(urls.map((u) => bitmap(u)));
  return canvasTexture(2048, 400, (c, w, h) => {
    c.fillStyle = '#1a1512'; c.fillRect(0, 0, w, h);
    const sw = 92, gap = 10, n = Math.ceil(w / (sw + gap));
    for (let i = 0; i < n; i++) {
      const im = imgs[(i * 2 + (i % 5 === 0 ? 1 : 0)) % imgs.length];
      const scale = sw / im.width, sh = im.height * scale;
      const x = i * (sw + gap) + 5, off = -((i * 137) % Math.max(1, sh - h));
      c.save(); c.translate(x + sw / 2, h / 2); c.rotate((((i * 53) % 7) - 3) * 0.003); c.translate(-sw / 2, -h / 2);
      c.drawImage(im, 0, off, sw, sh);
      c.restore();
    }
    const d = c.getImageData(0, 0, w, h), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      let l = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / 255;
      l = Math.min(1, Math.max(0, (l - 0.5) * 1.12 + 0.52));
      p[i] = 22 + l * 226; p[i + 1] = 18 + l * 219; p[i + 2] = 15 + l * 198;
    }
    c.putImageData(d, 0, 0);
  });
}

export const plate = (w, h, lines, { bg = INK.brass, fg = INK.dark, arrow, radius = 14, border = true } = {}) =>
  canvasTexture(w, h, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    if (border) { c.strokeStyle = fg; c.globalAlpha = 0.7; c.lineWidth = 4; c.beginPath(); c.roundRect(12, 12, w - 24, h - 24, radius); c.stroke(); c.globalAlpha = 1; }
    for (const l of lines) text(c, l.t, l.x ?? w / 2, l.y, { font: l.f, fill: l.c ?? fg, spacing: l.s ?? 0, align: l.a });
    if (arrow) arrow(c, w, h);
    age(c, w, h, 0.9);
  });

/** Copper instruction card with four line-drawn steps. */
export const instructions = () => canvasTexture(560, 760, (c, w, h) => {
  c.fillStyle = '#f0e0b8'; c.fillRect(0, 0, w, h);
  const ink = '#2c1a10';
  c.strokeStyle = ink; c.lineWidth = 5; c.strokeRect(18, 18, w - 36, h - 36);
  text(c, 'HOW TO SIT', w / 2, 66, { font: '72px "League Gothic"', fill: ink, spacing: 6 });
  const steps = [['PICK YOUR FILM', 'AND PAPER'], ['EYES LEVEL WITH', 'THE ARROWS'], ['FOUR FLASHES,', 'FOUR POSES'], ['COLLECT STRIP', 'OUTSIDE']];
  steps.forEach((s, i) => {
    const y = 118 + i * 154;
    c.strokeStyle = ink; c.lineWidth = 3; c.strokeRect(40, y, 168, 136);
    c.save(); c.beginPath(); c.rect(40, y, 168, 136); c.clip(); c.translate(124, y + 68); c.fillStyle = ink; c.lineWidth = 5;
    if (i === 0) { for (let k = -2; k < 3; k++) { c.fillRect(k * 28 - 10, -48, 20, 96); c.fillStyle = '#c98f5a'; for (let m = 0; m < 4; m++) c.fillRect(k * 28 - 6, -43 + m * 23, 12, 17); c.fillStyle = ink; } }
    if (i === 1) { c.beginPath(); c.ellipse(0, -8, 30, 38, 0, 0, 7); c.stroke(); c.beginPath(); c.moveTo(-60, 76); c.quadraticCurveTo(0, 6, 60, 76); c.stroke(); for (const s2 of [-1, 1]) { c.beginPath(); c.moveTo(s2 * 42, -12); c.lineTo(s2 * 68, -26); c.lineTo(s2 * 68, 2); c.fill(); c.beginPath(); c.arc(s2 * 11, -12, 4, 0, 7); c.fill(); } }
    if (i === 2) { for (let k = 0; k < 12; k++) { c.save(); c.rotate((k * Math.PI) / 6); c.beginPath(); c.moveTo(26, -5); c.lineTo(58, 0); c.lineTo(26, 5); c.fill(); c.restore(); } c.beginPath(); c.arc(0, 0, 20, 0, 7); c.stroke(); }
    if (i === 3) { c.strokeRect(-18, -50, 36, 76); for (let m = 0; m < 3; m++) c.fillRect(-12, -44 + m * 23, 24, 18); c.beginPath(); c.moveTo(-54, 20); c.lineTo(-54, 48); c.lineTo(54, 48); c.lineTo(54, 20); c.stroke(); }
    c.restore();
    text(c, String(i + 1), 246, y + 68, { font: '100px "League Gothic"', fill: ink });
    text(c, s[0], 284, y + 46, { font: '46px "League Gothic"', fill: ink, align: 'left', spacing: 1 });
    text(c, s[1], 284, y + 94, { font: '46px "League Gothic"', fill: ink, align: 'left', spacing: 1 });
  });
  age(c, w, h, 1.3);
});

/** Station notice for the wall. */
export const poster = () => canvasTexture(700, 980, (c, w, h) => {
  c.fillStyle = '#eddcb4'; c.fillRect(0, 0, w, h);
  c.fillStyle = INK.ruby; c.fillRect(36, 36, w - 72, 560);
  // rays from the lens
  c.save(); c.beginPath(); c.rect(36, 36, w - 72, 560); c.clip(); c.translate(w / 2, 350);
  c.fillStyle = '#a62c2c'; for (let i = 0; i < 18; i++) { c.rotate(Math.PI / 9); c.beginPath(); c.moveTo(0, 0); c.lineTo(900, -75); c.lineTo(900, 75); c.fill(); }
  c.restore();
  c.save(); c.translate(w / 2, 350);
  const ring = (r, f) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); };
  ring(190, INK.dark); ring(174, '#d8c7a0'); ring(150, INK.dark); ring(122, '#2f4d45'); ring(84, '#16231f'); ring(44, '#3f6a5e');
  c.fillStyle = 'rgba(255,250,230,.85)'; c.beginPath(); c.ellipse(-50, -58, 30, 15, -0.75, 0, 7); c.fill();
  c.restore();
  c.save(); c.translate(w / 2, 690); c.rotate(-0.05);
  text(c, 'Sit still', 0, 0, { font: '190px Yellowtail', fill: INK.ruby }); c.restore();
  text(c, 'OR DON\u2019T. YOU GET FOUR GOES.', w / 2, 826, { font: '76px "League Gothic"', fill: INK.dark, spacing: 3, max: 620 });
  text(c, 'PHOTO BOOTH, GROUND FLOOR', w / 2, 908, { font: '44px "League Gothic"', fill: INK.green, spacing: 7 });
  age(c, w, h, 1.6);
});

export const clockFace = () => canvasTexture(512, 512, (c, w) => {
  c.fillStyle = '#f3e7c9'; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2);
  c.fillStyle = INK.dark;
  for (let i = 0; i < 60; i++) { c.save(); c.rotate((i * Math.PI) / 30); i % 5 ? c.fillRect(-1.5, -232, 3, 14) : c.fillRect(-5, -232, 10, 30); c.restore(); }
  for (let n = 1; n <= 12; n++) { const a = (n * Math.PI) / 6; text(c, String(n), Math.sin(a) * 172, -Math.cos(a) * 172, { font: '76px "League Gothic"' }); }
});

export const softShadow = () => canvasTexture(256, 256, (c, w) => {
  const g = c.createRadialGradient(w / 2, w / 2, 10, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(0.55, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, w);
});
