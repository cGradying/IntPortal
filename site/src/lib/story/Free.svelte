<script module lang="ts">
  /** How light the stage is at `p`, px from the phone's middle: -2 to 2 around the chapter's colour, 3 and up is a spark. */
  export const ground = /* glsl */ `
float free(vec2 p, float s) {
  // The day on the phone goes on over the page: every free hour that opens there lets daylight out both ways,
  // from the very edges it has on the screen (uBand), and the classes between them are slats.
  bool west = p.x < (uEdge.x + uEdge.y) / 2.;
  vec2 b[3] = vec2[](west ? uBand[0].xy : uBand[0].zw, west ? uBand[1].xy : uBand[1].zw, west ? uBand[2].xy : uBand[2].zw);
  float away = max(west ? uEdge.x - p.x : p.x - uEdge.y, 0.);
  // It fans out: to the window's edge on a phone, on and on when there is room.
  bool tall = uRes.x <= uRes.y || uRes.x * ART < 900.;
  float fan = 1. + away * (tall ? 1.1 / max(west ? uEdge.x + uPhone.x : uRes.x * ART - uPhone.x - uEdge.y, 40.) : 0.42 / uHalf.x);
  float mid = (b[0].x + b[2].y) / 2.;
  float t = mid + (p.y - mid) / fan;
  float slat = 0.42 * uHalf.x;
  float shut = smoothstep(0.1, 0.32, s);
  // The classes: a slat each, a little darker to its lower edge.
  float v = 0.;
  float from = b[0].x - slat;
  for (int i = 0; i < 4; i++) {
    float to = i < 3 ? b[i].x : b[2].y + slat;
    if (t > from && t < to) v = (-0.35 - 0.9 * (t - from) / (to - from)) * shut;
    if (i < 3) {
      if (t > b[i].x && t < b[i].y) {
        float px = min(t - b[i].x, b[i].y - t) * fan;
        float shaft = noise(vec2((t - b[i].x) * 0.24 + float(i) * 31., uTime * 0.25));
        v = 1.2 + 0.8 * shaft + 0.8 * exp(-away / 500.);
        // Brightest where it leaves the phone, and along its edges.
        float d = bayer(floor((p + uPhone) / ART));
        if (px < 5. || d > 1.6 * away / uHalf.x + 0.35 * shaft) v = 3.6;
        // Dust in the light.
        if (chance(floor(vec2(abs(p.x) - uTime * 14., p.y) / 6.)) > 0.996) v = 3.6;
      }
      from = b[i].y;
    }
  }
  // Clouds go by over it, slowly.
  vec2 sky = (p + uPhone) / vec2(520., 300.) - vec2(uTime * 0.03, 0);
  float cloud = smoothstep(0.52, 0.72, noise(sky) * 0.7 + noise(sky * 2.3 + 7.) * 0.3);
  return v < 3. ? v - 0.9 * cloud * shut : v;
}`;
</script>

