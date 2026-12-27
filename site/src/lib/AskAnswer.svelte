<script lang="ts">
  // Spec 077 C11: one answer. It lies over the last one: its ground spreads from where the question
  // was pressed, and the bubble flies up to be its heading. A `ghost` is only the words, unseen; they
  // keep the part as tall as its tallest answer, and are the whole of it without scripts, so they aren't inert.
  import { onMount } from "svelte";
  import PixelIcon, { SPRITES } from "$app_lib/PixelIcon.svelte";
  import AskDemo from "./AskDemo.svelte";
  import { ART, lay, picture } from "./askGround";
  import { link, type Question } from "./content/questions";
  import { hug } from "./hug";

  type Props = { ask: Question; colour: string; ghost?: boolean; live?: boolean; from?: DOMRect; press?: { x: number; y: number }; done?: () => void };
  let { ask, colour, ghost = false, live = true, from, press, done }: Props = $props();
  let el: HTMLElement;
  let canvas = $state<HTMLCanvasElement>();
  let screen = $state<HTMLElement>();
  let head: HTMLElement;
  let lit = $state(false);

  onMount(() => {
    if (ghost || !canvas) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let halt = () => {};
    let size = "";
    const paint = (spread: boolean) => {
      const box = el.getBoundingClientRect();
      const [w, h] = [Math.ceil(box.width / ART), Math.ceil(box.height / ART)];
      if (size === `${w} ${h}`) return;
      size = `${w} ${h}`;
      halt();
      const s = screen?.getBoundingClientRect();
      const hole = s && { x: Math.round((s.left - box.left) / ART), y: Math.round((s.top - box.top) / ART), w: Math.round(s.width / ART), h: Math.round(s.height / ART) };
      const at = spread && press ? { x: (press.x - box.left) / ART, y: (press.y - box.top) / ART } : undefined;
      halt = lay(canvas!, w, h, picture(w, h, colour, hole, ask.sprite && SPRITES[ask.sprite]), at, done);
      if (!at) done?.();
    };
    paint(!still);
    lit = true;
    if (from && !still) {
      const to = head.getBoundingClientRect();
      const [x, y] = [from.left - to.left, from.top - to.top];
      const duration = Math.min(640, 440 + Math.hypot(x, y) * 0.25);
      // Sideways first, then up, so it flies in a curve.
      head.parentElement!.animate([{ transform: `translateX(${x}px)` }, { transform: "none" }], { duration, easing: "cubic-bezier(0.3, 0.3, 0.1, 1)" });
      head.animate([{ transform: `translateY(${y}px) scale(${from.width / to.width})` }, { transform: "none" }], { duration, easing: "cubic-bezier(0.35, 0, 0.1, 1)" });
    }
    const ro = new ResizeObserver(() => paint(false));
    ro.observe(el);
    return () => {
      halt();
      ro.disconnect();
    };
  });
</script>

<article class="answer" class:ghost class:lit class:comes={from} class:plain={!ask.demo} style:--c={colour} inert={!ghost && !live} bind:this={el}>
  {#if !ghost}<canvas bind:this={canvas} aria-hidden="true"></canvas>{/if}
  <h3><span bind:this={head} {@attach hug}>{ask.q}</span></h3>
  <div class="words">
    <p>{#each ask.a.split(" ") as w, i (i)}<span style:--i={ask.demo ? 0 : i}>{w}</span>{" "}{/each}</p>
    <a href={link(ask)}>{"feature" in ask.to ? "How it works" : "The full answer"}<PixelIcon name="chev" size={12} accent="currentColor" /></a>
  </div>
  {#if ask.demo}
    <div class="screen" bind:this={screen}>{#if !ghost}<AskDemo demo={ask.demo} wait={from ? 900 : 0} {live} />{/if}</div>
  {/if}
</article>

<style>
  .answer {
    --pad: clamp(14px, 2.2vw, 28px);
    position: relative;
    isolation: isolate;
    grid-area: 1 / 1;
    display: grid;
    grid-template: "head head" auto "words screen" 1fr / minmax(0, 0.56fr) minmax(0, 1fr);
    gap: clamp(14px, 1.6vw, 20px) clamp(20px, 2.4vw, 32px);
    min-width: 0;
    padding: var(--pad);
    color: #1d0f21;
  }
  /* Until the canvas has drawn. */
  .answer:not(.lit, .comes) {
    border-radius: 15px;
    background: var(--c);
  }
  /* The ghosts keep the height, so an answer coming in never lays the page out again. */
  .answer:not(.ghost) {
    position: absolute;
    inset: 0;
    contain: size layout style;
  }
  .ghost {
    visibility: hidden;
  }
  canvas {
    position: absolute;
    left: 0;
    top: 0;
    max-width: none;
    image-rendering: pixelated;
  }
  h3 {
    position: relative;
    z-index: 2;
    grid-area: head;
    font-size: clamp(1.02rem, 2.7vw, 2.1rem);
  }
  /* The bubble it was in the row, in the same ems. */
  h3 span {
    display: block;
    width: fit-content;
    padding: var(--bubble-pad);
    border-radius: var(--bubble-round);
    background: #fff6dc;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.2;
    text-wrap: balance;
    transform-origin: 0 0;
  }
  .words {
    position: relative;
    grid-area: words;
    display: flex;
    flex-direction: column;
    align-items: start;
    justify-content: space-between;
    gap: 6px;
    padding-left: 4px;
    font-size: clamp(1.1rem, 1.65vw, 1.46rem);
    line-height: 1.4;
  }
  .plain .words {
    grid-column: 1 / -1;
    max-width: 64%;
    font: 700 clamp(1.45rem, 3.2vw, 2.7rem) / 1.2 var(--site-display);
    letter-spacing: -0.025em;
  }
  .words a {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    font: 700 1.06rem var(--site-display);
    letter-spacing: -0.01em;
    text-decoration-color: rgba(29, 15, 33, 0.5);
    text-underline-offset: 0.3em;
  }
  .words a:hover {
    text-decoration-color: currentColor;
  }
  .words a:focus-visible {
    outline-color: #1d0f21;
  }
  .screen {
    position: relative;
    grid-area: screen;
    container-type: inline-size;
    height: 408px;
    color: var(--parch);
  }
  .answer:not(.lit, .comes) .screen {
    border-radius: 12px;
    background: #0d0710;
  }

  /* The words and the screen's own things come in once the ground has passed under them. */
  .comes .words span,
  .comes .words a {
    animation: come 220ms calc(600ms + var(--i, 6) * 30ms) backwards;
  }
  .comes .screen {
    animation: come 260ms 540ms backwards;
  }
  @keyframes come {
    from {
      opacity: 0;
    }
  }

  @media (max-width: 820px) {
    .answer {
      grid-template: "head" auto "screen" auto "words" 1fr / minmax(0, 1fr);
      gap: 12px;
    }
    h3 {
      font-size: clamp(0.9rem, 5.4vw, 1.6rem);
    }
    h3 span {
      max-width: 15.6em;
      width: var(--hug, fit-content);
    }
    .screen {
      height: 400px;
    }
    .words {
      font-size: 1.02rem;
      line-height: 1.42;
    }
    .plain .words {
      max-width: none;
      font-size: clamp(1.45rem, 6.6vw, 2.2rem);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .answer.comes {
      animation: come 240ms;
    }
    .comes .words span,
    .comes .words a,
    .comes .screen {
      animation: none;
    }
  }
</style>
