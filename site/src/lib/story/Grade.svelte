<script module lang="ts">
  /** How light the stage is at `p`, px from the phone's middle: -2 to 2 around the chapter's colour, 3 and up is a spark. */
  export const ground = /* glsl */ `
/** Where ridge n's crest is at x, which is 0 at the left edge and 1 at the summit. Ridge 0 is the nearest. */
float crest(float x, float n, float foot, float top) {
  float k = clamp(x + n * 0.07, 0., 1.);
  float h = k * k * (1.7 - 0.7 * k) - max(0., x + n * 0.07 - 1.) * (1.1 + 0.3 * n);
  h += ((noise(vec2(x * 7. + n * 13., n)) - 0.5) * 0.11 + (noise(vec2(x * 23., n * 7.)) - 0.5) * 0.035) * min(1., 9. * abs(x - 1.) + n);
  return mix(foot, top, 0.12 + 0.88 * h) - n * (foot - top) * 0.05 * (1. - 0.5 * x);
}
float grade(vec2 p, float s) {
  // The term as a climb: ridges rise across the stage to a summit as high as the target, with its light
  // behind them. The way up runs along the nearest one, whole as far as grades are posted, then in dashes.
  vec2 size = uRes * ART;
  bool tall = size.x < 900. || size.y >= size.x;
  float left = -uPhone.x, foot = tall ? uHalf.y * 1.1 : size.y - uPhone.y - 20.;
  float up = smoothstep(0.02, 0.4, s);
  vec2 top = vec2(mix(uHalf.x, size.x - uPhone.x, tall ? 0.46 : 0.56), uHalf.y * mix(-0.66, -0.3, smoothstep(0.5, 0.86, s)));
  top.y = mix(foot, top.y, 0.3 + 0.7 * up);
  float x = (p.x - left) / (top.x - left);
  float v = 2.1 * exp(-length(p - top) / uFar * 3.4) * up;
  float d = 0.;
  for (int i = 5; i >= 0; i--) {
    d = p.y - crest(x, float(i), foot, top.y);
    // Light runs up the slope to the crest in thin steps.
    if (d > 0.) v = max(1.7 - float(i) * 0.1 - d / 64., -1.4) + 0.5 * step(0.86, fract(d / 48. + uTime * 0.06)) * exp(-d / 260.);
  }
  float go = smoothstep(0.1, 0.62, s);
  if (abs(d) < 4. && x < min(go, 1.) && (x < 0.5 || fract(x * (top.x - left) / 27. - uTime * 0.4) < 0.55)) v = 12.;
  // The flag on the summit, with a dark rim so it stands out against the light.
  vec2 f = p - top;
  float wide = min(42., size.x - uPhone.x - top.x - 8.), tip = wide * 0.36;
  float pole = smoothstep(0.42, 0.52, s) * wide * 1.6;
  float cloth = tip - abs(f.y + pole - tip + wide * 0.07 * sin(f.x * 0.14 - uTime * 2.2) * min(1., f.x / 20.));
  cloth = min(cloth, min(f.x, wide - f.x - cloth * 0.7));
  if (pole > wide && cloth > -4.) v = cloth > 0. ? 4. : -2.;
  if (abs(f.x) < 3. && f.y < 0. && f.y > -pole) v = -2.;
  return v;
}`;
</script>

<script lang="ts">
  // Spec 077 C14: the target slides, and what the rest of the term has to be follows.
  import { needed, POSTED } from "../content/grades";
  import { smooth } from "../story";

  let target = $state(1.2);
  export const play = (s: number) => void (target = 1.2 + Math.round(6 * smooth(0.5, 0.86, s)) * 0.05);
  // What it lifts out of its screen: when, and the top and height of the gap it leaves in %.
  const HOLES = [[0.2, 18.8, 32.2], [0.42, 51.8, 30.6]];
</script>

{#each HOLES as [a, top, h] (top)}<i class="hole" style="--a:{a};top:{top}%;height:{h}%"></i>{/each}
<div class="scene">
  {#each POSTED as g, i (g.code)}
    <div class="m slab posted" style="--i:{i};--a:{0.2 + i * 0.05};--d:.22;--z:{32 - i * 7};--from:{[74.5, 82.7, 89][i]}%;--y:{[-108, -107, -102][i]}"><b>{g.code}</b><em>{g.grade.toFixed(2)}</em></div>
  {/each}
  <div class="m slab goal" style="--a:.42;--d:.26">
    <p><span class="pixel">Target GPA</span><strong>{target.toFixed(2)}</strong></p>
    <i class="bar"><i style:width="{((target - 1) / 0.8) * 100}%"></i></i>
    <p><span>You need</span><b>{needed(target).toFixed(2)}</b><span>on the 3 subjects left</span></p>
  </div>
</div>

<style>
  .scene {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
    /* How far the target reaches past the screen on either side; what is written on the pieces grows with it. */
    --gl: calc(-13 * var(--u));
    --gr: min(0.55 * var(--r), 26 * var(--u));
    --v: calc(var(--u) + (var(--gl) + var(--gr)) / 100);
  }
  /* Three steps up to the right, out of their rows in the list, the first one the furthest. They set off clear of LAR. */
  .posted {
    /* A little larger where the phone is small, and never so large that the steps meet. */
    --p: min(var(--v), 1.2 * var(--u));
    --x: calc(-30 - 9 * var(--i));
    left: calc(37 * var(--u));
    right: auto;
    /* As low as it has to start to end clear of the header. */
    top: max(var(--from), var(--t) + (5 - var(--y)) * var(--u));
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: calc(80 * var(--u));
    padding: calc(3.2 * var(--p)) calc(4.4 * var(--p));
    font-size: calc(4.3 * var(--p));
  }
  .posted em {
    padding: 0 calc(2 * var(--p));
    border: calc(0.6 * var(--p)) solid #5fbf9c;
    font-size: 1.05em;
    color: #7fdcb9;
    transform: rotate(-4deg);
    font-variant-numeric: tabular-nums;
  }
  .goal {
    --u: var(--v);
    --z: 32;
    /* Its words stay above LAR, and in a short window still under the steps. */
    top: max(52%, min(54%, 100% - 39 * var(--v) - 180px));
    left: calc(-1 * var(--gl));
    right: calc(-1 * var(--gr));
    padding: calc(5 * var(--v));
    background: #0f2a22;
    font-size: calc(4.5 * var(--v));
  }
  .goal p {
    display: flex;
    align-items: baseline;
    gap: calc(2 * var(--v));
  }
  .goal strong {
    margin-left: auto;
    font: 800 2.7em / 1 var(--site-display);
    letter-spacing: -0.04em;
    font-variant-numeric: tabular-nums;
  }
  .goal .bar {
    margin: calc(3.4 * var(--v)) 0 calc(4 * var(--v));
  }
  .goal b {
    font: 800 1.7em / 1 var(--site-display);
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
    color: #7fdcb9;
  }

  @media (max-width: 899px), (max-aspect-ratio: 1/1) {
    .scene {
      --gl: min(0.6 * var(--l), 20 * var(--u));
      --gr: min(0.36 * var(--r), 20 * var(--u));
    }
    .posted {
      --x: calc(-3 - 7 * var(--i));
      left: calc(11 * var(--u));
      width: calc(86 * var(--u));
    }
    .goal {
      --z: 11;
      top: 54%;
    }
  }
</style>
