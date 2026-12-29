<script module lang="ts">
  /** How light the stage is at `p`, px from the phone's middle: -2 to 2 around the chapter's colour, 3 and up is a spark. */
  export const ground = /* glsl */ `
float today(vec2 p, float s) {
  // The phone is the middle of a clock: rings of minute marks round it, and the minute hand is where the
  // screen's own clock has it. It winds back to 10:46 and runs to 11:42 again. The minutes left are lit, and
  // go out as the hand passes.
  float hand = 42. - 56. * smoothstep(0.3, 0.42, s) * (1. - smoothstep(0.46, 0.86, s));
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
  // Spec 077 C14, 080 C8: the class you're in comes off the phone and counts down, and what's due comes after it.
  import Lift from "../phone/Lift.svelte";
  import { hands, spring } from "../phone/hands";
  import { smooth } from "../story";
  import { reveal, type Sight } from "./view";

  const { say, dress, set, lift, tidy } = hands("today");
  const ROWS = ["due1", "due2", "due3"];
  const AFTER = ["day", "day1", "day2", "day3", "day4", "day5", "day6", "day7"];

  export function play(s: number, sight: Sight, out: number) {
    // The clock winds back to when the class had 74 minutes to go, and runs to now.
    const left = Math.round(18 + 56 * smooth(0.3, 0.42, s) * (1 - smooth(0.46, 0.86, s)));
    say("left", `${left}m`);
    say("clock", left > 60 ? `10:${120 - left}` : `11:${`${60 - left}`.padStart(2, "0")}`);
    dress("bar", "translate", `${(-left / 0.9).toFixed(2)}%`);

    // The class first, then what is due: together when there is room for both.
    const both = reveal(0.09, [[132, 692], [256, 692], [450, 692]], sight);
    const y = reveal(0.07, [[132, 432], [256, 434]], sight) * smooth(0.3, 0.4, s) * (1 - smooth(0.48, 0.62, s)) + both * smooth(0.48, 0.62, s);
    // It goes back in before it would leave the screen's top.
    const under = smooth(0, 26, 131 - y - sight.top + 14);
    lift("hero", spring((s - 0.3) / 0.16) * under * (1 - out), { grow: 0.07, y, sight });
    const due = spring((s - 0.58) / 0.18) * (1 - out);
    lift("due", due, { grow: 0.1, y, sight, on: ROWS });
    // What is under it makes way.
    for (const id of AFTER) set(id, "--dy", (16 * due).toFixed(2));
    tidy(y, sight, (id) => (AFTER.includes(id) ? 16 * due : 0));
    return y;
  }
</script>

<Lift screen="today" id="hero" style="--up:0.4" />
<Lift screen="today" id="due" on={ROWS} style="--up:1.6" />
