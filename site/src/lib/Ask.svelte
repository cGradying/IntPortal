<script lang="ts">
  // Spec 077 C11: you ask, it shows you. This part is a room of its own, edge to edge: a sheet of dotted paper, the
  // one light place on a dark page. The questions are bubbles in four rows that slide as the page
  // scrolls and by hand; the one picked flies up and becomes the heading of its answer.
  import { onMount, tick } from "svelte";
  import PixelIcon from "$app_lib/PixelIcon.svelte";
  import AskAnswer from "./AskAnswer.svelte";
  import { QUESTIONS, ROWS, type Bubble } from "./content/questions";
  import { hug } from "./hug";
  import { cue } from "./sound/sound.svelte";

  type Shown = Bubble & { id: number; from?: DOMRect; press?: { x: number; y: number } };
  /** The answers on the stage: the last one, over those it hasn't covered yet. */
  let shown = $state.raw<Shown[]>([{ id: 0, ...ROWS[0][0] }]);
  const now = $derived(shown[shown.length - 1]);
  /** The topic whose questions are gathered, or none. */
  let topic = $state(-1);
  const rows = $derived(ROWS.map((r) => [...r].sort((a, b) => Number(b.topic === topic) - Number(a.topic === topic))));
  let said = $state("");
  let stage: HTMLElement;
  let list: HTMLElement;
  let near = false;
  let still = false;

  function pick(b: Bubble, e: MouseEvent) {
    if (b.ask === now.ask) return;
    const from = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect();
    // A pick by key has no place, so it spreads from the bubble.
    const press = e.detail ? { x: e.clientX, y: e.clientY } : { x: from.left + from.width / 2, y: from.top + from.height / 2 };
    shown = [...shown, { ...b, id: now.id + 1, from, press }];
    said = `${b.ask.q} ${b.ask.a}`;
    cue({ is: "note", at: b.topic / (QUESTIONS.length - 1), loud: 1.5 });
    stage.scrollIntoView({ block: "nearest", behavior: still ? "instant" : "smooth" });
  }

  /** The topic's questions come to the front of their rows. */
  async function gather(t: number) {
    const all = [...list.querySelectorAll<HTMLElement>("label")];
    const was = new Map(all.map((l) => [l, l.getBoundingClientRect().left]));
    topic = topic === t ? -1 : t;
    await tick();
    for (const row of list.children) row.scrollLeft = 0;
    if (still) return;
    for (const [l, x] of was) l.animate([{ transform: `translateX(${x - l.getBoundingClientRect().left}px)` }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(0.5, 0, 0.1, 1)" });
  }

  /** Left and right go along the rows, up and down to the nearest bubble of the next one. */
  function keys(e: KeyboardEvent) {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
    if ((!dx && !dy) || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (e.repeat) return;
    const at = e.target as HTMLInputElement;
    const of = (el: Element) => [...el.querySelectorAll("input")];
    const mid = (el: Element) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
    const all = of(list);
    const lines = [...list.children];
    const line = lines[(lines.findIndex((r) => r.contains(at)) + dy + lines.length) % lines.length];
    const to = dx ? all[(all.indexOf(at) + dx + all.length) % all.length] : of(line).sort((a, b) => Math.abs(mid(a) - mid(at)) - Math.abs(mid(b) - mid(at)))[0];
    to.focus({ preventScroll: true });
    to.click();
    const row = to.closest<HTMLElement>(".row")!;
    const [r, b] = [row.getBoundingClientRect(), to.getBoundingClientRect()];
    if (b.left < r.left + 16 || b.right > r.right - 16) row.scrollBy({ left: mid(to) - mid(row), behavior: still ? "instant" : "smooth" });
  }

  /** A mouse drags a row the way a finger does. */
  function drag(e: PointerEvent) {
    if (e.pointerType !== "mouse" || e.button) return;
    const row = e.currentTarget as HTMLElement;
    const off = new AbortController();
    let [x, far, speed, when] = [e.clientX, 0, 0, 0];
    const glide = () => {
      row.scrollLeft -= speed;
      speed *= 0.94;
      if (Math.abs(speed) > 0.4) requestAnimationFrame(glide);
    };
    const end = () => (off.abort(), row.classList.remove("held"));
    addEventListener("pointercancel", end, off);
    addEventListener("pointermove", (m) => {
      if (!m.buttons) return end();
      const d = m.clientX - x;
      far += Math.abs(d);
      if (far < 5) return;
      row.classList.add("held");
      row.scrollLeft -= d;
      [x, speed, when] = [m.clientX, d, m.timeStamp];
    }, off);
    addEventListener("pointerup", (u) => {
      off.abort();
      if (far < 5) return;
      // The click that ends a drag picks nothing. It comes at once, or not at all.
      const none = (c: Event) => (c.preventDefault(), c.stopPropagation());
      addEventListener("click", none, true);
      setTimeout(() => (removeEventListener("click", none, true), row.classList.remove("held")));
      if (!still && u.timeStamp - when < 60) glide();
    }, off);
  }

  onMount(() => {
    still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lines = [...list.children] as HTMLElement[];
    // One pressed before the page was ready, or kept by the browser from last time, has no answer here.
    list.querySelectorAll("input").forEach((i, n) => (i.checked = !n));
    // Every other row starts at its end and slides the other way.
    lines.forEach((r, i) => i % 2 && (r.scrollLeft = r.scrollWidth));
    let y = scrollY;
    let owed = 0;
    const slide = () => {
      const d = scrollY - y;
      y = scrollY;
      if (!near || still || topic >= 0) return;
      owed += Math.max(-160, Math.min(160, d)) * 0.32;
      const step = Math.trunc(owed);
      owed -= step;
      if (step) lines.forEach((r, i) => (r.scrollLeft += i % 2 ? -step : step));
    };
    addEventListener("scroll", slide, { passive: true });
    const io = new IntersectionObserver(([e]) => (near = e.isIntersecting));
    io.observe(list);
    return () => {
      removeEventListener("scroll", slide);
      io.disconnect();
    };
  });
</script>

<svelte:head>
  <noscript>
    <style>
      .ask .rows, .ask .tabs, .ask .answer:not(.ghost), .ask .top p { display: none !important; }
      .ask .stage { grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 10px; }
      .ask .ghost { visibility: visible !important; grid-area: auto !important; display: block !important; border-radius: 15px; background: var(--c); }
      .ask .ghost .words { max-width: 60ch !important; margin-top: 12px; font: 1.1rem/1.5 var(--site-body) !important; letter-spacing: 0 !important; }
    </style>
  </noscript>
</svelte:head>

<section class="ask" data-sound="ask" aria-labelledby="q-h">
  <div class="wrap">
    <div class="top">
      <h2 id="q-h">What do you want to know?</h2>
      <p>Pick a question, then try the answer.</p>
    </div>
    <div class="stage" bind:this={stage}>
      {#each QUESTIONS as t (t.name)}{#each t.ask as ask (ask.q)}<AskAnswer {ask} colour={t.colour} ghost />{/each}{/each}
      {#each shown as s (s.id)}
        <AskAnswer ask={s.ask} colour={QUESTIONS[s.topic].colour} from={s.from} press={s.press} live={s === now} done={() => (shown = shown.filter((o) => o.id >= s.id))} />
      {/each}
    </div>
    <p class="sr" aria-live="polite">{said}</p>
  </div>
  <div class="rows" class:gathered={topic >= 0} role="radiogroup" aria-labelledby="q-h" tabindex="-1" bind:this={list} onkeydown={keys}>
    {#each rows as row, r (r)}
      <!-- Not a stop for Tab, which browsers make of a box that scrolls. -->
      <!-- svelte-ignore a11y_no_static_element_interactions: the drag is a shortcut; every question is a radio button -->
      <div class="row" tabindex="-1" onpointerdown={drag}>
        {#each row as b (b.ask.q)}
          <label {@attach hug} class:its={b.topic === topic} style:--c={QUESTIONS[b.topic].colour}><input type="radio" name="ask" checked={b.ask === now.ask} onclick={(e) => pick(b, e)} />{b.ask.q}</label>
        {/each}
      </div>
    {/each}
  </div>
  <div class="wrap foot">
    <div class="tabs" role="group" aria-label="Gather the questions about">
      {#each QUESTIONS as t, i (t.name)}
        <button aria-pressed={i === topic} style:--c={t.colour} onclick={() => gather(i)}><i></i>{t.name}</button>
      {/each}
    </div>
    <a class="more" href="/features">Every feature<PixelIcon name="chev" size={12} /></a>
  </div>
</section>

<style>
  .ask {
    --bubble-pad: 0.83em 1.15em;
    --bubble-round: 1.25em 1.25em 1.25em 0.3em;
    --paper: #fff3d3;
    --ink: #1d0f21;
    --tile: clamp(7px, 0.84vw, 13px);
    --edge: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 12' shape-rendering='crispEdges'%3E%3Cpath d='M0 0h1v1h-1zM2 2h1v1h-1zM6 2h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM1 5h1v1h-1zM5 5h1v1h-1zM0 6h1v1h-1zM2 6h1v1h-1zM4 6h1v1h-1zM6 6h1v1h-1zM1 7h1v1h-1zM3 7h1v1h-1zM5 7h1v1h-1zM7 7h1v1h-1zM0 8h1v1h-1zM1 8h1v1h-1zM2 8h1v1h-1zM3 8h1v1h-1zM4 8h1v1h-1zM5 8h1v1h-1zM6 8h1v1h-1zM1 9h1v1h-1zM3 9h1v1h-1zM5 9h1v1h-1zM7 9h1v1h-1zM0 10h1v1h-1zM1 10h1v1h-1zM2 10h1v1h-1zM3 10h1v1h-1zM4 10h1v1h-1zM5 10h1v1h-1zM6 10h1v1h-1zM7 10h1v1h-1zM1 11h1v1h-1zM2 11h1v1h-1zM3 11h1v1h-1zM5 11h1v1h-1zM6 11h1v1h-1zM7 11h1v1h-1z' fill='%23fff3d3'/%3E%3C/svg%3E");
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 100svh;
    margin-block: calc(clamp(88px, 14vh, 150px) + 12 * var(--tile));
    padding-block: clamp(44px, 6svh, 88px);
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Crect x='8' y='8' width='3' height='3' fill='%237a1128' fill-opacity='.13'/%3E%3C/svg%3E") 0 0 / 20px 20px var(--paper);
    color: var(--ink);
  }
  /* The page's dark gives way to it in tiles, and comes back the same way. */
  .ask::before,
  .ask::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(100% - 1px);
    height: calc(12 * var(--tile));
    background: var(--edge) 0 0 / calc(8 * var(--tile)) 100% repeat-x;
    pointer-events: none;
  }
  .ask::after {
    top: calc(100% - 1px);
    bottom: auto;
    transform: scaleY(-1);
  }
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px 40px;
    margin-bottom: clamp(20px, 3vw, 32px);
  }
  h2 {
    font-size: clamp(2rem, 4.6vw, 3.4rem);
    letter-spacing: -0.035em;
  }
  .top p {
    font-size: 1.2rem;
    color: rgba(29, 15, 33, 0.78);
  }
  /* Above the rows, so a bubble on its way up passes over them. */
  .stage {
    position: relative;
    z-index: 1;
    display: grid;
    scroll-margin: -18px 0 12px;
  }
  .rows {
    display: grid;
    gap: 10px;
    margin-top: 16px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding-inline: max(var(--site-gutter), (100% - var(--site-max)) / 2);
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    cursor: grab;
    user-select: none;
    -webkit-user-select: none;
  }
  .row::-webkit-scrollbar {
    display: none;
  }
  .row:global(.held),
  .row:global(.held) input {
    cursor: grabbing;
  }
  label {
    position: relative;
    flex: none;
    padding: var(--bubble-pad);
    border-radius: var(--bubble-round);
    background: color-mix(in srgb, var(--c) 78%, var(--paper));
    color: var(--ink);
    font: 700 clamp(1.04rem, 1.45vw, 1.5rem) / 1.2 var(--site-display);
    letter-spacing: -0.02em;
    text-wrap: balance;
    transition: background var(--t-quick) var(--ease);
  }
  label:hover {
    background: var(--c);
  }
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .gathered label {
    background: color-mix(in srgb, var(--c) 24%, var(--paper));
    color: rgba(29, 15, 33, 0.78);
  }
  .gathered .its {
    z-index: 1;
    background: var(--c);
    color: var(--ink);
  }
  .gathered .its:hover {
    background: color-mix(in srgb, var(--c) 82%, #fff);
  }
  /* The one that flew up leaves its place open. */
  label:has(:checked),
  .gathered label:has(:checked) {
    background: transparent;
    color: var(--ink);
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--c) 72%, var(--ink));
    transition: none;
  }
  label:has(:focus-visible) {
    outline: 3px solid var(--ink);
    outline-offset: -3px;
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 24px;
    margin-top: 16px;
  }
  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .tabs button {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    border-radius: 10px;
    background: none;
    box-shadow: inset 0 0 0 1px rgba(29, 15, 33, 0.3);
    color: var(--ink);
    font: 600 1rem/1.15 var(--site-display);
    text-align: left;
    cursor: pointer;
    transition: background var(--t-quick) var(--ease);
  }
  .tabs i {
    flex: none;
    width: 9px;
    height: 9px;
    background: var(--c);
  }
  .tabs button:hover {
    background: rgba(29, 15, 33, 0.07);
  }
  .tabs button[aria-pressed="true"] {
    background: var(--c);
    box-shadow: none;
    color: #1d0f21;
  }
  .tabs [aria-pressed="true"] i {
    background: #1d0f21;
  }
  .ask :global(:focus-visible) {
    outline-color: var(--ink);
  }
  .more {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    text-decoration-color: rgba(122, 17, 40, 0.6);
    font-family: var(--site-display);
    font-weight: 600;
  }
  @media (max-width: 820px) {
    label {
      max-width: 15.6em;
      width: var(--hug, auto);
      font-size: 0.92rem;
    }
    .rows,
    .row {
      gap: 8px;
    }
    .rows,
    .foot {
      margin-top: 12px;
    }
    .tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      width: 100%;
    }
    .tabs button {
      min-height: 48px;
      padding: 0 12px;
      font-size: 0.94rem;
    }
  }
  /* Held still, the rows are one plain list. */
  @media (prefers-reduced-motion: reduce) {
    .rows {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      width: min(var(--site-max), 100% - 2 * var(--site-gutter));
      margin-inline: auto;
    }
    .row {
      display: contents;
    }
    .its {
      order: -1;
    }
  }
</style>