<script lang="ts">
  // Spec 077 C14, 080 C8: the day comes off the phone and opens at its free hours.
  import Lift from "../phone/Lift.svelte";
  import { hang, hands, spring } from "../phone/hands";
  import { part } from "../phone/screens";
  import { clamp, smooth } from "../story";
  import { off, type Sight } from "./view";

  const { set, lift, tidy } = hands("schedule");
  const GROW = 0.055;
  /** The day from its first class to its last, in the order it has. */
  const DAY = ["class1", "free1", "class2", "free2", "class3", "free3", "class4"];
  const HOURS = [1.5, 1, 1.5];
  const rows = DAY.map((id) => part("schedule", id));
  const [START, END] = [rows[0].y, rows[6].y + rows[6].h];

  /** Where the light leaves the screen: every free hour's top and bottom, and the two sides, in the app's px from its top left; and how far off it. */
  let light: { bands: [number, number][]; sides: [number, number]; z: number };
  export const bands = () => light;

  export function play(s: number, sight: Sight, out: number) {
    const e = spring((s - 0.22) / 0.14) * (1 - out);
    // As large as the screen lets the hours be, and never less than they are in the app.
    const room = (sight.bottom - sight.top) / (1 + GROW) - (END - START) - 40;
    const hour = clamp(room / 4, 12, 56);
    const open = HOURS.map((h, i) => h * hour * smooth(0.34 + i * 0.12, 0.5 + i * 0.12, s) * (1 - out));
    const grown = open.reduce((a, b) => a + b, 0);
    const all = HOURS.reduce((a, b) => a + b, 0) * hour;
    // It hangs from its first class, and the page goes up as it gets longer. What is too long for that shows its
    // first class before and its last one after.
    const up = (tall: number) => Math.max(0, START + tall * (1 + GROW) + 13 - sight.bottom);
    const start = Math.min(START - sight.top - 6, up(END - START));
    const end = up(END - START + all);
    const y = start + (Math.max(start, end) - start) * smooth(0.3, 0.68, s);
    let down = 0;
    light = { bands: [], sides: [0, 390], z: off(GROW * e, sight) };
    // The day grows downwards: its first class keeps clear of what is over it.
    const hold = hang(Math.max(START - y, sight.top), GROW * e, sight) + 13 * e;
    rows.forEach((r, i) => {
      const hours = (i - 1) / 2;
      const more = i % 2 ? open[hours] : 0;
      const top = r.y + down + hold - y;
      // What reaches an edge of the screen lies down on it first.
      const off = e * smooth(sight.top - 26, sight.top + 4, top) * (1 - smooth(sight.bottom - 4, sight.bottom + 26, top + r.h + more));
      set(r.id, "--dy", (down + hold).toFixed(2));
      if (i % 2) {
        const lit = more / (HOURS[hours] * hour);
        set(r.id, "--h", (r.h + more).toFixed(2));
        set(r.id, "--lit", lit.toFixed(3));
        light.bands.push([top, top + r.h + more]);
      }
      lift(r.id, off, { grow: GROW, y, sight, hold: 0 });
      dys.set(r.id, down + hold);
      down += more;
    });
    tidy(y, sight, (id) => dys.get(id) ?? 0);
    // Out over both edges of the phone, as they are seen: turned to one side, it has further to go on the other.
    const turn = Math.tan((sight.lean * Math.PI) / 180) * light.z;
    const wide = clamp(grown / (0.3 * all)) * e;
    const side = [sight.left, sight.right].map((free, i) => Math.max(0, (195 + Math.min(0.75 * free, 40) + (i ? -1 : 1) * GROW * sight.aside) / (1 + GROW) - 179 + (i ? -turn : turn)) * wide);
    light.sides = [16 - side[0], 374 + side[1]];
    scene?.style.setProperty("--west", `${side[0].toFixed(1)}px`);
    scene?.style.setProperty("--east", `${side[1].toFixed(1)}px`);
    return y;
  }
  let scene: HTMLElement;
  const dys = new Map<string, number>();
</script>

<div class="day" bind:this={scene}>
  {#each DAY as id (id)}<Lift screen="schedule" {id} />{/each}
</div>

<style>
  .day {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
  }
  /* A free hour, on the screen or off it: the app's own row, as long as the time it is, filling with light. */
  :global(.story [data-screen="schedule"] :is([data-part^="free"], [data-lift^="free"])) {
    height: calc(1px * var(--h, 26)) !important;
  }
  :global(.story [data-screen="schedule"] :is([data-part^="free"], [data-lift^="free"]) > i:not(.shade)) {
    height: 100% !important;
    border-color: color-mix(in srgb, #fff6dc calc(var(--lit, 0) * 100%), rgba(244, 236, 216, 0.16));
  }
  :global(.story [data-screen="schedule"] :is([data-part^="free"], [data-lift^="free"]) > i > b) {
    top: calc(50% - 9.4px) !important;
    left: 0 !important;
    width: 100%;
    text-align: center;
    color: color-mix(in srgb, #10203c calc(var(--lit, 0) * 100%), #bfb3c4);
    transform: scale(calc(1 + 0.62 * var(--lit, 0)));
  }
  .day :global([data-lift^="free"] .shade) {
    display: none;
  }
  /* The light itself, out over both edges of the phone. */
  :global(.story [data-screen="schedule"] :is([data-part^="free"], [data-lift^="free"]))::before {
    content: "";
    position: absolute;
    inset: 0 calc(-1 * var(--east, 0px)) 0 calc(-1 * var(--west, 0px));
    background: #fff6dc;
    opacity: clamp(0, var(--lit, 0) * 2.4, 1);
  }
</style>
