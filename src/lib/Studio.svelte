<script>
  import { onMount } from 'svelte';
  import { fly, fade } from 'svelte/transition';
  import { choice, photos } from './store.js';
  import { FILMS, PAPERS, LAYOUT, paperById } from './papers.js';
  import { printSamples, samplePhotos, shrink, urlOf } from './printer.js';
  import { openCamera, cameraMessage, grab, seatView } from './camera.js';
  import { play } from './sound.js';
  let { go, stage } = $props();

  const RATIO = LAYOUT.pw / LAYOUT.ph;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let mode = $state($photos.length ? 'review' : 'setup'); // setup | shooting | review
  let shots = $state([...$photos]);
  let look = $state(0);        // photo shown large while reviewing
  let count = $state(0), pose = $state(0), white = $state(false);
  let cam = $state('asking');  // asking | on | error
  let problem = $state(''), notice = $state('');
  let tab = $state('film');
  let video = $state(), glass = $state(), files = $state(), swapFile = $state(), startBtn = $state();
  let device, run = 0, swapAt = -1, busy = false;

  const film = $derived(FILMS.find((f) => f.id === $choice.film));
  const filmAt = $derived(FILMS.findIndex((f) => f.id === $choice.film));
  const view = $derived(seatView($choice.seat));
  const faces = samplePhotos();

  /* ---- camera ---- */
  async function connect() {
    device?.close(); cam = 'asking'; problem = '';
    const mine = (device = openCamera());
    try {
      const s = await mine.ready;
      if (device !== mine) return;
      video.srcObject = s; await video.play().catch(() => {});
      s.getVideoTracks()[0].addEventListener('ended', () => { if (device === mine) { cam = 'error'; problem = 'The camera was disconnected.'; stop(); } });
      cam = 'on';
    } catch (e) { if (device === mine && e.message !== 'closed') { cam = 'error'; problem = cameraMessage(e); } }
  }

  onMount(() => {
    connect();
    const place = (r) => { if (glass && r) glass.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`; };
    stage?.on('glass', place);
    const picked = (e) => { if (e.detail === 'start' && mode === 'setup') start(); };
    addEventListener('booth-pick', picked);
    return () => { run++; device?.close(); device = null; stage?.on('glass', null); stage?.lamps(0); removeEventListener('booth-pick', picked); };
  });

  /* ---- paper samples, drawn with the real printer ---- */
  let samples = $state.raw({});
  let drawn = 0;
  $effect(() => {
    const { film: f, emoji, color } = $choice, src = mode === 'review' && shots.length === 4 ? [...shots] : faces, mine = ++drawn;
    const t = setTimeout(async () => {
      const got = await printSamples({ photos: src, film: f, emoji, color, papers: PAPERS.map((p) => p.id) }).catch(() => null);
      if (got && mine === drawn) samples = got;
    }, 120);
    return () => clearTimeout(t);
  });

  /* ---- shooting ---- */
  async function start(only = null) {
    if (mode === 'shooting' || busy) return;
    if (cam !== 'on') return connect();
    busy = true;
    const mine = ++run, todo = only === null ? [0, 1, 2, 3] : [only], back = [...shots];
    const alive = () => mine === run;
    const taken = only === null ? [] : [...shots];
    mode = 'shooting'; notice = ''; pose = todo[0]; count = 0;
    await Promise.all([stage?.coin(), stage?.goTo('shoot')]);
    busy = false;
    for (const i of todo) {
      if (!alive()) return;
      pose = i;
      for (let n = 4; n > 0; n--) {
        count = n; stage?.lamps(5 - n); play('tick'); await sleep(820); if (!alive()) return;
      }
      count = 0;
      let shot = await grab(video, $choice.seat, RATIO);
      for (let k = 0; !shot && k < 15; k++) { await sleep(100); if (!alive()) return; shot = await grab(video, $choice.seat, RATIO); }
      if (!shot) { shots = back; mode = back.length === 4 ? 'review' : 'setup'; notice = 'The camera didn\u2019t send a picture. Try again.'; stage?.lamps(0); stage?.goTo('studio'); return; }
      play('flash'); stage?.flash(); white = true; setTimeout(() => (white = false), 90);
      taken[i] = shot; shots = [...taken]; stage?.lamps(0);
      await sleep(1150);
    }
    if (!alive()) return;
    look = todo[0]; $photos = [...shots]; mode = 'review'; stage?.goTo('studio');
  }
  function stop() {
    if (mode !== 'shooting') return;
    run++; count = 0; stage?.lamps(0); stage?.goTo('studio'); busy = false;
    shots = [...$photos]; mode = shots.length === 4 ? 'review' : 'setup';
  }

  /* ---- own pictures ---- */
  const read = async (file) => urlOf(await shrink(file));
  async function upload(e) {
    const list = [...e.target.files].slice(0, 4); e.target.value = '';
    if (!list.length) return;
    try {
      const got = await Promise.all(list.map(read));
      notice = got.length < 4 ? `You chose ${got.length}. The last one fills the empty frames.` : '';
      while (got.length < 4) got.push(got.at(-1));
      shots = got; $photos = got; look = 0; mode = 'review';
    } catch { notice = 'One of those files isn\u2019t a picture this browser can read.'; }
  }
  async function swapIn(e) {
    const f = e.target.files[0]; e.target.value = ''; if (!f || swapAt < 0) return;
    try { const u = await read(f); shots[swapAt] = u; $photos = [...shots]; look = swapAt; notice = ''; } catch { notice = 'That file isn\u2019t a picture this browser can read.'; }
  }
  function shift(d) { const a = look, b = a + d; [shots[a], shots[b]] = [shots[b], shots[a]]; $photos = [...shots]; look = b; play('click'); }
  function discard() { shots = []; $photos = []; notice = ''; mode = 'setup'; play('peel'); }
  function seat(d) { const v = Math.max(-1, Math.min(1, $choice.seat + d)); if (v !== $choice.seat) { $choice.seat = v; stage?.seat(v * 2); } }
  function pickPaper(id) { $choice.paper = id; play('click'); }
</script>

<div class="glass" class:fallback={!stage} bind:this={glass}>
  <!-- svelte-ignore a11y_media_has_caption -->
  <video bind:this={video} playsinline muted autoplay aria-label="You, as the camera sees you" class:on={cam === 'on'} style:filter={film.css} style:transform="scaleX(-1) scale({view.zoom}) translateY({-view.shift * 100}%)"></video>
  {#if mode === 'review' && shots[look]}<img src={shots[look]} alt="Photo {look + 1} of 4" style:filter={film.css} in:fade={{ duration: 180 }} />{/if}
  {#if mode !== 'review' && cam !== 'on'}
    <div class="msg">
      {#if cam === 'asking'}<p>Say yes to the camera and you’ll see yourself here.</p>
      {:else}<p>{problem}</p><button class="key" onclick={connect}>Try again</button>{/if}
    </div>
  {/if}
  <div class="sheen"></div>
  {#if mode === 'shooting' && count}{#key count}<span class="num" aria-hidden="true">{count}</span>{/key}{/if}
</div>
{#if white}<div class="white" out:fade={{ duration: 420 }}></div>{/if}
<p class="sr" aria-live="assertive">{mode === 'shooting' ? (count === 4 ? `Photo ${pose + 1} of 4. Get ready.` : '') : ''}</p>

<input class="sr" tabindex="-1" aria-hidden="true" bind:this={files} type="file" accept="image/*" multiple onchange={upload} />
<input class="sr" tabindex="-1" aria-hidden="true" bind:this={swapFile} type="file" accept="image/*" onchange={swapIn} />

{#if mode === 'shooting'}
  <div class="live" in:fly={{ y: 20, duration: 300 }}>
    <ol aria-label="Photos taken">{#each [0, 1, 2, 3] as i}<li class:now={i === pose}>{#if shots[i]}<img src={shots[i]} alt="Photo {i + 1}" style:filter={film.css} />{/if}</li>{/each}</ol>
    <button class="key" onclick={stop}>Stop</button>
  </div>
{:else}
  <section class="plate" class:review={mode !== 'setup'} aria-label={mode === 'setup' ? 'Booth controls' : 'Your four photos'} in:fly={{ y: 24, duration: 320 }}>
    {#if mode === 'review'}
      <div class="contact">
        {#each shots as s, i}<button class:now={i === look} aria-pressed={i === look} aria-label="Photo {i + 1}" onclick={() => { look = i; play('click'); }}><img src={s} alt="" style:filter={film.css} /></button>{/each}
      </div>
      <div class="tools">
        <button class="key sm" disabled={look === 0} onclick={() => shift(-1)}>Move up</button>
        <button class="key sm" disabled={look === 3} onclick={() => shift(1)}>Move down</button>
        <button class="key sm" disabled={cam !== 'on'} onclick={() => start(look)}>Retake</button>
        <button class="key sm" onclick={() => { swapAt = look; swapFile.click(); }}>Replace</button>
      </div>
    {/if}

    <div class="tabs" role="group" aria-label="Settings">
      {#each [['film', 'Film'], ['paper', 'Paper'], ['label', 'Label']] as [id, name]}<button aria-pressed={tab === id} onclick={() => { tab = id; play('click'); }}>{name}</button>{/each}
    </div>

    <fieldset class="film mod" class:here={tab === 'film'}>
      <legend>Film</legend>
      <div class="selector">
        <button class="knob" type="button" tabindex="-1" aria-hidden="true" style:--a="{[-34, -12, 12, 34][filmAt]}deg" onclick={() => { $choice.film = FILMS[(filmAt + 1) % 4].id; play('click'); }}><span></span></button>
        <div class="stops">
          {#each FILMS as f}<label><input type="radio" name="film" value={f.id} bind:group={$choice.film} onchange={() => play('click')} /><b></b><span>{f.name}</span></label>{/each}
        </div>
      </div>
    </fieldset>

    <fieldset class="paper mod" class:here={tab === 'paper'}>
      <legend>Paper</legend><em>{paperById($choice.paper).name}</em>
      <div class="window">
        <div class="papers">
          {#each PAPERS as p}
            <label title={p.name}><input type="radio" name="paper" value={p.id} checked={$choice.paper === p.id} onchange={() => pickPaper(p.id)} /><span class="sr">{p.name}</span><i style:background={p.bg}>{#if samples[p.id]}<img src={urlOf(samples[p.id])} alt="" />{/if}</i></label>
          {/each}
        </div>
      </div>
      {#if $choice.paper === 'custom'}
        <div class="own">
          <label>Stamp <input class="field" size="3" maxlength="8" bind:value={$choice.emoji} /></label>
          <label>Paper colour <input type="color" bind:value={$choice.color} /></label>
        </div>
      {/if}
    </fieldset>

    <div class="label mod" class:here={tab === 'label'}>
      <label class="lab">Printed at the bottom<span class="tape"><input maxlength="30" placeholder="Nothing" bind:value={$choice.label} /></span></label>
      {#if mode === 'setup'}
        <div class="seat"><span>Seat</span>
          <div class="gauge" aria-hidden="true">{#each [-1, -0.5, 0, 0.5, 1] as v}<u class:now={$choice.seat === v}></u>{/each}</div>
          <button class="key sm" aria-label="Lower the seat" disabled={$choice.seat <= -1} onclick={() => seat(-0.5)}>Down</button><button class="key sm" aria-label="Raise the seat" disabled={$choice.seat >= 1} onclick={() => seat(0.5)}>Up</button></div>
      {/if}
    </div>

    {#if notice}<p class="notice" role="status">{notice}</p>{/if}

    <div class="go">
      {#if mode === 'setup'}
        <button class="push" bind:this={startBtn} disabled={cam !== 'on'} onclick={() => start()}>Take four photos</button>
        <button class="key" onclick={() => files.click()}>Use my own</button>
      {:else}
        <button class="push" onclick={() => { play('click'); go('darkroom'); }}>Develop strip</button>
        <button class="key" onclick={discard}>Start over</button>
      {/if}
    </div>
  </section>
{/if}

<style>
  .glass { position: absolute; overflow: hidden; background: #0b0d0c; border-radius: 2px; }
  .glass.fallback { left: calc((100vw - 500px) / 2); top: 110px; width: min(520px, calc(100vw - 580px)); aspect-ratio: 238/180; translate: -50% 0; outline: 14px solid #5d2c1a; }
  .glass video, .glass > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .glass video { opacity: 0; transition: opacity .7s; } .glass video.on { opacity: 1; }
  .sheen { position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 0 50px 8px rgba(10, 5, 0, .5), inset 0 5px 12px rgba(0, 0, 0, .6); background: linear-gradient(112deg, rgba(255, 244, 220, .1) 0 16%, transparent 16.4% 22%, rgba(255, 244, 220, .06) 22.4% 29%, transparent 29.4%); }
  .msg { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 16px; padding: 22px; text-align: center; font-size: 20px; line-height: 1.3; color: var(--cream); }
  .num { position: absolute; right: 12px; top: 4px; font: 400 clamp(84px, 13vh, 150px)/1 var(--sign); color: var(--cream); text-shadow: 0 3px 16px rgba(0, 0, 0, .7); animation: drop .22s ease-out; }
  @keyframes drop { from { transform: translateY(-14px); opacity: 0; } }
  .white { position: absolute; inset: 0; z-index: 9; background: #fffaf0; pointer-events: none; }
  @media (prefers-reduced-motion: reduce) { .white { opacity: .35; } .num { animation: none; } }

  /* Control fascia: cream enamel in a teak surround, each control its own piece of hardware */
  .plate {
    position: absolute; right: clamp(16px, 3vw, 48px); top: calc(50% + 30px); translate: 0 -50%; width: min(430px, 44vw); max-height: calc(100dvh - 92px); overflow: auto; scrollbar-width: none; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 18px 20px 0; color: var(--ink);
    border: 20px solid transparent; border-radius: 16px;
    background: radial-gradient(130% 90% at 25% 0, #f5ecd6, #e6d8b6 70%, #d5c296) padding-box, url('../assets/teak.webp') 30% 0 / 420px border-box;
    box-shadow: inset 0 0 0 2px #3b1f10, inset 0 3px 7px 2px rgba(60, 30, 5, .5), 0 0 0 1px #2c150a, 0 26px 50px rgba(0, 0, 0, .6);
  }
  .mod + .mod { border-top: 1px solid rgba(70, 40, 10, .35); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .7); padding-top: 14px; }
  .tabs { display: none; }
  legend, .lab, .seat > span { font: 400 25px/1 var(--sign); text-transform: uppercase; letter-spacing: .07em; color: #3a2412; text-shadow: 0 1px 0 #fff9; }
  legend { float: left; } legend + * { clear: both; }
  .paper em { float: right; clear: none; font: 600 17px/1 var(--body); background: #fffaf0; padding: 5px 10px; margin-top: -2px; box-shadow: 0 1px 2px rgba(60, 30, 0, .5); rotate: .8deg; } .paper em + * { clear: both; }

  .selector { display: grid; grid-template-columns: 128px 1fr; gap: 26px; align-items: center; padding-top: 6px; }
  .knob { --flute: repeating-conic-gradient(#0c0908 0 5deg, #43352b 8deg 9deg, #0c0908 12deg 15deg); width: 124px; height: 124px; border: 0; border-radius: 50%; display: grid; place-items: center; background: radial-gradient(circle, transparent 62%, #0008 63% 66%, transparent 67%), linear-gradient(160deg, #fbfaf4, #98958a 40%, #5f5d55 60%, #e3e0d5); box-shadow: 0 5px 9px rgba(50, 25, 0, .55), 0 1px 1px #0006; }
  .knob span { position: relative; width: 104px; height: 104px; border-radius: 50%; background: radial-gradient(circle at 50% 50%, #3a2b22 0 52%, #15100d 55%, transparent 56%), var(--flute); transform: rotate(var(--a)); transition: transform .28s cubic-bezier(.3, 1.5, .5, 1); box-shadow: 0 4px 6px #000a; }
  .knob span::before { content: ''; position: absolute; inset: 24px; border-radius: 50%; background: radial-gradient(circle at 38% 30%, #7a6250, #33261e 46%, #1a1310); transform: rotate(calc(var(--a) * -1)); transition: inherit; }
  .knob span::after { content: ''; position: absolute; right: 3px; top: 49px; width: 42px; height: 6px; border-radius: 3px; background: #f6ead0; box-shadow: 0 0 2px #000; }
  .stops { display: grid; } .stops label { position: relative; display: flex; align-items: center; gap: 12px; min-height: 36px; font: 400 25px/1 var(--sign); letter-spacing: .04em; text-transform: uppercase; cursor: pointer; }
  .stops input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; margin: 0; }
  .stops b { width: 17px; height: 17px; border-radius: 50%; background: radial-gradient(circle at 36% 30%, #a8694a, #4c1b10 60%); box-shadow: 0 0 0 2.5px #b9b5a8, 0 0 0 3.5px #5b5952, 0 2px 3px 2px rgba(50, 25, 0, .4); } .stops :checked + b { background: radial-gradient(circle at 40% 34%, #fff6d8, #ffb63d 45%, #e07b12); box-shadow: 0 0 0 2.5px #d9d5c8, 0 0 0 3.5px #5b5952, 0 0 13px 5px rgba(255, 165, 40, .6); }
  .stops :focus-visible ~ span, .tape:focus-within { outline: 3px solid #1f5f8f; outline-offset: 4px; border-radius: 2px; }

  /* Lit vending window: samples hang from a rail, the chosen one is pulled down */
  .window { border: 7px solid transparent; border-radius: 9px; margin-top: 10px; background: linear-gradient(#fff3cf, #d9b46c 9%, #6e4b22 34%, #2c1a0d) padding-box, linear-gradient(165deg, #fdfcf7, #98958a 25%, #55534c 50%, #dbd8cd 62%, #85827a) border-box; box-shadow: inset 0 0 0 1.5px #2a1a10, inset 0 9px 15px rgba(40, 15, 0, .6), 0 2px 4px rgba(50, 25, 0, .5); overflow: hidden; }
  .papers { display: flex; gap: 12px; overflow-x: auto; padding: 0 14px 22px; scrollbar-width: none; background: linear-gradient(transparent 9px, #f4f1e6 9px, #8d8a80 12px, #4b4942 14px, transparent 14px); }
  .papers label { position: relative; cursor: pointer; flex: none; padding-top: 7px; } .papers input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; margin: 0; }
  .papers i { display: block; position: relative; width: 50px; height: 150px; margin-top: 6px; box-shadow: 2px 5px 7px rgba(20, 8, 0, .65); transition: translate .22s cubic-bezier(.3, 1.4, .5, 1); filter: brightness(.86); } .papers img { width: 100%; height: 100%; display: block; }
  .papers i::before { content: ''; position: absolute; left: calc(50% - 5.5px); top: -8px; width: 11px; height: 13px; border-radius: 2px; background: linear-gradient(90deg, #7c5a22, #f0d38b 40%, #a37a35); box-shadow: 0 1px 2px #000a; z-index: 1; }
  .papers label:hover i { translate: 0 4px; } .papers :checked ~ i { translate: 0 12px; filter: none; outline: 3px solid var(--lamp); } .papers :focus-visible ~ i { outline: 3px solid #fff; outline-offset: 2px; }
  .own { display: flex; gap: 18px; margin-top: 10px; } .own label { display: flex; align-items: center; gap: 8px; } .own .field { width: 64px; text-align: center; background: #fffaf0; } .own input[type='color'] { width: 48px; height: 44px; padding: 2px; border: 0; background: #7a5820; border-radius: 4px; }

  .label { display: grid; gap: 14px; } .lab { display: grid; gap: 9px; }
  /* Punched label tape */
  .tape { display: block; } .tape input { display: block; width: 100%; height: 46px; border: 0; padding: 0 22px; color: #fff; font: 600 23px/1 var(--body); letter-spacing: .16em; text-shadow: 0 0 2px #fff8, 0 1px 1px #4d0006; background: linear-gradient(#c63a39, #9c1f24 24% 78%, #75151a); clip-path: polygon(0 0, 100% 0, calc(100% - 5px) 12%, 100% 25%, calc(100% - 5px) 37%, 100% 50%, calc(100% - 5px) 62%, 100% 75%, calc(100% - 5px) 88%, 100% 100%, 0 100%, 5px 88%, 0 75%, 5px 62%, 0 50%, 5px 37%, 0 25%, 5px 12%); outline: 0; } .tape input::placeholder { color: #f5c9bd; }
  .seat { display: flex; align-items: center; gap: 10px; } .gauge { display: flex; align-items: flex-end; gap: 7px; margin: 0 auto 0 8px; } .gauge u { width: 4px; height: 16px; background: #6b4a26; border-radius: 1px; } .gauge u:nth-child(3) { height: 22px; } .gauge u.now { background: var(--ruby); box-shadow: 0 0 0 2px #c3352f55; width: 7px; height: 28px; }
  .notice { font-size: 18px; line-height: 1.3; padding: 10px 12px; background: #fffaf0; box-shadow: 0 1px 3px rgba(60, 30, 0, .5); }
  /* stays in reach however far the plate is scrolled */
  .go { position: sticky; bottom: 0; z-index: 2; margin: 0 -20px; padding: 10px 20px 14px; background: linear-gradient(#e6d8b6, #dccb9f); box-shadow: 0 -1px 0 rgba(70, 40, 10, .35), inset 0 1px 0 #fff9; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; align-items: center; } .go .push { padding-inline: 6px; font-size: 27px; } .go .key { padding-inline: 19px; font-size: 21px; }
  .review .knob { zoom: .76; } .review .selector { grid-template-columns: 98px 1fr; } .review .stops label { min-height: 29px; font-size: 22px; } .review .papers i { width: 41px; height: 123px; }
  .contact { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; padding: 9px; background: #17110d; border-radius: 5px; box-shadow: inset 0 3px 7px #000, 0 1px 0 #fff9; }
  .contact button { padding: 0; border: 3px solid #efe4c8; background: none; aspect-ratio: 238/180; } .contact button.now { outline: 3px solid var(--lamp); outline-offset: 1px; } .contact button:focus-visible { outline: 3px solid #fff; }
  .contact img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .tools { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; } .tools .key { padding-inline: 2px; font-size: 18px; letter-spacing: .02em; background: linear-gradient(176deg, #f0d898, #cda457 32%, #b98d42 62%, #dcb870); }

  .live { position: absolute; right: clamp(16px, 4vw, 70px); top: 50%; translate: 0 -50%; display: grid; gap: 18px; justify-items: center; }
  .live ol { display: grid; gap: 7px; padding: 9px; background: #f5efe2; box-shadow: 0 10px 30px rgba(0, 0, 0, .5); list-style: none; rotate: 1.2deg; }
  .live li { height: clamp(54px, 11vh, 100px); aspect-ratio: 238/180; background: #cfc3a8; } .live li.now { outline: 3px solid var(--ruby); } .live img { width: 100%; height: 100%; object-fit: cover; display: block; }

  @media (max-height: 760px) and (min-width: 761px) { .knob { zoom: .76; } .selector { grid-template-columns: 98px 1fr; padding-top: 0; } .stops label { min-height: 27px !important; font-size: 21px; } .mod + .mod { padding-top: 8px !important; } .papers { padding-bottom: 16px; } }
  @media (max-width: 360px) { .go .push { font-size: 22px !important; } }
  @media (max-height: 840px) { .plate { gap: 10px; padding-top: 14px; border-width: 15px; } .papers i { width: 41px; height: 123px; } .stops label { min-height: 31px; } .mod + .mod { padding-top: 10px; } }
  @media (max-aspect-ratio: 17/20), (max-width: 760px) {
    .go { margin: 0 -16px; padding: 10px 16px max(14px, env(safe-area-inset-bottom)); }
    .plate { left: 0; right: 0; bottom: 0; top: auto; translate: none; width: auto; max-height: 52dvh; gap: 10px; padding: 10px 16px 0; border-width: 14px 0 0; border-radius: 14px 14px 0 0; }
    .glass.fallback { left: 50%; top: 92px; width: min(74vw, 420px); }
    .plate.review { max-height: 58dvh; }
    .tabs { display: grid; grid-template-columns: repeat(3, 1fr); border-bottom: 2px solid #b99b62; }
    .tabs button { background: none; border: 0; min-height: 44px; font: 400 25px/1 var(--sign); text-transform: uppercase; letter-spacing: .06em; color: #6d5334; } .tabs [aria-pressed='true'] { color: var(--ink); box-shadow: 0 3px var(--ruby); }
    .mod { display: none; border: 0 !important; box-shadow: none !important; padding: 0 !important; } .here { display: block; } .label.here { display: grid; }
    .film legend, .paper legend { display: none; } .paper em { float: none; display: inline-block; }
    .selector { grid-template-columns: 112px 1fr; padding: 0 0 0 14px; } .stops label { min-height: 33px; }
    .papers i { width: 37px; height: 111px; } .window { margin-top: 7px; }
    .contact { grid-template-columns: repeat(4, 62px); justify-content: center; justify-self: center; padding: 6px; }
    .live { left: 0; right: 0; top: auto; bottom: 22px; translate: none; gap: 14px; } .live ol { grid-auto-flow: column; rotate: none; } .live li { height: 56px; }
  }
</style>
