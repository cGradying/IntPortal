<script module lang="ts">
  // The two deadlines the message on the page makes (077 C4): when each marked word leaves it, how long it is
  // under the water, and how long its leap onto the list takes.
  import { SENT, WAY } from "../story";

  const FLY = ["Problem Set 2", "Thursday", "PETA 1", "Nov 20"].map((text, i) => ({ text, at: SENT[i] }));
  const SWIM = 0.1;
  const LEAP = WAY - SWIM;

  /** How light the stage is at `p`, px from the phone's middle: -2 to 2 around the chapter's colour, 3 and up is a spark. */
  export const ground = /* glsl */ `
const float SENT[4] = float[](${FLY.map((f) => f.at.toFixed(2)).join()});
const float SWIM = ${SWIM.toFixed(2)};
const float LEAP = ${LEAP.toFixed(2)};
/** How steep the rings are that have gone out from c for t: light on one side of a crest, dark on the other. */
vec2 rings(vec2 p, vec2 c, float t, float size) {
  if (t <= 0.) return vec2(0);
  p -= c;
  float d = length(p), w = (uFar + 500.) / 150. * size;
  float x = d - t * uFar * 1.8;
  return p / (d + 8.) * cos(x / w - uTime * 0.6) * smoothstep(w * 2., -w * 2., x) * exp(min(x, 0.) / (w * 16.)) * exp(-t * 1.9);
}
/** Where a word comes out of the water: beside the phone, or at its lower edge when the message is under it. */
vec2 surface(vec2 a) {
  if (a.y > uHalf.y) return vec2(clamp(a.x, 50. - uHalf.x, uHalf.x - 50.), uHalf.y);
  return vec2(-uHalf.x - clamp(-uHalf.x - uSpot[1].x - 120., 16., uHalf.x * 0.4), a.y * 0.6 + 16.);
}
float paste(vec2 p, float s) {
  // A pool from above, lit from the top left. Every word that drops in sends out rings and swims to the
  // phone as light under the page. The phone sends rings of its own when it arrives and with each landing.
  vec2 list = vec2(0, uHalf.y * 0.25);
  vec2 slope = rings(p, list, s - 0.1, 1.4);
  float swim = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 a = uSpot[i], b = surface(a);
    float t = s - SENT[i];
    slope += rings(p, a, t, 1.) * 1.3 + rings(p, b, t - SWIM, 0.6) * 0.6 + rings(p, list, t - SWIM - LEAP, 1.) * 0.8;
    float k = t / SWIM;
    if (k > 0. && k < 1.6) {
      vec2 head = mix(a, b, smoothstep(0., 1., k)), tail = mix(a, b, smoothstep(0., 1., k - 0.6));
      vec2 way = head - tail;
      float f = clamp(dot(p - tail, way) / (dot(way, way) + 1.), 0., 1.);
      swim = max(swim, smoothstep(1., 0.3, length(p - tail - way * f) / (3. + 11. * f)));
    }
  }
  // The net of light on the bottom, bent by the water over it.
  vec2 c = (p + slope * 40.) / (uFar * 0.03 + 34.) - 250., w = c;
  float net = 1.;
  for (int n = 1; n < 5; n++) {
    float t = (uTime * 0.25 + 9.) * (1. - 3.5 / float(n));
    w = c + vec2(cos(t - w.x) + sin(t + w.y), sin(t - w.y) + cos(t + w.x));
    net += 1. / length(vec2(c.x / sin(w.x + t), c.y / cos(w.y + t)) * 0.005);
  }
  net = pow(abs(1.17 - pow(net / 5., 1.4)), 8.);
  return dot(slope, vec2(-0.6, -0.8)) * 3.2 + net * 1.3 + swim * 7.;
}`;
</script>

