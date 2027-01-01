<script>
  import { onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import { getRecentStrips, clearAllStrips, deleteStrip } from './strip-db.js';
  import { play } from './sound.js';
  import { urlOf } from './printer.js';
  let { go, onchange } = $props();
  let strips = $state(null), asking = $state(false), failed = $state(false), gone = $state('');

  onMount(load);
  async function load() { try { strips = await getRecentStrips(60); } catch { strips = []; failed = true; } }
  const day = (t) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(t);
  async function takeDown(s) { await deleteStrip(s.id); play('peel'); strips = strips.filter((x) => x.id !== s.id); gone = `Strip from ${day(s.createdAt)} taken down.`; onchange?.(); }
  async function clear() { await clearAllStrips(); play('peel'); strips = []; asking = false; onchange?.(); }
  const tilt = (i) => [1.6, -1.2, 0.7, -2, 1.1, -0.5][i % 6];
</script>

<main class="wall" in:fly={{ y: 12, duration: 350 }}>
  <p class="sr" role="status">{gone}</p>
  {#if strips?.length}
    <h1 class="sr">Your strips</h1>
    <ul>
      {#each strips as s, i (s.id)}
        <li style:rotate="{tilt(i)}deg">
          <a href="#/result/{s.id}" aria-label="Open the strip from {day(s.createdAt)}"><img src={urlOf(s.thumb)} alt="" loading="lazy" decoding="async" /></a>
          <b class="pin p{i % 3}"></b>
          <button class="key sm" aria-label="Take down the strip from {day(s.createdAt)}" onclick={() => takeDown(s)}>Take down</button>
        </li>
      {/each}
    </ul>
    <div class="foot">
      {#if asking}<p>Delete all {strips.length} saved strips? This can’t be undone.</p><button class="push" onclick={clear}>Delete all</button><button class="key" onclick={() => (asking = false)}>Keep them</button>
      {:else}<button class="push" onclick={() => go('studio')}>Take another</button><button class="key" onclick={() => (asking = true)}>Empty the case</button>{/if}
    </div>
  {:else if strips}
    <div class="note"><b class="pin p0"></b><h1>{failed ? 'The case is stuck' : 'Nothing up yet'}</h1><p>{failed ? 'This browser is blocking saved data, so strips can’t be kept here.' : 'Every strip you take gets pinned here, in this browser only.'}</p><button class="push" onclick={() => go('studio')}>Take the first one</button></div>
  {/if}
</main>

<style>
  .wall { position: absolute; inset: 0; display: grid; grid-template-rows: 1fr auto; padding-top: 84px; }
  ul { list-style: none; display: flex; gap: clamp(26px, 4vw, 60px); overflow-x: auto; padding: 24px clamp(24px, 6vw, 90px); align-items: center; }
  ul::before, ul::after { content: ''; margin: auto; }
  li { position: relative; flex: none; display: grid; justify-items: center; transition: translate .2s; } li:hover { translate: 0 -4px; }
  li a { display: block; } li img { display: block; height: min(64dvh, 680px); width: auto; filter: drop-shadow(0 12px 12px rgba(30, 12, 0, .55)); }
  li a:focus-visible { outline: 3px solid #fff; outline-offset: 5px; }
  li button { margin-top: 12px; }
  .pin { position: absolute; left: 50%; top: 3px; width: 17px; height: 17px; margin-left: -8px; border-radius: 50%; background: radial-gradient(circle at 34% 28%, #ffb9a8, #b3231f 38%, #61100e); box-shadow: 2px 7px 6px rgba(30, 10, 0, .5); pointer-events: none; }
  .p1 { background: radial-gradient(circle at 34% 28%, #fff3c9, #c79a4e 40%, #6d4d1c); } .p2 { background: radial-gradient(circle at 34% 28%, #a8cdbd, #2f5d4e 40%, #12291f); }
  .foot { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; align-items: center; padding: 0 16px max(26px, env(safe-area-inset-bottom)); }
  .foot p { font-size: 20px; background: #f4ead2; color: var(--ink); padding: 9px 14px; border-radius: 3px; }
  .note { position: relative; align-self: center; justify-self: center; width: min(350px, 86vw); padding: 44px 30px 30px; background: #f4ead2; color: var(--ink); rotate: -1.4deg; box-shadow: 0 16px 26px rgba(30, 12, 0, .5); display: grid; gap: 12px; }
  .note .pin { top: 14px; } .note h1 { font: 400 56px/.9 var(--sign); text-transform: uppercase; } .note p { font-size: 20px; line-height: 1.35; } .note .push { justify-self: start; margin-top: 6px; }
  @media (max-width: 480px) { .foot { flex-wrap: nowrap; gap: 10px; } .foot:has(p) { flex-wrap: wrap; } .foot .push { font-size: 26px; padding-inline: 16px; } .foot .key { font-size: 21px; padding-inline: 18px; } }
</style>
