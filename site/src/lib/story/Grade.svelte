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
  float left = -uPhone.x, foot = size.y - uPhone.y - 20.;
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
  // Spec 077 C14, 080 C8: the goal comes off the phone, the target slides, and what the rest of the term has to be follows.
  import { needed } from "../content/grades";
  import Lift from "../phone/Lift.svelte";
  import { hands, spring } from "../phone/hands";
  import { part } from "../phone/screens";
  import { smooth } from "../story";
  import { reveal, type Sight } from "./view";

  const { say, draw, set, lift, tidy } = hands("grades");
  const ROWS = ["row1", "row2", "row3", "row4", "row5", "row6"];
  const [gpa, goals] = ["gpa", "goals"].map((id) => part("grades", id));

  export function play(s: number, sight: Sight, out: number) {
    const target = 1.2 + Math.round(6 * smooth(0.5, 0.86, s)) * 0.05;
    say("target", target.toFixed(2));
    // The sentence is the app's own (reachLine in Grades.svelte).
    draw("need", target.toFixed(2), (el) => {
      const more = el.querySelector("u");
      if (!more) return;
      el.firstChild!.textContent = `For ${target.toFixed(2)} this term:`;
      more.textContent = ` Average ${needed(target).toFixed(2)} or better on the`;
    });
    const y = reveal(0.09, [[gpa.y, goals.y + goals.h + 9], [goals.y, goals.y + goals.h + 9]], sight);
    const under = smooth(0, 26, gpa.y - y - sight.top + 14);
    lift("gpa", spring((s - 0.24) / 0.2) * under * (1 - out), { grow: 0.035, y, sight });
    const e = spring((s - 0.34) / 0.18) * (1 - out);
    lift("goals", e, { grow: 0.09, y, sight });
    // The subjects under it make way.
    for (const id of ROWS) set(id, "--dy", (20 * e).toFixed(2));
    tidy(y, sight, (id) => (ROWS.includes(id) ? 20 * e : 0));
    return y;
  }
</script>

<Lift screen="grades" id="gpa" style="--up:-1" />
<Lift screen="grades" id="goals" style="--up:2.2" />
