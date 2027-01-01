<script>
  import { onMount, tick } from 'svelte';
  import { fly } from 'svelte/transition';
  import { strip } from './store.js';
  import { getStripById, updateStrip } from './strip-db.js';
  import { compose, toPng, urlOf } from './printer.js';
  import { STICKERS, stickerImage } from './stickers.js';
  import { play } from './sound.js';
  let { go, id, onsaved } = $props();

  const INKS = [['#f7efdd', 'White'], ['#1f1a17', 'Black'], ['#a3262a', 'Red'], ['#2f4f74', 'Blue'], ['#e0a638', 'Yellow']];
  let base = $state.raw(null), ratio = $state(3), items = $state([]), strokes = $state([]);
  let missing = $state(false), stored = $state(true), toast = $state('');
  let tool = $state('stickers'), ink = $state(INKS[0][0]), noteText = $state('');
  let picked = $state(null), close = $state(false), sheet = $state([]), finished = $state.raw(null);
  let paper = $state(), scroller = $state();
  let thumb = null, history = [], recId = null, next = 1, saves = 0, bare = null, timer = 0, toastT = 0, loaded = 0, pending = false;

  /* ---- open the strip named in the address ---- */
  $effect(() => { open(id); });
  async function open(want) {
    const mine = ++loaded; missing = false;
    let s = $strip;
    if (want !== null && s?.id !== want) s = await getStripById(want).catch(() => null);
    if (mine !== loaded) return;
    if (!s?.image) { missing = true; base = null; return; }
    const im = new Image(); im.src = urlOf(s.base); const fine = await im.decode().then(() => true, () => false);
    if (mine !== loaded) return;
    if (!fine) { missing = true; return; }
    ratio = im.naturalHeight / im.naturalWidth; base = s.base; finished = s.image; thumb = s.thumb;
    recId = s.id ?? null; bare = s.decor?.items.length || s.decor?.strokes.length ? null : s.thumb; stored = s.saved !== false; history = []; picked = null;
    items = await Promise.all((s.decor?.items || []).map(async (it) => ({ ...it, key: next++, src: await stickerImage(it) })));
    strokes = structuredClone(s.decor?.strokes || []);
  }
  onMount(() => {
    Promise.all(STICKERS.map(async (s) => ({ ...s, src: await stickerImage(s) }))).then((l) => (sheet = l));
    return () => { clearTimeout(timer); clearTimeout(toastT); if (pending) save(); };
  });

  const decor = () => ({ items: items.map(({ id, text, color, x, y, s, r }) => ({ id, text, color, x, y, s, r })), strokes: $state.snapshot(strokes) });
  function remember() { history.push({ items: $state.snapshot(items), strokes: $state.snapshot(strokes) }); if (history.length > 60) history.shift(); undoable = history.length; }
  let undoable = $state(0);
  function undo() { const h = history.pop(); if (!h) return; items = h.items; strokes = h.strokes; picked = null; undoable = history.length; play('peel'); changed(); }
  function changed() { pending = true; clearTimeout(timer); timer = setTimeout(save, 500); }
  async function save() {
    clearTimeout(timer); if (!base) return finished;
    pending = false;
    const d = decor(), b = base, rid = recId, ok = stored, mine = ++saves;
    const made = d.items.length || d.strokes.length ? await compose(b, d) : { image: b, thumb: bare ?? thumb };
    if (mine !== saves) return finished;      // something newer is already printing
    if (b === base) { finished = made.image; thumb = made.thumb; }
    strip.set({ id: rid, base: b, ...made, decor: d, saved: ok });
    if (rid !== null) { try { await updateStrip(rid, { ...made, base: b, decor: d, dataUrl: undefined, baseUrl: undefined }); onsaved?.(); } catch { stored = false; } }
    return made.image;
  }
  const current = () => (pending ? save() : Promise.resolve(finished));

  /* ---- sticking things on ---- */
  /** The emptiest of a few random spots on the part of the strip you can see. */
  function middle() {
    const p = paper.getBoundingClientRect(), s = scroller.getBoundingClientRect();
    const lo = Math.max(0.06, (s.top - p.top) / p.height + 0.04), hi = Math.min(0.9, (s.bottom - p.top) / p.height - 0.04);
    let best = { x: 0.5, y: (lo + hi) / 2 }, far = -1;
    for (let i = 0; i < 24; i++) { const c = { x: 0.28 + Math.random() * 0.44, y: lo + Math.random() * (hi - lo) }; const d = Math.min(9, ...items.map((o) => Math.hypot(o.x - c.x, (o.y - c.y) * ratio))); if (d > far) { far = d; best = c; } }
    return best;
  }
  async function stick(st) {
    remember(); const it = { key: next++, ...middle(), s: st.s, r: Math.round((Math.random() - 0.5) * 24), id: st.id, text: st.text, color: st.color, src: st.src };
    items.push(it); picked = it.key; play('stick'); changed(); await tick(); paper.querySelector(`[data-key="${it.key}"]`)?.focus({ preventScroll: true });
  }
  async function write(e) {
    e.preventDefault(); const text = noteText.trim(); if (!text) return;
    const n = { id: 'note', text, color: ink }; n.src = await stickerImage(n); n.s = Math.min(0.86, 0.14 + text.length * 0.055); noteText = ''; stick(n);
  }
  function remove(k) { remember(); items = items.filter((i) => i.key !== k); picked = null; play('peel'); changed(); }

  function drag(e, it) {
    if (tool === 'pen') return; e.preventDefault(); e.stopPropagation();
    const el = e.currentTarget; el.focus({ preventScroll: true }); picked = it.key;
    const b = paper.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, x0 = it.x, y0 = it.y; let moved = false;
    el.setPointerCapture(e.pointerId);
    const mv = (ev) => { if (!moved) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return; remember(); moved = true; } it.x = Math.max(0, Math.min(1, x0 + (ev.clientX - sx) / b.width)); it.y = Math.max(0, Math.min(1, y0 + (ev.clientY - sy) / b.height)); };
    follow(el, mv, () => moved && (play('stick'), changed()));
  }
  function turn(e, it) {
    e.preventDefault(); e.stopPropagation(); const el = e.currentTarget, b = paper.getBoundingClientRect(), cx = b.left + it.x * b.width, cy = b.top + it.y * b.height;
    const at = (ev) => ({ d: Math.hypot(ev.clientX - cx, ev.clientY - cy), a: (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI });
    const o = at(e), s0 = it.s, r0 = it.r; remember(); el.setPointerCapture(e.pointerId);
    follow(el, (ev) => { const n = at(ev); it.s = Math.max(0.1, Math.min(1.1, (s0 * n.d) / o.d)); it.r = r0 + n.a - o.a; }, changed);
  }
  function follow(el, mv, done) { const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); done(); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }
  function keys(e, it) {
    const step = e.shiftKey ? 0.05 : 0.01;
    const act = { ArrowLeft: () => (it.x -= step), ArrowRight: () => (it.x += step), ArrowUp: () => (it.y -= step / ratio), ArrowDown: () => (it.y += step / ratio), '[': () => (it.r -= 6), ']': () => (it.r += 6), '+': () => (it.s *= 1.08), '=': () => (it.s *= 1.08), '-': () => (it.s /= 1.08) }[e.key];
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return remove(it.key); }
    if (e.key === 'Escape') { picked = null; return; }
    if (!act) return; e.preventDefault(); remember(); act(); it.x = Math.max(0, Math.min(1, it.x)); it.y = Math.max(0, Math.min(1, it.y)); it.s = Math.max(0.1, Math.min(1.1, it.s)); changed();
  }
  function draw(e) {
    if (tool !== 'pen') { picked = null; return; }
    e.preventDefault(); const el = e.currentTarget, b = paper.getBoundingClientRect(), pt = (ev) => [(ev.clientX - b.left) / b.width, (ev.clientY - b.top) / b.height];
    remember(); strokes.push({ color: ink, width: 0.017, pts: [pt(e)] }); const s = strokes.at(-1); el.setPointerCapture(e.pointerId);
    follow(el, (ev) => s.pts.push(pt(ev)), changed);
  }
  const line = (s) => s.pts.map(([x, y]) => `${(x * 1000).toFixed(1)},${(y * 1000 * ratio).toFixed(1)}`).join(' ') + (s.pts.length === 1 ? ` ${s.pts[0][0] * 1000 + 0.1},${s.pts[0][1] * 1000 * ratio}` : '');

  /* ---- taking it home ---- */
  function say(m) { toast = m; clearTimeout(toastT); toastT = setTimeout(() => (toast = ''), 3600); }
  const blobOf = async (u) => (u instanceof Blob ? u : (await fetch(u)).blob());
  async function download() { const a = document.createElement('a'); a.href = urlOf(await blobOf(await current())); a.download = `flashback-strip-${recId ?? 'new'}.jpg`; a.click(); play('click'); }
  async function print() { await current(); await tick(); await document.querySelector('.printout')?.decode?.().catch(() => {}); window.print(); }
  async function share() {
    const blob = await blobOf(await current()), file = new File([blob], 'flashback-strip.jpg', { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'My photo strip' }); } catch (e) { if (e.name !== 'AbortError') say('Sharing didn\u2019t work. Save the picture instead.'); } return; }
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng(blob) })]); say('Picture copied. Paste it into a message.'); } catch { say('This browser can\u2019t share pictures. Save it instead.'); }
  }
