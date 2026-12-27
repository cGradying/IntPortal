<script lang="ts">
  // 077 C5: one card's chance of being remembered over a month, with and without the app's
  // reviews. The slider is the hover, the touch and the keyboard way to read it.
  import { onMount } from "svelte";
  import { DAYS, once, percent, reviewed, REVIEWS } from "./content/memory";

  const W = 640;
  const H = 300;
  const L = 56;
  const R = 16;
  const T = 14;
  const B = 34;
  const x = (day: number) => L + (day / DAYS) * (W - L - R);
  const y = (chance: number) => T + (1 - chance) * (H - T - B);
  const path = (f: (d: number) => number, from: number, to: number) =>
    Array.from({ length: 25 }, (_, i) => from + ((to - from) * i) / 24).map((d) => `${x(d).toFixed(1)} ${y(f(d)).toFixed(1)}`);

  const plain = "M" + path(once, 0, DAYS).join("L");
  // Each stretch ends just before the next answer, so the line steps straight back up.
  const kept = "M" + REVIEWS.flatMap((r, i) => path((d) => reviewed(Math.min(d, (REVIEWS[i + 1]?.day ?? DAYS + 1) - 1e-6)), r.day, REVIEWS[i + 1]?.day ?? DAYS)).join("L");
  const rows = [0, 3, 7, 14, 21, 30];

  let day = $state(DAYS);
  const asked = $derived(["with no reviews yet", "with one review", "with two reviews"][REVIEWS.filter((r) => r.day > 0 && r.day <= day).length]);
  let el: HTMLElement;
  let drawn = $state(true);
  onMount(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || el.getBoundingClientRect().top < innerHeight) return;
    drawn = false;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && ((drawn = true), io.disconnect()), { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  });
</script>

<figure class="memory" class:drawn bind:this={el}>
  <div class="ends">
    <p><strong>{percent(reviewed(day))}</strong> <span><i class="kept"></i>{asked}</span></p>
    <p><strong class="dim">{percent(once(day))}</strong> <span><i></i>without</span></p>
  </div>
  <svg viewBox="0 0 {W} {H}" aria-hidden="true">
    {#each [0, 0.5, 1] as c (c)}
      <line class="grid" x1={L} x2={W - R} y1={y(c)} y2={y(c)} />
      <text x={L - 10} y={y(c) + 5} text-anchor="end">{c * 100}%</text>
    {/each}
    {#each [0, 10, 20, 30] as d (d)}
      <text x={x(d)} y={H - 6} text-anchor={d === 30 ? "end" : "middle"}>{d ? d : "Day 0"}</text>
    {/each}
    <path class="line" d={plain} pathLength="1" />
    <path class="line kept" d={kept} pathLength="1" />
    {#each REVIEWS.slice(1) as r (r.day)}<circle class="kept" cx={x(r.day)} cy={y(1)} r="5" />{/each}
    <line class="at" x1={x(day)} x2={x(day)} y1={T} y2={H - B} />
    <circle cx={x(day)} cy={y(once(day))} r="5" />
    <circle class="kept" cx={x(day)} cy={y(reviewed(day))} r="5" />
  </svg>
  <label>
    <span>Day {day}</span>
    <input type="range" min="0" max={DAYS} bind:value={day} aria-valuetext="Day {day}: {percent(reviewed(day))} {asked}, {percent(once(day))} without" />
  </label>
  <!-- The box hides it, not the table: a table is never narrower than its words. -->
  <div class="sr">
    <table>
      <caption>Chance of still knowing the card</caption>
      <thead><tr><th>Day</th><th>With reviews on days 3 and 14</th><th>Without</th></tr></thead>
      <tbody>{#each rows as d (d)}<tr><td>{d}</td><td>{percent(reviewed(d))}</td><td>{percent(once(d))}</td></tr>{/each}</tbody>
    </table>
  </div>
  <figcaption>One example card, worked out with the formula the app uses to decide when to ask you again.</figcaption>
</figure>

<style>
  .memory {
    margin: 0;
  }
  .ends {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 40px;
  }
  .ends p {
    display: flex;
    align-items: baseline;
    gap: 12px;
  }
  strong {
    min-width: 3.2ch;
    font-family: var(--site-display);
    font-size: clamp(2.6rem, 6vw, 4rem);
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .dim {
    color: var(--site-ink-2);
  }
  .ends span {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--site-ink-2);
  }
  .ends i {
    width: 16px;
    height: 3px;
    background: rgba(244, 236, 216, 0.55);
  }
  .ends i.kept {
    background: var(--gold);
  }
  svg {
    display: block;
    width: 100%;
    margin-top: 20px;
    overflow: visible;
  }
  text {
    fill: var(--site-ink-2);
    font-size: 15px;
    font-variant-numeric: tabular-nums;
  }
  .grid {
    stroke: var(--site-line);
  }
  .at {
    stroke: rgba(244, 236, 216, 0.3);
  }
  .line {
    fill: none;
    stroke: rgba(244, 236, 216, 0.55);
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
  }
  .line.kept {
    stroke: var(--gold);
  }
  .drawn .line {
    stroke-dashoffset: 0;
    transition: stroke-dashoffset 1100ms var(--ease);
  }
  circle {
    fill: #d3ccc0;
    stroke: var(--void);
    stroke-width: 2;
  }
  circle.kept {
    fill: var(--gold);
  }
  label {
    display: grid;
    grid-template-columns: 5.2em 1fr;
    align-items: center;
    margin-top: 10px;
    min-height: 44px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  input {
    width: 100%;
    height: 44px;
    margin: 0;
    accent-color: var(--gold);
    cursor: ew-resize;
  }
  figcaption {
    margin-top: 6px;
    max-width: 56ch;
    color: var(--site-ink-2);
  }
  /* The drawing shrinks with a phone's width, so its words are set bigger there. */
  @media (max-width: 820px) {
    text {
      font-size: 24px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .drawn .line {
      transition: none;
    }
  }
</style>
