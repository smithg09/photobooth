<script>
  import { fly } from 'svelte/transition';
  import { play } from './sound.js';
  let { go } = $props();
</script>

<main class="lobby" in:fly={{ y: 14, duration: 450 }}>
  <div class="sign">
    <i></i><i></i><i></i><i></i>
    <h1><span>Take a</span> photo strip</h1>
    <p>Four photos from your camera, printed on a strip you can decorate, save and share.</p>
  </div>
  <div class="row">
    <button class="push" onclick={() => { play('click'); go('studio'); }}>Step inside</button>
    <button class="key" onclick={() => { play('click'); go('wall'); }}>See your strips</button>
  </div>
</main>

<style>
  .lobby { position: absolute; left: clamp(20px, 3vw, 48px); bottom: clamp(22px, 4.5vh, 48px); width: min(372px, calc(100vw - 40px)); display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .sign { padding: 30px 32px 26px; }
  h1 { font: 400 76px/.9 var(--sign); text-transform: uppercase; letter-spacing: .035em; text-align: center; white-space: nowrap; }
  h1 span { display: block; font: 400 62px/.9 var(--script); text-transform: none; letter-spacing: 0; color: var(--ruby); text-shadow: 3px 3px 0 #dcc08f; rotate: -4deg; margin: 0 0 4px -90px; }
  p { font-size: 19px; line-height: 1.3; margin-top: 12px; text-align: center; text-wrap: balance; }
  .row { display: flex; gap: 12px; } .row .push { flex: 1; } .row > * { padding-inline: 20px; } .row .key { font-size: 23px; }
  @media (max-aspect-ratio: 17/20) {
    .lobby { left: 0; right: 0; bottom: 0; width: auto; padding: 0 18px max(22px, env(safe-area-inset-bottom)); gap: 18px; justify-items: center; }
    .sign { width: min(calc(100% - 8px), 372px); padding: 24px 28px 22px; } h1 { font-size: 68px; } h1 span { font-size: 54px; } .row { width: 100%; max-width: 420px; }
  }
  @media (max-width: 360px) { .row > * { padding-inline: 10px; } .row .push { font-size: 26px; } .row .key { font-size: 20px; padding-inline: 18px; } h1 { font-size: 54px; } h1 span { font-size: 46px; } .sign { padding-inline: 22px; } }
  @media (max-height: 620px) { h1 { font-size: 48px; } h1 span { font-size: 42px; } p { font-size: 17px; margin-top: 6px; } .sign { padding: 20px 26px; } .lobby { gap: 14px; } }
</style>
