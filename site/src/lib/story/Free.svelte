<script module lang="ts">
  /** How light the stage is at `p`, px from the phone's middle: -2 to 2 around the chapter's colour, 3 and up is a spark. */
  export const ground = /* glsl */ `
float free(vec2 p, float s) {
  // The day is a shutter as tall as the one on the phone, in 1% of its screen's width: four classes of
  // 18 and the three gaps between them, 11.6 for an hour. Each gap that opens lets daylight out both ways.
  float u = (uHalf.x - 9.) / 50.;
  vec3 gap = 11.6 * vec3(1.5, 1., 1.5) * smoothstep(vec3(0.34, 0.48, 0.62), vec3(0.5, 0.64, 0.78), vec3(s));
  float day = 72. + gap.x + gap.y + gap.z;
  // The pieces are nearer than the ground, so they come out larger, from the window's middle.
  bool tall = uRes.x <= uRes.y || uRes.x * ART < 900.;
  vec2 mid = uRes * ART / 2. - uPhone;
  p = (p - mid) * (1. - 15.4 * u / (tall ? 900. : 1400.)) + mid;
  // It fans out from where the free hours end (.gap): to the window's edge on a phone, on and on when there is room.
  float side = 50. * u + max(106. - 46. * u, 0.) + min(0.3 * (uPhone.x - 50. * u - 12.), 14. * u);
  float away = max(abs(p.x) - side, 0.);
  float fan = 1. + away * (tall ? 1.1 / max(uPhone.x - side, 40.) : 0.42 / uHalf.x);
  float t = (p.y / u - 26.7) / fan + day / 2.;
  float shut = smoothstep(0.1, 0.32, s);
  // The classes: a slat each, a little darker to its lower edge.
  float v = 0.;
  float from = 0.;
  for (int i = 0; i < 4; i++) {
    float to = from + 18.;
    if (t > from && t < to) v = (-0.35 - 0.9 * (t - from) / 18.) * shut;
    if (i < 3) {
      float next = to + gap[i];
      if (t > to && t < next) {
        float px = min(t - to, next - t) * u * fan;
        float shaft = noise(vec2((t - to) * 0.9 + float(i) * 31., uTime * 0.25));
        v = 1.2 + 0.8 * shaft + 0.8 * exp(-away / 500.);
        // Brightest where it leaves the phone, and along its edges.
        float d = bayer(floor((p + uPhone) / ART));
        if (px < 5. || d > 1.6 * away / uHalf.x + 0.35 * shaft) v = 3.6;
        // Dust in the light.
        if (chance(floor(vec2(abs(p.x) - uTime * 14., p.y) / 6.)) > 0.996) v = 3.6;
      }
      from = next;
    }
  }
  // Clouds go by over it, slowly.
  vec2 sky = (p + uPhone) / vec2(520., 300.) - vec2(uTime * 0.03, 0);
  float cloud = smoothstep(0.52, 0.72, noise(sky) * 0.7 + noise(sky * 2.3 + 7.) * 0.3);
  return v < 3. ? v - 0.9 * cloud * shut : v;
}`;
</script>

<script lang="ts">
  // Spec 077 C14: the day opens at its gaps, and the free hours add up.
  import { smooth } from "../story";

  const FREE = [1.5, 1, 1.5];
  /** How much of each gap is open, in hours. */
  let open = $state([0, 0, 0]);
  export const play = (s: number) => void (open = FREE.map((h, i) => h * smooth(0.34 + i * 0.14, 0.5 + i * 0.14, s)));
  const sum = (n = 3) => open.slice(0, n).reduce((a, b) => a + b, 0);
  const hours = (h: number) => [Math.floor(h) && `${Math.floor(h)}h`, h % 1 && `${Math.round((h % 1) * 60)}m`].filter(Boolean).join(" ") || "0h";
  /** The classes, and where they are on the screen in %. */
  const CLASSES = [
    ["7:30AM", "9AM", "COMP 20073", "Data Structures and Algorithms", 40],
    ["10:30AM", "12PM", "GEED 10053", "Purposive Communication", 52.7],
    ["1PM", "2:30PM", "MATH 20013", "Discrete Structures", 65.5],
    ["4PM", "7PM", "COMP 20083", "Object-Oriented Programming", 78.3],
  ];
  // What it lifts out of its screen: when, and the top and height of the gap it leaves in %.
  const HOLES = [[0.16, 35.4, 52.2]];
</script>

