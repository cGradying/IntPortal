<script module lang="ts">
  /** How light the stage is at `p`, px from the phone's middle: -2 to 2 around the chapter's colour, 3 and up is a spark. */
  export const ground = /* glsl */ `
float today(vec2 p, float s) {
  // The phone is the middle of a clock: rings of minute marks round it, and the minute hand is where the
  // screen's own clock has it: 10:46 to 11:42. The minutes left are lit, and go out as the hand passes.
  float hand = 42. - 56. * (1. - smoothstep(0.34, 0.86, s));
  float turn = fract(atan(p.x, -p.y) / (2. * PI)) * 60.;
  float k = floor(turn);
  float r = length(p);
  float lit = smoothstep(0.02, 0.3, s);
  // The class ends on the hour, so what is ahead of the hand is what is left of it.
  float left = clamp(k + 1. - hand, 0., 1.) + clamp(k - 59. - hand, 0., 1.);
  // Short marks, never rays: a longer and thicker one every fifth minute, as on a dial. Each ring further out is fainter.
  bool five = mod(k, 5.) < 0.5;
  float out_ = r - uHalf.y * 0.72;
  float ring = floor(out_ / 132.);
  float at = out_ - ring * 132.;
  float side = abs(fract(turn) - 0.5) / 60. * 2. * PI * r;
  float mark = step(0., out_) * (1. - smoothstep(five ? 56. : 26., five ? 60. : 30., at)) * (1. - smoothstep(five ? 6. : 3., five ? 8. : 5., side));
  float faint = exp(-ring * 0.32);
  float glow = (0.9 + 0.6 * noise(vec2(k * 7., ring * 5. - uTime * 0.8))) * faint + 0.5 * faint;
  // Brighter close behind the hand's lead, dark embers once it has passed.
  glow += 0.7 * exp(-max(k - hand, 0.) / 3.) * faint;
  float v = mark * mix(0.5 * faint, glow, min(left, 1.)) * lit;
  // The hand: one line of gold from the phone out, and sparks where it goes.
  float a = hand / 60. * 2. * PI;
  vec2 dir = vec2(sin(a), -cos(a));
  float along = dot(p, dir), off = dir.x * p.y - dir.y * p.x;
  if (along > 0. && along < (uFar + 60.) * lit * 1.2) {
    if (abs(off) < 5.) v = 3.6;
    else if (off < 0. && off > -90. && chance(floor(vec2(along - uTime * 40., off + uTime * 14.) / 6.)) > 0.985 - 0.00015 * off) v = 3.6;
  }
  return v;
}`;
</script>

<script lang="ts">
  // Spec 077 C14: the class you're in counts down, and what's due lifts off the phone.
  import { smooth } from "../story";

  let left = $state(74);
  export const play = (s: number) => void (left = Math.round(74 - 56 * smooth(0.34, 0.86, s)));
  // What it lifts out of its screen: when, and the top and height of the gap it leaves in %.
  const HOLES = [[0.26, 15.1, 17.4], [0.24, 33, 16.8]];
</script>

{#each HOLES as [a, top, h] (top)}<i class="hole" style="--a:{a};top:{top}%;height:{h}%"></i>{/each}
<i class="hole due"></i>
<div class="m crop" style="--a:.26;--d:.26;--z:17;top:15.1%;height:17.4%"><img src="/media/due.webp" alt="" style="height:574.7%;top:-86.8%" /></div>
<div class="m slab now" style="--a:.24;--d:.3;--z:var(--up)">
  <p class="pixel">In session</p>
  <div>
    <p><b>GEED 10053</b>Purposive Communication<small>10:30AM–12PM · Santos, Juan</small></p>
    <p class="left"><strong>{left}m</strong><small>left in class</small></p>
  </div>
  <i class="bar"><i style:width="{((90 - left) / 90) * 100}%"></i></i>
</div>
{#each [["PETA 1", "Overdue"], ["Pagsusulit 1", "Today"], ["Problem Set 2", "Thu"]] as [name, when], i (name)}
  <div class="m slab row" style="--a:{0.58 - i * 0.07};--d:.24;--i:{i}"><i class="box"></i><b>{name}</b><em class:late={i === 0}>{when}</em></div>
{/each}

<style>
  .due {
    --a: 0.44;
    top: 59.6%;
    /* The rows need more room on the smallest phones. */
    height: calc(18.5% + max(0px, (2px - var(--u)) * 44));
  }
  .now,
  .row {
    /* Never smaller than can be read, on the smallest phones too. */
    --text: max(4.6 * var(--u), 12px);
    font-size: var(--text);
  }
  .now {
    --up: 36;
    top: 34%;
    /* Out over the phone's side, as far as there is room. */
    right: calc(4.2 * var(--u) - var(--e) * min(0.33 * var(--r), 28 * var(--u)));
    padding: calc(4 * var(--u)) calc(4.4 * var(--u)) calc(4 * var(--u));
  }
  .now div {
    display: flex;
    align-items: end;
    justify-content: space-between;
    margin-top: calc(1.6 * var(--u));
  }
  .now small {
    display: block;
    color: rgba(244, 236, 216, 0.66);
  }
  .now b {
    display: block;
    font-size: 1.3em;
    color: #ec7189;
  }
  .left {
    flex: none;
    text-align: right;
  }
  .left strong {
    font: 800 2.7em / 0.95 var(--site-display);
    letter-spacing: -0.04em;
    font-variant-numeric: tabular-nums;
  }
  /* The list lifts from its last row up, so no row passes over another. */
  .row {
    --from: 59.4%;
    --tall: max(12.6 * var(--u), 22px);
    --out: min((0.42 - 0.07 * var(--i)) * var(--r), (34 - 6 * var(--i)) * var(--u));
    --up: calc(26 - 3 * var(--i));
    display: flex;
    align-items: center;
    gap: calc(3.4 * var(--u));
    height: var(--tall);
    top: calc(max(min(var(--from), 100% - var(--b) - var(--bar, 0px) - 64 * var(--u)), 34% + 5.2 * var(--text) + 16 * var(--u)) + var(--i) * (var(--tall) + 1.8 * var(--u)));
    padding: 0 calc(4.4 * var(--u)) 0 calc(3.8 * var(--u));
    font-size: calc(1.14 * var(--text));
    white-space: nowrap;
    opacity: calc(min((var(--s) - 0.44) * 80, (1 - var(--o)) * 14));
    transform: translate3d(calc(var(--e) * var(--out)), 0, calc(var(--up) * 1.4 * var(--e) * var(--u)));
  }
  .row em {
    margin-left: auto;
  }
  .row .late {
    color: #f0776b;
  }

  @media (max-width: 899px), (max-aspect-ratio: 1/1) {
    .now {
      --up: 20;
      /* The smallest phones have a tiny one on screen, so its words need more than its width. */
      --more: min(0.7 * var(--l), 0.7 * var(--r), max(0px, 9.5em - 46 * var(--u)));
      left: calc(4.2 * var(--u) - var(--more));
      right: calc(4.2 * var(--u) - max(var(--more), var(--e) * min(0.5 * var(--r), 8 * var(--u))));
      white-space: nowrap;
    }
    .row {
      --from: 57.2%;
      --up: 20;
      --out: calc((1 - 0.5 * var(--i)) * min(0.5 * var(--r), 12 * var(--u)));
    }
  }
</style>
