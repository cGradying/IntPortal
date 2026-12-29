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
/** Where a word comes out of the water: beside the phone, or at its upper edge when the message is over it. */
vec2 surface(vec2 a) {
  if (a.y < -uHalf.y) return vec2(clamp(a.x, 50. - uHalf.x, uHalf.x - 50.), -uHalf.y);
  return vec2(-uHalf.x - clamp(-uHalf.x - uSpot[1].x - 120., 16., uHalf.x * 0.4), a.y * 0.6 + 16.);
}
float paste(vec2 p, float s) {
  // A pool from above, lit from the top left. Every word that drops in sends out rings and swims to the
  // phone as light under the page. The phone sends rings of its own when it arrives and with each landing.
  vec2 list = vec2(0, uList);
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
  // Spec 077 C14, 080 C8: the Due card comes off the phone, the message's words drop into the water, and leap out
  // onto it: it grows by a row for each deadline, as it does in the app.
  import Lift from "../phone/Lift.svelte";
  import { hang, hands, spring } from "../phone/hands";
  import { part, TALL, WIDE } from "../phone/screens";
  import { smooth } from "../story";
  import { off, reveal, type Sight } from "./view";

  type Spot = { x: number; y: number };
  const { set, dress, lift, tidy } = hands("paste");
  const ROWS = ["due1", "due2", "due3"];
  const GROW = 0.095;
  const card = part("paste", "due");
  const row = part("paste", "due3").y - part("paste", "due2").y;
  /** Where a word lands: its row, and its place on it. */
  const LANDS = ["name2", "when2", "name3", "when3"];
  let fly = $state<(Spot & { fx: number; fy: number; tx: number; ty: number })[]>([]);
  let scene: HTMLElement;
  let page = $state("");
  let list = 0;
  let hold = 0;
  /** What is under the card on the page. */
  const AFTER = ["day", "day1", "day2", "day3", "day4", "day5", "day6", "day7"];

  export function play(s: number, sight: Sight, out: number) {
    const y = reveal(GROW, [[card.y, card.y + card.h + 14]], sight);
    // A row opens just before its name lands on it.
    const [one, two] = [SENT[0], SENT[2]].map((at) => smooth(at + WAY - 0.1, at + WAY, s));
    const short = row * (2 - one - two);
    set("due", "--h", (card.h - short).toFixed(2));
    // It shows once the card is long enough to be under it.
    set("due2", "opacity", smooth(0.78, 1, one).toFixed(3));
    set("due3", "opacity", smooth(0.78, 1, two).toFixed(3));
    LANDS.forEach((k, i) => dress(k, "opacity", s >= FLY[i].at + WAY ? "1" : "0"));
    const e = spring((s - 0.18) / 0.13) * (1 - out);
    // What is under it comes after it, and makes way.
    const way = 22 * e - short;
    for (const id of AFTER) set(id, "--dy", way.toFixed(2));
    tidy(y, sight, (id) => (AFTER.includes(id) ? way : 0));
    // It hangs from its top as it grows.
    hold = hang(card.y + 30 - y, GROW * e, sight);
    lift("due", e, { grow: GROW, y, sight, on: ROWS, hold });
    list = card.y + card.h * 0.62 - y - TALL / 2;
    scene.style.setProperty("--s", s.toFixed(4));
    scene.style.setProperty("--o", out.toFixed(4));
    scene.style.setProperty("--high", `${off(GROW, sight).toFixed(2)}px`);
    scene.style.setProperty("--over", (y - hold).toFixed(2));
    // The words of the message lie on the page, so what marks them there undoes the turn of the phone.
    const m = new DOMMatrix(scene.closest<HTMLElement>(".phone")!.style.transform.replace(/^translate\(.*?\) /, ""));
    m.m41 = m.m42 = m.m43 = 0;
    page = `${m.inverse()}`;
    return y;
  }
  /** How far the list is under the middle of the phone, in the app's px. */
  export const at = () => list;

  /** Where the words of the message are, in the app's px from the middle of the phone. */
  export function from(spots: Spot[]) {
    const [hx, hy] = [WIDE / 2, TALL / 2];
    // The same as `surface` in the ground: beside the phone, or at its upper edge when the message is over it.
    const beside = -hx - Math.max(18, Math.min(hx * 0.4, -hx - spots[1].x - 130));
    fly = spots.map(({ x, y }, i) => {
      const over = y < -hy;
      const word = scene.querySelector<HTMLElement>(`[data-k=${LANDS[i]}]`)!;
      const line = part("paste", i < 2 ? "due2" : "due3");
      const n = (v: string) => parseFloat(v);
      return {
        x,
        y,
        fx: over ? Math.max(50 - hx, Math.min(hx - 50, x)) : beside,
        fy: over ? -hy + 24 : y * 0.6 + 16,
        tx: line.x + n(word.style.left) - hx,
        ty: line.y + n(word.style.top) + (i % 2 ? 7.5 : 9) - hy,
      };
    });
  }
</script>

<div class="scene" bind:this={scene}>
  <Lift screen="paste" id="due" on={ROWS} />
  <div class="page" style:transform={page}>
    {#each fly as f, i (i)}<span class="pick" style="--a:{FLY[i].at};left:{f.x}px;top:{f.y}px">{FLY[i].text}<i></i><i></i><i></i><i></i></span>{/each}
  </div>
  {#each fly as f, i (i)}
    {#each [3, 2, 1, 0] as lag (lag)}
      <span class="fly" class:drop={lag > 0} class:date={i % 2 === 1} class:over={f.fy < -300} style="--a:{FLY[i].at + SWIM + lag * 0.008};--d:{LEAP};--fx:{f.fx}px;--fy:{f.fy}px;--tx:{f.tx}px;--ty:{f.ty}px">{lag ? "" : FLY[i].text}</span>
    {/each}
  {/each}
</div>

<style>
  .scene {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
  }
  /* The card is as long as what is on it, on the screen and off it. */
  :global(.story [data-screen="paste"] :is([data-part="due"], [data-lift="due"])) {
    height: calc(1px * var(--h, 131)) !important;
  }
  :global(.story [data-screen="paste"] :is([data-part="due"], [data-lift="due"]) > i:not(.shade)) {
    height: 100% !important;
  }
  .page {
    position: absolute;
    left: 50%;
    top: var(--half);
    /* The page's own px. */
    --px: calc(1px / var(--zoom));
  }
  /* The corners that close round a word of the message as it goes. As wide as the word, which is not shown. */
  .pick {
    --k: clamp(0, (var(--s) - var(--a) + 0.05) / 0.05, 1);
    position: absolute;
    visibility: hidden;
    padding: 0 0.12em;
    transform: translate(-50%, -50%);
    font: 600 calc(1.05rem / var(--zoom)) / 1.45 var(--site-body);
    white-space: nowrap;
  }
  .pick i {
    --far: calc(var(--px) * (-2 - 5 * (1 - var(--k))));
    position: absolute;
    width: calc(5 * var(--px));
    height: calc(5 * var(--px));
    border: solid #7a1128;
    border-width: calc(2 * var(--px)) 0 0 calc(2 * var(--px));
    left: calc(-3 * var(--px));
    top: var(--far);
    opacity: calc(min(var(--k) * 4, (var(--a) + 0.24 - var(--s)) * 20));
  }
  :global(.shown) .pick i {
    visibility: visible;
  }
  .pick i:nth-of-type(2) {
    left: auto;
    right: calc(-3 * var(--px));
    rotate: 90deg;
  }
  .pick i:nth-of-type(3) {
    left: auto;
    right: calc(-3 * var(--px));
    top: auto;
    bottom: var(--far);
    rotate: 180deg;
  }
  .pick i:nth-of-type(4) {
    top: auto;
    bottom: var(--far);
    rotate: 270deg;
  }
  /* Out of the water, level with its line before it is over the list, and in along it: it never crosses another.
     It is set like the row it becomes, and lands on its first letter. */
  .fly {
    --k: clamp(0, (var(--s) - var(--a)) / var(--d), 1);
    --e: calc(var(--k) * var(--k) * (3 - 2 * var(--k)));
    --down: calc(1 - (1 - var(--k)) * (1 - var(--k)) * (1 - var(--k)) * (1 - var(--k)));
    --arc: calc(4 * var(--k) * (1 - var(--k)));
    position: absolute;
    left: 50%;
    top: 50%;
    margin-left: -6px;
    padding: 0 6px;
    border-radius: 5px;
    background: #fff6dc;
    color: #1d0f21;
    font: 700 16px/21px var(--font-ui);
    white-space: nowrap;
    /* On while it is in the air only. */
    opacity: calc(min(var(--k) * 30, (1 - var(--k)) * 14) * (1 - var(--o)));
    transform: translate(calc(-50% * (1 - var(--e))), -50%)
      translate3d(
        calc(var(--fx) * (1 - var(--e)) + var(--tx) * var(--e)),
        calc(var(--fy) * (1 - var(--down)) + (var(--ty) - 1px * var(--over, 0)) * var(--down)),
        calc(var(--high) + 4px + 40px * var(--arc) - var(--behind, 0px))
      )
      rotateZ(calc((1 - var(--e)) * -8deg)) scale(min(1, 0.2 + 3 * var(--k)));
  }
  .date {
    font-size: 13px;
    line-height: 17px;
  }
  .drop {
    --behind: 8px;
    /* They fall behind, and don't reach the list. */
    opacity: calc(min(var(--k) * 30, (0.75 - var(--k)) * 8) * (1 - var(--o)));
    width: 11px;
    height: 11px;
    padding: 0;
    border-radius: 0;
  }
  /* It comes from over the phone, so it is on its own line last. */
  .over {
    --down: var(--e);
  }

  @media (max-width: 899px), (max-aspect-ratio: 1/1) {
    .pick {
      font-size: calc(0.95rem / var(--zoom));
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
