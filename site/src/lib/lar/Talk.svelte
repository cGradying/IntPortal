<script lang="ts">
  // Spec 058 C12, 059 C1 and C2, 077 C23: LAR talks. The app's own lines, a few by himself and the next one on
  // every tap; what each is about comes out of the phone in blocks and stands over his head. He himself is drawn
  // with the phone; whoever draws that puts `.talk` at the top of his head and says how big he is (`--k`).
  import { onMount } from "svelte";
  import { animate } from "$app_lib/quiet";
  import { cue } from "../sound/sound.svelte";
  import { lar } from "./now.svelte";
  import { own, talk } from "./talk";
  import { draw, sculptor } from "./voxels";

  /** Canvas px a block, and the canvas in blocks: room for the way out of the phone. */
  const U = 14;
  const [BW, BH] = [19, 13];
  const [SHOWS, RESTS] = [4800, 3600];

  let root: HTMLElement;
  let canvas: HTMLCanvasElement;
  let said = $state(0);
  let heard = $state("");
  let timer = 0;
  let turn = 0;
  let tapped = false;
  let still = false;
  const blocks = sculptor();
  /** Where the phone is from the middle of the sculpture, in blocks. */
  const door = (): [number, number, number] => [6.5, -2.5, 0];

  function say(i: number) {
    said = i;
    lar.says = true;
    lar.form = talk[i].form;
    cue({ is: "lar", long: talk[i].text.length });
    if (lar.form) cue({ is: "build" });
    blocks.become(lar.form, performance.now(), door(), still);
    clearTimeout(timer);
    timer = window.setTimeout(hush, SHOWS + talk[i].text.length * 22);
  }
  function hush() {
    lar.says = lar.asked = false;
    lar.form = null;
    blocks.become(null, performance.now(), door(), still);
    if (!tapped) timer = window.setTimeout(next, RESTS);
  }
  function next() {
    if (tapped || turn >= own.length) return;
    // Nobody is looking, there is no room for it, or the page has moved on: he waits.
    if (document.hidden || root.style.opacity !== "1" || root.dataset.tight) return void (timer = window.setTimeout(next, 1000));
    say(own[turn++]);
  }
  function tap() {
    tapped = lar.asked = true;
    say((said + 1) % talk.length);
    heard = talk[said].text;
  }

  onMount(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    still = reduce.matches;
    const change = () => (still = reduce.matches);
    reduce.addEventListener("change", change);
    const dpr = Math.min(2, devicePixelRatio || 1);
    [canvas.width, canvas.height] = [BW * U * dpr, BH * U * dpr];
    const ctx = canvas.getContext("2d")!;
    let clean = true;
    const stop = animate((now) => {
      const none = blocks.gone(now);
      if (none && clean) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, BW * U, BH * U);
      clean = none;
      if (none) return;
      const t = still ? 0.6 : now / 1000;
      draw(ctx, blocks.at(still ? Infinity : now), (BW * U) / 2, (BH * U) / 2 + (still ? 0 : Math.sin(t * 1.7) * 3), U, 0.55 * Math.sin(t * 0.8) - 0.12, 0.42);
    }, () => canvas);
    if (!still) timer = window.setTimeout(next, 2600);
    return () => {
      clearTimeout(timer);
      stop();
      reduce.removeEventListener("change", change);
      [lar.says, lar.asked, lar.form] = [false, false, null];
    };
  });
</script>

<div class="talk" class:says={lar.says} class:shape={lar.form} bind:this={root}>
  <canvas bind:this={canvas} style:width="{BW * U}px" style:height="{BH * U}px" aria-hidden="true"></canvas>
  <p class="slab" aria-hidden="true">{#key said}<span>{talk[said].text}</span>{/key}</p>
  <button aria-label="LAR, say something" onclick={tap}></button>
  <!-- Only lines the visitor asked for are read out; this region is live from the start. -->
  <span class="sr" aria-live="polite">{heard}</span>
</div>

<style>
  .talk {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
  }
  canvas {
    position: absolute;
    left: 0;
    top: 0;
    max-width: none;
    /* The middle of its room, 124 px high; `--rise` is where that starts. */
    transform: translate(-50%, -50%) translate(var(--aside, 0px), calc(var(--rise, -148px) + 62px));
    pointer-events: none;
  }
  /* Beside him, its tail at his cheek. */
  .slab {
    position: absolute;
    right: calc(64px * var(--k, 1));
    top: calc(52px * var(--k, 1) + var(--drop, 0px));
    width: max-content;
    max-width: var(--room, 264px);
    padding: 11px 16px 12px;
    background: #fff6dc;
    color: #1d0f21;
    font-weight: 600;
    font-size: 1.06rem;
    line-height: 1.32;
    text-wrap: balance;
    opacity: 0;
    transform: translate(14px, -50%) scale(0.94);
    transform-origin: 100% 50%;
    transition: opacity 140ms ease-out, transform 140ms ease-out;
    clip-path: polygon(0 4px, 4px 4px, 4px 0, calc(100% - 12px) 0, calc(100% - 12px) 4px, calc(100% - 8px) 4px, calc(100% - 8px) calc(50% - 8px), calc(100% - 4px) calc(50% - 8px), calc(100% - 4px) calc(50% - 4px), 100% calc(50% - 4px), 100% calc(50% + 4px), calc(100% - 4px) calc(50% + 4px), calc(100% - 4px) calc(50% + 8px), calc(100% - 8px) calc(50% + 8px), calc(100% - 8px) calc(100% - 4px), calc(100% - 12px) calc(100% - 4px), calc(100% - 12px) 100%, 4px 100%, 4px calc(100% - 4px), 0 calc(100% - 4px));
    padding-right: 24px;
  }
  .says .slab {
    opacity: 1;
    transform: translate(0, -50%);
    transition: opacity 160ms ease-out, transform 420ms var(--ease-spring);
  }
  button {
    position: absolute;
    left: calc(-60px * var(--k, 1));
    top: calc(-14px * var(--k, 1));
    width: calc(120px * var(--k, 1));
    height: calc(118px * var(--k, 1));
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    pointer-events: auto;
  }
  /* On a small screen he is under what he says, and it under what it is about. */
  :global(.stacked) .slab {
    right: auto;
    left: calc(var(--left, 0px));
    top: calc(-10px + var(--drop, 0px));
    max-width: var(--room, 160px);
    padding: 9px 12px 18px;
    font-size: 0.95rem;
    transform: translateY(calc(-100% + 10px)) scale(0.94);
    transform-origin: 60% 100%;
    clip-path: polygon(0 4px, 4px 4px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 4px, 100% 4px, 100% calc(100% - 12px), calc(100% - 4px) calc(100% - 12px), calc(100% - 4px) calc(100% - 8px), calc(var(--tail, 60px) + 8px) calc(100% - 8px), calc(var(--tail, 60px) + 8px) calc(100% - 4px), calc(var(--tail, 60px) + 4px) calc(100% - 4px), calc(var(--tail, 60px) + 4px) 100%, calc(var(--tail, 60px) - 4px) 100%, calc(var(--tail, 60px) - 4px) calc(100% - 4px), calc(var(--tail, 60px) - 8px) calc(100% - 4px), calc(var(--tail, 60px) - 8px) calc(100% - 8px), 4px calc(100% - 8px), 4px calc(100% - 12px), 0 calc(100% - 12px));
  }
  :global(.stacked) .says .slab {
    transform: translateY(-100%);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (prefers-reduced-motion: reduce) {
    .slab,
    .says .slab {
      transition: opacity 160ms;
    }
  }
</style>