<script lang="ts">
  // Spec 077 C14: the message's words drop into the water, and leap out onto the list.
  type Spot = { x: number; y: number };
  let fly = $state<(Spot & { fx: number; fy: number; tx: number; ty: number })[]>([]);
  let scene: HTMLElement;
  let page = $state("");

  /** The words of the message lie on the page, so what marks them there undoes the turn of the phone. */
  export function play() {
    const m = new DOMMatrix(scene.closest<HTMLElement>(".phone")!.style.transform.replace(/^translate\(.*?\) /, ""));
    m.m41 = m.m42 = m.m43 = 0;
    page = `${m.inverse()}`;
  }

  /** Where the words of the message are, in px from the middle of the phone. */
  export function from(spots: Spot[]) {
    const phone = scene.closest<HTMLElement>(".phone")!;
    const [hx, hy] = [phone.offsetWidth / 2, phone.offsetHeight / 2];
    const list = scene.querySelector<HTMLElement>(".list")!;
    const rows = [...list.querySelectorAll<HTMLElement>(".land")];
    // The same as `surface` in the ground: beside the phone, or at its lower edge when the message is under it.
    const beside = -hx - Math.max(16, Math.min(hx * 0.4, -hx - spots[1].x - 120));
    fly = spots.map(({ x, y }, i) => ({
      x,
      y,
      fx: y > hy ? Math.max(50 - hx, Math.min(hx - 50, x)) : beside,
      fy: y > hy ? hy - 24 : y * 0.6 + 16,
      tx: list.offsetLeft + rows[i].offsetLeft + rows[i].offsetWidth / 2 - scene.clientWidth / 2,
      ty: list.offsetTop + rows[i].offsetTop + rows[i].offsetHeight / 2 - scene.clientHeight / 2,
    }));
  }
</script>