{#each HOLES as [a, top, h] (top)}<i class="hole" style="--a:{a};top:{top}%;height:{h}%"></i>{/each}
<div class="day" style:--sum={sum().toFixed(3)}>
  {#each FREE as h, i (i)}
    <div class="m gap" style="--a:{0.34 + i * 0.14};--d:.16;--z:11;--n:{i + 1};--before:{sum(i).toFixed(3)};--open:{open[i].toFixed(3)};--h:{h}"><span><b>{hours(h)}</b> free</span></div>
  {/each}
  {#each CLASSES as [from, to, code, name, top], i (code)}
    <div class="m slab class" style="--a:.16;--d:.18;--z:12;--n:{i};--before:{sum(i).toFixed(3)};--top:{top}%"><p><b>{from}</b><small>{to}</small></p><p><b>{code}</b><small>{name}</small></p></div>
  {/each}
</div>
<div class="m sum" style="--a:.34;--d:.2;--z:var(--up)"><strong>{hours(Math.round(sum() * 6) / 6)}</strong><span class="pixel">free today</span></div>

<style>
  .day {
    --text: max(4.4 * var(--u), 10px);
    /* The same shutter as the ground's: its middle, and the height of an hour. It ends between the days
       of the week and the tabs, so it hides neither. */
    --mid: calc(50% + 26.7 * var(--u));
    --hour: calc(11.6 * var(--u) * (1 - var(--o)));
    /* The smallest phones have a tiny one on screen, so the words need more than its width. */
    --more: min(0.6 * var(--l), 0.6 * var(--r), max(0px, 10.6 * var(--text) - 46 * var(--u)));
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
  }
  .day .m {
    --at: calc(var(--mid) + (var(--n) * 18 - 36) * var(--u) + (var(--before) - var(--sum) / 2) * var(--hour));
    top: var(--at);
    white-space: nowrap;
  }
  .day .class {
    top: calc(var(--top) * (1 - var(--e)) + var(--at) * var(--e));
    left: calc(4.2 * var(--u) - var(--more));
    right: calc(4.2 * var(--u) - var(--more));
    height: calc(18 * var(--u));
    display: grid;
    grid-template-columns: 4.6em 1fr;
    align-items: center;
    padding: 0 calc(3 * var(--u));
    border-radius: calc(1.6 * var(--u));
    box-shadow: inset 0 0 0 1px rgba(244, 236, 216, 0.14);
    font-size: var(--text);
    line-height: 1.2;
  }
  .class b,
  .class small {
    display: block;
  }
  .class small {
    font-size: 0.9em;
    color: rgba(244, 236, 216, 0.72);
  }
  .class p + p b {
    font-size: 1.12em;
  }
  .day .gap {
    left: calc(-1 * var(--more) - min(0.3 * var(--l), 14 * var(--u)));
    right: calc(-1 * var(--more) - min(0.3 * var(--r), 14 * var(--u)));
    height: calc(var(--open) * var(--hour));
    display: grid;
    place-items: center;
    overflow: hidden;
    font-size: max(5.4 * var(--u), 11px);
    font-weight: 600;
    color: #10203c;
    background: #fff6dc;
  }
  .gap span {
    opacity: calc((var(--open) / var(--h) - 0.6) * 5 - var(--o) * 9);
  }
  .gap b {
    font: 800 1.3em / 1 var(--site-display);
    letter-spacing: -0.03em;
  }
  .sum {
    --up: 18;
    left: auto;
    right: calc(-1 * min(0.8 * var(--r), 48 * var(--u)));
    top: 7.2%;
    display: grid;
    justify-items: end;
    padding: calc(4 * var(--u)) calc(5.4 * var(--u));
    border-radius: calc(3.4 * var(--u));
    background: #10203c;
    box-shadow: 0 calc(9 * var(--u)) calc(14 * var(--u)) calc(-5 * var(--u)) rgba(11, 20, 46, 0.8);
  }
  .sum strong {
    font: 800 3.3em / 1 var(--site-display);
    letter-spacing: -0.04em;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  @media (max-width: 899px), (max-aspect-ratio: 1/1) {
    .sum {
      --up: 14;
      top: 7.4%;
      gap: 0.2em;
      padding: 0.8em 1.1em;
      font-size: max(3.4 * var(--u), 8px);
    }
    .sum strong {
      font-size: 2.5em;
    }
    .sum .pixel {
      font-size: 1em;
    }
  }
</style>
