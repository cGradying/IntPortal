<script module lang="ts">
  /** How light the stage is at `p`, px from the phone's middle: -2 to 2 around the chapter's colour, 3 and up is a spark. */
  export const ground = /* glsl */ `
float game(vec2 p, float s) {
  // The back of a card, seen from inside: its checks run down a tunnel, faster with every right answer.
  float r = length(p) + 1.;
  float a = atan(p.y, p.x);
  float heat = uRun / 10.;
  float deep = log(r / 40.) * 3.2 - uTime * 0.12 - s * 3. - uRun * 0.35;
  float twist = a * 12. / PI + deep * 0.35;
  float check = sign(sin(deep * PI)) * sign(sin(twist * PI));
  // Light comes off the phone in rays once the run is going.
  float rays = smoothstep(0.35, 0.9, sin(a * 9. - uTime * 0.25 - s * 4.)) * heat;
  float open = smoothstep(0.08, 0.3, s) * smoothstep(0.1, 0.5, r / uFar + s);
  return (check * (0.62 + 0.5 * heat) + rays * 1.1 + 0.5 * (1. - r / uFar) * heat) * open;
}`;
</script>

<script lang="ts">
  // Spec 077 C14, 080 C8: a round of the study game. Each card is answered, comes off the pile, goes round the phone
  // and back behind it, and the score panel climbs with the run by the app's own rules.
  import { mult, toNext } from "$app_lib/study/game";
  import { pixels } from "$app_lib/pixelNum";
  import Lift from "../phone/Lift.svelte";
  import { hang, hands, spring } from "../phone/hands";
  import { part } from "../phone/screens";
  import { answers, clamp, RUN, smooth } from "../story";
  import { off, reveal, type Sight } from "./view";

  const { say, draw, dress, set, lift, tidy, write } = hands("game");
  /** What a card has on its other side: the pile's own art. */
  const SWIRL = part("game", "pile").html.match(/src='([^']+)'/)![1];
  const FRONTS = ["card", "card1", "card2", "card3", "card4"];
  const BACKS = ["back0", "back1", "back2", "back3", "back4"];
  /** The round is as long as the run, and one more. */
  const ROUND = RUN.length;
  /** What the round asks. The app's sample deck has the first five; the other six are on the same cards. */
  const ASKS = [
    ["DATA STRUCTURES", "Big-O of merge sort", "O(n log n)"],
    ["DATA STRUCTURES", "Stack", "Last in, first out"],
    ["DATA STRUCTURES", "Queue", "First in, first out"],
    ["DATA STRUCTURES", "Graph", "Vertices joined by edges"],
    ["LOGIC AND SETS", "Tautology", "True under every assignment"],
    ["DATA STRUCTURES", "Linked list", "Nodes joined by pointers"],
    ["LOGIC AND SETS", "Contrapositive", "If not q, then not p"],
    ["DATA STRUCTURES", "Hash table", "Keys mapped to slots"],
    ["LOGIC AND SETS", "Power set", "The set of all subsets"],
    ["DATA STRUCTURES", "Binary tree", "Two children at most"],
    ["DATA STRUCTURES", "Big-O of binary search", "O(log n)"],
  ];
  const SAID = ["Tara, simulan natin!", "Tama!", "Galing!", "Tatlo na!", "Sige pa!", "Ayos!", "Anim na!", "Tama!", "Bilis mo!", "Galing!", "Sampu na!"];
  const GROW = 0.062;
  const GOLD = "#f5b227";
  const BITS = Array.from({ length: 18 }, (_, i) => ({ turn: (i / 18) * 360 + (i % 3) * 9, far: 0.6 + ((i * 37) % 40) / 100, c: [GOLD, "#fff6dc", "#7a1128"][i % 3] }));
  let scene: HTMLElement;

  /** The cards go with the page. Once it stops, the one that is on its way gets there: up, turned over, or gone. */
  let cards = 0;
  let was = 0;
  let moved = 0;
  let last = 0;
  function follow(run: number) {
    const now = performance.now();
    if (run !== was) [was, moved] = [run, now];
    const at = Math.floor(run);
    const rest = at + [0.17, 0.48, 1.17][run - at < 0.3 ? 0 : run - at < 0.72 ? 1 : 2];
    const to = now - moved < 90 || run === 0 || run === 10 ? run : Math.min(10, rest);
    // Come back to after a while, or somewhere else on the page: it is there at once.
    if (now - last > 400 || Math.abs(to - cards) > 2) cards = to;
    else cards += (to - cards) * (1 - Math.exp((last - now) / 90));
    last = now;
    return Math.abs(to - cards) < 0.02 ? (cards = to) : cards;
  }

  export function play(s: number, sight: Sight, out: number) {
    const run = answers(s);
    const right = Math.round(run);
    const { score, streak } = RUN[right];
    const m = mult(streak);
    const next = toNext(streak);

    // The panel.
    say("mult", `x${m}`);
    dress("mult", "color", m > 1 ? GOLD : "#f4ecd8");
    draw("mult", `${m > 1}`, (el) => (el.parentElement!.style.cssText += `;opacity:${m > 1 ? 1 : 0.6};color:${m > 1 ? GOLD : "#f4ecd8"}`));
    say("next", next ? `x${m + 1} in ${next.need}` : "Max combo");
    say("line", SAID[right]);
    say("count", `${Math.min(right + 1, ROUND)} / ${ROUND}`);
    const digits = pixels(`${score}`);
    // As in the app, the panel's middle makes room for a longer score.
    const room = Math.max(0, digits.w * 3 - 40);
    dress("track", "width", `${154 - room}px`);
    dress("meter", "width", `${(next?.frac ?? 1) * (154 - room)}px`);
    for (const k of ["ring", "heat"]) dress(k, "translate", `${-room}px`);
    draw("score", `${score}`, (el) => {
      el.innerHTML = `<svg style="right:0;top:0;width:${digits.w * 3}px;height:21px" viewBox="0 0 ${digits.w} 7" shape-rendering="crispEdges"><path fill="${GOLD}" d="${digits.on.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join("")}"/></svg>`;
    });
    draw("segs", `${right}`, (el) => {
      const w = (358 - 3 * (ROUND - 1)) / ROUND;
      el.innerHTML = Array.from({ length: ROUND }, (_, i) => `<i style="left:${(i * (w + 3)).toFixed(2)}px;top:0;width:${w.toFixed(2)}px;height:12px;${i < right ? "background:#e8b04a" : `background:#120914;box-shadow:inset 0 0 0 ${i === right ? "2px #e8b04a" : "1px rgba(244,236,216,.16)"}`}"></i>`).join("");
    });

    const y = reveal(GROW, [[36, 550], [84, 550], [106, 466], [254, 466]], sight);
    const e = spring((s - 0.24) / 0.12) * (1 - out);
    // The panel and LAR come off it as one piece.
    const hold = hang(170 - y, GROW * e, sight);
    for (const id of ["hud", "lar"]) lift(id, e, { grow: GROW, y, sight, hold });
    // The row over the panel stays under the status bar when the page is scrolled as far as that.
    lift("segs", 90 - y > sight.top - 8 ? e : 0, { grow: GROW, y, sight, hold });
    tidy(y, sight);
    // The card in front, and the one that is on its way.
    const on = follow(run);
    const at = Math.min(ROUND - 1, Math.floor(on));
    const way = on - at;
    const last = at === ROUND - 1;
    // The first is turned over before it is answered, the last one after the run: its answer stays.
    const turned = at ? smooth(0.18, 0.46, way) : smooth(0.31, 0.39, s);
    const face = last ? smooth(0.84, 0.885, s) : turned;
    const go = last ? 0 : smooth(0.5, 1, way);
    // The next one stays on the pile until this one has left, and comes up from there.
    const rises = last ? smooth(0.82, 0.85, s) : at ? smooth(0, 0.16, way) : 1;
    const now = at % FRONTS.length;
    const then = (at + 1) % FRONTS.length;
    for (const [i, id] of [...FRONTS, ...BACKS].entries()) {
      const front = i < FRONTS.length;
      const n = i % FRONTS.length;
      const mine = n === now;
      const shows = mine ? (front ? face < 0.5 : face >= 0.5) : front && n === then && go > 0.02;
      lift(id, mine ? e * rises : 0, { grow: GROW, y, sight, gone: !shows });
      if (!shows) continue;
      const [deck, asks, means] = ASKS[mine ? at : at + 1];
      write(id, [deck, asks, front ? "Tap to show the meaning" : means]);
      if (!mine) continue;
      // A turn on its own middle, then the way round the phone, to its left, no further out than there is room.
      const angle = (go * 178 * Math.PI) / 180;
      const far = 40 + off(GROW, sight) * e + 4 * go * (1 - go) * Math.min(sight.left, 120);
      const most = go > 0.05 ? (195 + 0.8 * Math.min(sight.left, 150) - 179 * Math.abs(Math.cos(angle))) / Math.sin(angle) : far;
      // It turns over its long side, and comes up as far as it has to for that.
      const turn = front ? face * 180 : (face - 1) * 180;
      const clear = 104 * Math.abs(Math.sin((turn * Math.PI) / 180));
      set(id, "--turn", `${turn.toFixed(1)}deg`);
      set(id, "--round", `${(-go * 178).toFixed(1)}deg`);
      set(id, "--far", `${(go ? Math.min(far, most) : 40 + off(GROW * e * rises, sight) + clear).toFixed(1)}px`);
      set(id, "--fades", clamp((1 - go) * 12).toFixed(2));
    }
    // The ratings wake once the answer shows.
    const awake = face >= 0.5 && go < 0.3;
    set("rated", "visibility", awake ? "visible" : "hidden");
    set("rates", "visibility", awake ? "hidden" : "visible");
    scene.style.setProperty("--run", clamp(run / 10).toFixed(4));
    scene.style.setProperty("--s", s.toFixed(4));
    scene.style.setProperty("--o", out.toFixed(4));
    scene.style.setProperty("--y", y.toFixed(2));
    scene.style.setProperty("--room", `${Math.min(sight.left, 120).toFixed(0)}px`);
    return y;
  }
</script>

<div class="scene" bind:this={scene}>
  {#each [...FRONTS, ...BACKS] as id (id)}<Lift screen="game" {id}><img class="rear" src={SWIRL} alt="" /></Lift>{/each}
  {#each ["hud", "segs", "lar"] as id (id)}<Lift screen="game" {id} style="--up:3.3" />{/each}
  <div class="burst">{#each BITS as b (b.turn)}<i style="--turn:{b.turn}deg;--far:{b.far};background:{b.c}"></i>{/each}</div>
</div>

<style>
  .scene {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
  }
  .scene :global(.lift:is([data-lift^="card"], [data-lift^="back"])) {
    /* It swings out round the phone's own middle and ends behind it. */
    transform: translate3d(0, calc((var(--hold, 0) - var(--y, 0) + 9 * var(--e, 0)) * 1px), 0) translateZ(-40px) rotateY(var(--round, 0deg)) translateZ(var(--far, 40px)) rotateX(var(--turn, 0deg));
    opacity: var(--fades, 1);
  }
  .scene :global(.lift:is([data-lift^="card"], [data-lift^="back"]) > i) {
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
  }
  /* The app deals a card with this side up. */
  .rear {
    inset: 0;
    width: 100%;
    height: 100%;
    transform: rotateY(180deg);
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    clip-path: polygon(0 8px, 4px 8px, 4px 4px, 8px 4px, 8px 0, calc(100% - 8px) 0, calc(100% - 8px) 4px, calc(100% - 4px) 4px, calc(100% - 4px) 8px, 100% 8px, 100% calc(100% - 8px), calc(100% - 4px) calc(100% - 8px), calc(100% - 4px) calc(100% - 4px), calc(100% - 8px) calc(100% - 4px), calc(100% - 8px) 100%, 8px 100%, 8px calc(100% - 4px), 4px calc(100% - 4px), 4px calc(100% - 8px), 0 calc(100% - 8px));
  }
  .scene :global(:is([data-lift="segs"], [data-lift="lar"]) .shade) {
    display: none;
  }
  .burst {
    position: absolute;
    left: 50%;
    top: calc(358px - 1px * var(--y, 0));
    /* Behind the panel and the card, so no piece of it crosses them. */
    transform: translateZ(24px);
  }
  .burst i {
    --k: clamp(0, (var(--s) - 0.79) / 0.105, 1);
    position: absolute;
    width: 11px;
    height: 11px;
    opacity: calc(min(var(--k) * 40, (1 - var(--k)) * 5) * (1 - var(--o)));
    transform: rotateZ(var(--turn)) translateX(calc((1 - (1 - var(--k)) * (1 - var(--k))) * var(--far) * (195px + var(--room, 60px))));
  }
  @media (prefers-reduced-motion: reduce) {
    .burst {
      display: none;
    }
  }
</style>