<div class="scene" bind:this={scene}>
  <div class="m slab list" style="--a:.16;--d:.2;--z:16">
    <p class="pixel">Due</p>
    <div class="line"><i class="box"></i><p><b>Pagsusulit 1</b><em>Today</em> · eMabini</p></div>
    {#each [["Problem Set 2", "Thu", "COMP 20073"], ["PETA 1", "Fri", "GEED 10053"]] as [name, when, code], i (name)}
      <div class="line" style="--row:{FLY[2 * i].at + SWIM + LEAP};--late:{FLY[2 * i + 1].at + SWIM + LEAP}"><i class="box"></i><p><b class="land">{name}</b><em class="land late">{when}</em><span class="late">{" · " + code}</span></p></div>
    {/each}
  </div>
  <div class="page" style:transform={page}>
    {#each fly as f, i (i)}<span class="pick" style="--a:{FLY[i].at};left:{f.x}px;top:{f.y}px">{FLY[i].text}<i></i><i></i><i></i><i></i></span>{/each}
  </div>
  {#each fly as f, i (i)}
    {#each [3, 2, 1, 0] as lag (lag)}
      <span class="fly" class:drop={lag > 0} class:date={i % 2 === 1} style="--a:{FLY[i].at + SWIM + lag * 0.008};--d:{LEAP};--fx:{f.fx}px;--fy:{f.fy}px;--tx:{f.tx}px;--ty:{f.ty}px">{lag ? "" : FLY[i].text}</span>
    {/each}
  {/each}
</div>

<style>
  .scene {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
    /* The list takes the room beside the phone, and everything on it grows with it. Its words start past LAR. */
    --gl: calc(-9 * var(--u));
    --gr: min(0.7 * var(--r), 23 * var(--u));
    --v: calc(var(--u) + (var(--gl) + var(--gr)) / 91.6);
  }
  .list {
    --u: var(--v);
    left: calc(4.2% - var(--gl));
    right: calc(4.2% - var(--gr));
    top: 50.4%;
    padding: calc(5 * var(--v)) calc(4.4 * var(--v)) calc(3 * var(--v));
    font-size: calc(4.3 * var(--v));
    /* Gone before LAR walks across. */
    opacity: calc(min((var(--s) - var(--a)) * 80, 1.4 - 6 * var(--o)));
  }
  .line {
    display: flex;
    align-items: center;
    gap: calc(3.4 * var(--u));
    min-height: calc(16 * var(--u));
    color: rgba(244, 236, 216, 0.66);
    font-size: 0.86em;
  }
  .line b {
    display: block;
    width: fit-content;
    font-size: 1.16em;
    color: var(--parch);
  }
  .line em {
    font-size: 1em;
  }
  /* A word is on the list from the moment it lands. */
  .land {
    opacity: calc((var(--s) - var(--row, 0)) * 60);
  }
  .late {
    opacity: calc((var(--s) - var(--late, 0)) * 60);
  }
  .page {
    position: absolute;
    left: 50%;
    top: 50%;
  }
  /* The corners that close round a word of the message as it goes. As wide as the word, which is not shown. */
  .pick {
    --k: clamp(0, (var(--s) - var(--a) + 0.05) / 0.05, 1);
    position: absolute;
    visibility: hidden;
    padding: 0 0.12em;
    transform: translate(-50%, -50%);
    font-size: 1.05rem;
    font-weight: 600;
    line-height: 1.45;
    white-space: nowrap;
  }
  .pick i {
    --far: calc(-2px - 5px * (1 - var(--k)));
    position: absolute;
    width: 5px;
    height: 5px;
    border: solid #7a1128;
    border-width: 2px 0 0 2px;
    left: -3px;
    top: var(--far);
    opacity: calc(min(var(--k) * 4, (var(--a) + 0.24 - var(--s)) * 20));
  }
  :global(.shown) .pick i {
    visibility: visible;
  }
  .pick i:nth-of-type(2) {
    left: auto;
    right: -3px;
    rotate: 90deg;
  }
  .pick i:nth-of-type(3) {
    left: auto;
    right: -3px;
    top: auto;
    bottom: var(--far);
    rotate: 180deg;
  }
  .pick i:nth-of-type(4) {
    top: auto;
    bottom: var(--far);
    rotate: 270deg;
  }
  /* Out of the water, level with its line before it is over the list, and in along it: it never crosses another. */
  .fly {
    --k: clamp(0, (var(--s) - var(--a)) / var(--d), 1);
    --e: calc(var(--k) * var(--k) * (3 - 2 * var(--k)));
    --down: calc(1 - (1 - var(--k)) * (1 - var(--k)) * (1 - var(--k)) * (1 - var(--k)));
    --up: calc(4 * var(--k) * (1 - var(--k)));
    position: absolute;
    left: 50%;
    top: 50%;
    padding: 0 0.5em;
    border-radius: calc(1.4 * var(--v));
    background: #fff6dc;
    color: #1d0f21;
    font-size: calc(4.3 * var(--v));
    font-weight: 700;
    white-space: nowrap;
    /* On while it is in the air only. */
    opacity: calc(min(var(--k) * 30, (1 - var(--k)) * 14) * (1 - var(--o)));
    transform: translate(-50%, -50%)
      translate3d(
        calc(var(--fx) * (1 - var(--e)) + var(--tx) * var(--e)),
        calc(var(--fy) * (1 - var(--down)) + var(--ty) * var(--down)),
        calc((27 + 8 * var(--up) - var(--behind, 0)) * var(--v))
      )
      rotateZ(calc((1 - var(--e)) * -8deg)) scale(min(1, 0.2 + 3 * var(--k)));
  }
  .date {
    font-size: calc(3.7 * var(--v));
    line-height: 1.2;
  }
  .drop {
    --behind: 2;
    /* They fall behind, and don't reach the list. */
    opacity: calc(min(var(--k) * 30, (0.75 - var(--k)) * 8) * (1 - var(--o)));
    width: calc(3 * var(--u));
    height: calc(3 * var(--u));
    padding: 0;
    border-radius: 0;
  }

  @media (max-width: 899px), (max-aspect-ratio: 1/1) {
    .scene {
      --gl: min(0.7 * var(--l), 10 * var(--u));
      --gr: min(0.7 * var(--r), 10 * var(--u));
    }
    .list {
      top: max(var(--t) + 6 * var(--u), 53%);
    }
    /* It comes from below, so it is over its own line last. */
    .fly {
      --down: var(--e);
    }
    .line {
      min-height: calc(15 * var(--u));
    }
    .pick {
      font-size: 0.95rem;
      line-height: 1.35;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .fly,
    .pick {
      display: none;
    }
  }
</style>
