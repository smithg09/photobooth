<script>
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import Lobby from './lib/Lobby.svelte';
  import Studio from './lib/Studio.svelte';
  import Darkroom from './lib/Darkroom.svelte';
  import Desk from './lib/Desk.svelte';
  import Wall from './lib/Wall.svelte';
  import { getRecentStrips } from './lib/strip-db.js';
  import { muted, play } from './lib/sound.js';
  import { photos } from './lib/store.js';
  import s2 from './assets/sample-strip-2.png';
  import s3 from './assets/sample-strip-3.png';
  import s4 from './assets/sample-strip-4.png';

  const samples = [s3, s4, s2];
  const STATION = { lobby: 'lobby', studio: 'studio', result: 'desk', wall: 'wall' };
  const TITLE = { lobby: 'Flashback: take a photo strip', studio: 'In the booth', darkroom: 'Developing', result: 'Your strip', wall: 'Your strips' };

  let canvas;
  let stage = $state.raw(null);
  let phase = $state('loading'); // loading | ready | flat (no WebGL)
  let route = $state({ page: 'lobby', id: null });
  let shown = $state(null);      // the page whose controls are on screen; null while walking
  let move = 0;

  function parse() {
    const [page, id] = location.hash.replace(/^#\/?/, '').split('/');
    if (page === 'result') return { page, id: /^\d+$/.test(id || '') ? Number(id) : null };
    if (page === 'darkroom') return { page: $photos.length ? page : 'studio', id: null };
    return { page: ['studio', 'wall'].includes(page) ? page : 'lobby', id: null };
  }

  function go(page, id) {
    const hash = '#/' + (page === 'lobby' ? '' : page + (id ? `/${id}` : ''));
    if (location.hash === hash || (page === 'lobby' && !location.hash)) return;
    location.hash = hash;
  }

  async function arrive(first = false) {
    const next = parse(), mine = ++move;
    // No photos to develop: we end up in the booth, so the address must say so, or Develop would lead nowhere
    if (next.page === 'studio' && location.hash !== '#/studio') history.replaceState(null, '', '#/studio');
    const samePage = shown === next.page && next.page === route.page;
    route = next;
    document.title = TITLE[next.page];
    if (samePage) return;
    shown = null;
    const at = STATION[next.page];
    if (stage && at) { if (first) stage.cut(at); else await stage.goTo(at); }
    if (mine === move) shown = next.page;
  }

  async function refreshPins() {
    if (!stage) return;
    const mine = await getRecentStrips(10).catch(() => []);
    stage.pin(mine.length ? mine.map((s) => s.thumb) : samples.map((s) => new URL(s, location.href).href));
  }

  onMount(() => {
    const onHash = () => phase !== 'loading' && arrive();
    addEventListener('hashchange', onHash);
    (async () => {
      try {
        const { startStage } = await import('./scene/client.js');
        stage = await startStage(canvas, samples);
        if (import.meta.env.DEV) window.__stage = stage;
        phase = 'ready';
      } catch (e) { console.warn('3D booth unavailable, using the plain one.', e); phase = 'flat'; }
      await arrive(true); refreshPins();
    })();
    return () => { removeEventListener('hashchange', onHash); stage?.dispose(); };
  });

  let hover = $state(null);
  const pick = async (e) => (stage && shown ? stage.pick(e.clientX, e.clientY) : null);
  let asking = false;
  async function onHover(e) { if (e.pointerType === 'touch' || asking) return; asking = true; hover = await pick(e); setTimeout(() => (asking = false), 80); }
  async function onCanvasClick(e) {
    const hit = await pick(e);
    if (hit === 'booth') go('studio');
    else if (hit === 'case') go('wall');
    else if (hit) dispatchEvent(new CustomEvent('booth-pick', { detail: hit }));
  }
</script>

<canvas bind:this={canvas} class="world" class:hot={hover} aria-hidden="true" hidden={phase === 'flat'} onclick={onCanvasClick} onpointermove={onHover}></canvas>

{#if phase === 'loading'}
  <div class="warming" out:fade={{ duration: 500 }} role="status"><p>Warming up the lamps</p></div>
{/if}

<div class="ui" class:flat={phase === 'flat'}>
  {#if shown && shown !== 'lobby'}
    <a class="key out" href="#/" in:fade={{ duration: 250 }}>{shown === 'studio' ? 'Leave the booth' : 'Back to the booth'}</a>
  {/if}
  <button class="key sound" aria-pressed={$muted} aria-label="Mute sounds" title={$muted ? 'Sounds are off' : 'Sounds are on'} onclick={() => { $muted = !$muted; play('click'); }}>
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />{#if $muted}<path d="M16 9.5l5 5M21 9.5l-5 5" />{:else}<path d="M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11" />{/if}</svg>
  </button>

  {#if shown === 'lobby'}<Lobby {go} />
  {:else if shown === 'studio'}<Studio {go} {stage} />
  {:else if shown === 'darkroom'}<Darkroom {go} {stage} onsaved={refreshPins} />
  {:else if shown === 'result'}<Desk {go} id={route.id} onsaved={refreshPins} />
  {:else if shown === 'wall'}<Wall {go} onchange={refreshPins} />{/if}
</div>
