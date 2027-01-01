<script>
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { fly } from 'svelte/transition';
  import { choice, photos, strip } from './store.js';
  import { printStrip, urlOf } from './printer.js';
  import { saveStrip } from './strip-db.js';
  import { play } from './sound.js';
  let { go, stage, onsaved } = $props();

  const BATHS = { DEVELOP: 'The picture comes up', STOP: 'Developer rinsed off', BLEACH: 'Negative dissolved', CLEAR: 'Stains cleared', TONE: 'Shadows deepened', WASH: 'Rinsed for keeping' };
  let phase = $state('printing'); // printing | baths | ready | failed
  let bath = $state(''), url = $state(''), id = null, alive = true;
  let takeBtn = $state();

  async function work() {
    phase = 'printing';
    const c = get(choice);
    let made = null;
    try { made = await printStrip({ photos: get(photos), ...c }); } catch { /* handled below */ }
    if (!alive) return;
    if (!made) { phase = 'failed'; return; }
    url = urlOf(made.image);
    const rec = { ...made, base: made.image, decor: { items: [], strokes: [] } };
    // A full or blocked store must not cost anyone their strip.
    try { id = await saveStrip(rec); } catch { id = null; }
    strip.set({ id, ...rec, saved: id !== null });
    onsaved?.();
    if (!alive) return;
    phase = 'baths';
    if (stage) { if (!(await stage.develop(made.image)) || !alive) return; bath = ''; if (!(await stage.deliver()) || !alive) return; }
    phase = 'ready'; queueMicrotask(() => takeBtn?.focus({ preventScroll: true }));
  }
  function take() { play('peel'); photos.set([]); go('result', id); }

  onMount(() => {
    stage?.on('bath', (b) => { if (alive) bath = b; });
    work();
    const picked = (e) => { if (e.detail === 'strip' && phase === 'ready') take(); };
    addEventListener('booth-pick', picked);
    return () => { alive = false; stage?.on('bath', null); stage?.clearChute(); removeEventListener('booth-pick', picked); };
  });
</script>

<div class="dark">
  {#if phase === 'failed'}
    <div class="sign"><i></i><i></i><i></i><i></i><h1>The strip jammed</h1><p>Your photos are still loaded. Go back and try again.</p></div>
    <button class="push" onclick={() => go('studio')}>Back to my photos</button>
  {:else if phase === 'ready'}
    <div class="sign" in:fly={{ y: 16, duration: 350 }}><i></i><i></i><i></i><i></i><h1>It’s ready</h1></div>
    {#if !stage}<img class="plain" src={url} alt="Your printed strip" />{/if}
    <button class="push" bind:this={takeBtn} onclick={take}>Take your strip</button>
  {:else}
    <div class="sign" role="status"><i></i><i></i><i></i><i></i>
      {#key bath}<h1 in:fly={{ y: 8, duration: 250 }}>{bath ? bath.toLowerCase() : phase === 'baths' ? 'Paper in' : 'Exposing'}</h1><p>{BATHS[bath] ?? 'Cut from the reel'}</p>{/key}
    </div>
    {#if phase === 'baths' && bath}<button class="key" onclick={() => stage?.finish()}>Skip the wait</button>{/if}
  {/if}
</div>

<style>
  .dark { position: absolute; left: clamp(20px, 3vw, 48px); bottom: clamp(22px, 4.5vh, 48px); width: min(300px, calc(100vw - 40px)); display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; }
  .sign { text-align: center; display: grid; gap: 4px; }
  h1 { font: 400 58px/.95 var(--sign); text-transform: uppercase; letter-spacing: .03em; color: var(--ruby); } p { font-size: 20px; line-height: 1.25; }
  .plain { height: 50vh; justify-self: center; }
  @media (max-aspect-ratio: 17/20) { .dark { left: 20px; right: 20px; width: auto; bottom: max(22px, env(safe-area-inset-bottom)); } .sign { width: min(280px, 100%); justify-self: center; padding-block: 20px 16px; } h1 { font-size: 46px; } }
</style>