</script>

{#if missing}
  <main class="lost"><div class="card"><h1>No strip here</h1><p>It may have been taken down, or it was made in another browser.</p><button class="push" onclick={() => go('studio')}>Take a new one</button></div></main>
{:else if base}
  <main class="desk" in:fly={{ y: -60, duration: 450 }}>
    <h1 class="sr">Your strip</h1>
    <img class="printout" src={urlOf(finished)} alt="" />
    <div class="bench tap" class:close bind:this={scroller}>
      <div class="paper" class:pen={tool === 'pen'} style:--ratio={1 / ratio} bind:this={paper}>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="print" onpointerdown={draw}><img src={urlOf(base)} alt="Your photo strip, four photos" draggable="false" />
          <svg viewBox="0 0 1000 {1000 * ratio}" aria-hidden="true">{#each strokes as s}<polyline points={line(s)} stroke={s.color} stroke-width={s.width * 1000} />{/each}</svg>
        </div>
        {#each items as it (it.key)}
          {@const name = it.text || STICKERS.find((s) => s.id === it.id)?.name}
          <div class="it" class:on={picked === it.key} style:left="{it.x * 100}%" style:top="{it.y * 100}%" style:width="{it.s * 100}%" style:rotate="{it.r}deg">
            <button data-key={it.key} aria-label="{name}. Arrow keys move, plus and minus resize, brackets turn, Delete removes." onpointerdown={(e) => drag(e, it)} onkeydown={(e) => keys(e, it)} onfocus={() => (picked = it.key)}><img src={it.src} alt="" draggable="false" /></button>
            {#if picked === it.key && tool !== 'pen'}
              <button class="h turn" tabindex="-1" aria-hidden="true" onpointerdown={(e) => turn(e, it)}><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 11-2.6-5.9M20 3v4.5h-4.5" /></svg></button>
              <button class="h del" aria-label="Peel off {name}" onclick={() => remove(it.key)}><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
            {/if}
          </div>
        {/each}
      </div>
    </div>

    <section class="kit" aria-label="Decorate">
      <div class="tabs" role="group" aria-label="Tools">
        {#each [['stickers', 'Stickers'], ['pen', 'Pen'], ['write', 'Write']] as [k, n]}<button aria-pressed={tool === k} onclick={() => { tool = k; picked = null; play('click'); }}>{n}</button>{/each}
      </div>
      {#if tool === 'stickers'}
        <div class="sheet">{#each sheet as s}<button aria-label="Stick on: {s.name}" onclick={() => stick(s)}><img src={s.src} alt="" /></button>{/each}</div>
      {:else}
        <div class="inks" role="group" aria-label="Ink">{#each INKS as [c, n]}<button style:--c={c} aria-pressed={ink === c} aria-label={n} onclick={() => { ink = c; play('click'); }}></button>{/each}</div>
        {#if tool === 'pen'}<p>Draw straight onto the strip.</p>
        {:else}<form onsubmit={write}><input class="field" maxlength="24" aria-label="Words to write on the strip" placeholder="Say something" bind:value={noteText} /><button class="key" disabled={!noteText.trim()}>Write it</button></form>{/if}
      {/if}
      <div class="mini"><button class="key sm" disabled={!undoable} onclick={undo}>Undo</button><button class="key sm" aria-pressed={close} onclick={() => { close = !close; play('click'); }}>{close ? 'Whole strip' : 'Look closer'}</button></div>
      <div class="home">
        <button class="push" onclick={download}>Save picture</button>
        <button class="key" onclick={print}>Print</button><button class="key" onclick={share}>Share</button>
      </div>
      <div class="next"><button class="link" onclick={() => go('wall')}>See all your strips</button><button class="link" onclick={() => go('studio')}>Take another strip</button></div>
      {#if !stored}<p class="warn" role="status">This browser wouldn’t store the strip. Save the picture before you leave.</p>{/if}
    </section>
    {#if toast}<p class="toast" role="status" transition:fly={{ y: 14, duration: 200 }}>{toast}</p>{/if}
  </main>
{/if}

<style>
  .desk { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr minmax(360px, 430px); gap: 20px; padding: 24px clamp(20px, 5vw, 80px) 24px 24px; }
  .bench { min-height: 0; overflow: hidden; display: grid; place-items: center; padding: 20px 0; }
  .paper { position: relative; aspect-ratio: var(--ratio); height: min(calc(100dvh - 90px), 900px); rotate: -1.1deg; filter: drop-shadow(0 3px 2px rgba(20, 6, 0, .5)) drop-shadow(0 18px 20px rgba(20, 6, 0, .55)); }
  .close { overflow-y: auto; place-items: start center; padding: 50px 0 60px; } .close .paper { height: auto; width: min(360px, 74vw); rotate: 0deg; }
  .print { position: absolute; inset: 0; } .print img { width: 100%; height: 100%; display: block; user-select: none; } .print svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .print::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(100deg, rgba(255, 250, 235, .16), transparent 30% 72%, rgba(0, 0, 0, .12)); }
  .pen .print { cursor: crosshair; touch-action: none; } .pen .it { pointer-events: none !important; } .pen .it * { pointer-events: none; }
  .it { position: absolute; translate: -50% -50%; } .it > button:first-child { display: block; width: 100%; padding: 0; border: 0; background: none; cursor: grab; touch-action: none; } .it > button:first-child:active { cursor: grabbing; }
  .it img { width: 100%; display: block; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .45)); user-select: none; } .it.on > button:first-child { outline: 2px dashed #fff; outline-offset: 3px; box-shadow: 0 0 0 5px rgba(0, 0, 0, .28); }
  .h { position: absolute; width: 34px; height: 34px; padding: 7px; border-radius: 50%; border: 0; background: var(--cream); color: var(--ink); box-shadow: 0 2px 6px rgba(0, 0, 0, .5); touch-action: none; z-index: 2; } .h svg { display: block; fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; } .turn { right: -22px; bottom: -22px; cursor: nwse-resize; } .del { right: -22px; top: -22px; }

  /* A teak tray with card dividers */
  .kit { align-self: center; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; max-height: 100%; overflow-y: auto; scrollbar-width: none; padding: 16px 16px 10px; border: 16px solid transparent; border-radius: 14px; background: linear-gradient(#3b1c0e, #27110a) padding-box, url('../assets/teak.webp') 30% 0 / 420px border-box; box-shadow: inset 0 0 0 2px #1c0b05, inset 0 6px 16px 2px rgba(0, 0, 0, .7), 0 0 0 1px #1c0b05, 0 24px 44px rgba(10, 3, 0, .65); }
  .tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; } .tabs button { min-height: 48px; border: 0; border-radius: 6px 6px 0 0; background: linear-gradient(#b99a63, #94733f); color: #2a1a0a; font: 400 27px/1 var(--sign); text-transform: uppercase; letter-spacing: .03em; } .tabs [aria-pressed='true'] { background: #f4ead2; color: var(--ink); }
  .sheet, .inks, form, .kit > p { background: #f4ead2; color: var(--ink); } .tabs + * { margin-top: -16px; }
  .sheet { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 12px; box-shadow: 0 14px 24px rgba(20, 6, 0, .5); background: #e9dcbc; }
  .sheet button { border: 0; background: none; aspect-ratio: 1.1; display: grid; place-items: center; padding: 5px; border-radius: 6px; transition: scale .14s, rotate .14s; } .sheet button:hover { scale: 1.12; rotate: -4deg; } .sheet img { max-width: 100%; max-height: 100%; min-width: 0; min-height: 0; filter: drop-shadow(0 1px 2px rgba(60, 30, 0, .45)); } .sheet button:focus-visible { outline-color: var(--ruby); }
  .inks { display: flex; gap: 12px; padding: 18px 16px 12px; } .inks button { width: 46px; height: 46px; border-radius: 50%; border: 2px solid #8c7a53; background: var(--c); } .inks [aria-pressed='true'] { outline: 3px solid var(--ruby); outline-offset: 3px; }
  form { display: flex; gap: 10px; padding: 6px 16px 18px; margin-top: -16px; } form .field { background: #fffaf0; font-size: 22px; } .kit > p { margin-top: -16px; padding: 4px 16px 18px; font-size: 20px; } .kit > .warn { margin: 0; padding: 12px 14px; border-radius: 3px; }
  .mini, .home, .next { display: flex; gap: 10px; } .mini .key { flex: 1; } .home .push { flex: 1; padding-inline: 8px; font-size: 28px; } .home .key { padding-inline: 20px; font-size: 22px; }
  .next { justify-content: space-between; } .link { border: 0; background: none; min-height: 44px; font-size: 19px; text-decoration: underline; text-underline-offset: 4px; text-shadow: 0 1px 5px #000; }
  .toast { position: absolute; left: 50%; bottom: 28px; translate: -50% 0; background: #f4ead2; color: var(--ink); padding: 12px 18px; border-radius: 4px; font-size: 20px; box-shadow: 0 10px 24px rgba(0, 0, 0, .5); z-index: 6; white-space: nowrap; }
  .lost { position: absolute; inset: 0; display: grid; place-items: center; } .card { width: min(370px, 88vw); background: #f4ead2; color: var(--ink); padding: 32px; display: grid; gap: 12px; rotate: -1deg; box-shadow: 0 18px 30px rgba(20, 6, 0, .6); } .card h1 { font: 400 60px/.9 var(--sign); text-transform: uppercase; } .card p { font-size: 20px; } .card .push { justify-self: start; margin-top: 6px; }

  @media (max-aspect-ratio: 17/20), (max-width: 760px) {
    .desk { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; gap: 0; padding: 70px 0 0; }
    .bench { padding: 6px 0 14px; container-type: size; } .paper { height: 94cqh; } .close { padding: 20px 0 40px; }
    .kit { align-self: end; gap: 10px; padding: 10px 12px max(8px, env(safe-area-inset-bottom)); border-width: 12px 0 0; border-radius: 12px 12px 0 0; max-height: none; overflow: visible; }
    .tabs button { min-height: 44px; font-size: 24px; } .tabs + *, form, .kit > p { margin-top: -10px; }
    .sheet { display: flex; overflow-x: auto; padding: 8px; gap: 8px; } .sheet button { flex: none; width: 66px; height: 58px; aspect-ratio: auto; }
    .home .push { font-size: clamp(22px, 7vw, 28px); padding-inline: 4px; min-height: 52px; } .home .key { padding-inline: 17px; } .next { margin: -6px 0 -4px; }
  }
</style>
