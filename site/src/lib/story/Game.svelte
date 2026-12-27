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
  // Spec 077 C14: ten cards go round the phone. Each one is answered as it comes to the front, turned
  // over to its points, and goes back behind, and the bonus climbs with the run.
  import { mult } from "$app_lib/study/game";
  import { answers, RUN } from "../story";

  let run = $state(0);
  export const play = (s: number) => void (run = answers(s));
  const now = $derived(RUN[Math.round(run)]);
  const POINTS = RUN.slice(1).map((r, i) => r.score - RUN[i].score);
  // What it lifts out of its screen: when, and the top and height of the gap it leaves in %.
  const HOLES = [[0.14, 29.6, 34.2], [0.22, 12.8, 6.8]];
  const BITS = Array.from({ length: 18 }, (_, i) => ({ turn: (i / 18) * 360 + (i % 3) * 9, far: 0.6 + ((i * 37) % 40) / 100, c: ["#f5b227", "#fff6dc", "#7a1128"][i % 3] }));
</script>

{#each HOLES as [a, top, h] (top)}<i class="hole" style="--a:{a};top:{top}%;height:{h}%"></i>{/each}
<div class="wheel" style:--run={run.toFixed(3)}>
  {#each POINTS as points, n (n)}
    <div class="one" style="--n:{n}"><div><i class="back"></i><b class="face pixel">+{points}</b></div></div>
  {/each}
</div>
<div class="m deal" style="--a:.14;--d:.2;--z:30">
  <div class="flip">
    <p><span class="pixel">Data structures</span><b>Big-O of merge sort</b></p>
    <p class="answer"><span class="pixel">Answer</span><b>O(n log n)</b></p>
  </div>
</div>
<div class="m hud" style="--a:.22;--d:.16;--z:var(--up)">
  {#key mult(now.streak)}<strong class="pixel stamp">x{mult(now.streak)}</strong>{/key}
  <span class="pixel"><small>score</small>{now.score}</span>
</div>
<div class="burst">{#each BITS as b (b.turn)}<i style="--turn:{b.turn}deg;--far:{b.far};background:{b.c}"></i>{/each}</div>

<style>
  .wheel,
  .burst {
    /* As wide as the room beside the phone lets it be, so a card never reaches the words. */
    --reach: calc(50 * var(--u) + min(var(--l), var(--r), 30 * var(--u)));
  }
  .wheel {
    --k: calc(clamp(0, (var(--s) - 0.16) / 0.2, 1) - 1);
    --e: calc((1 + 2.1 * var(--k) * var(--k) * var(--k) + 1.1 * var(--k) * var(--k)) * (1 - var(--o)));
    position: absolute;
    left: 50%;
    /* Low on the screen, or as low as the window shows of it. */
    top: min(71%, 100% - var(--b) - 17 * var(--u));
    transform-style: preserve-3d;
    transform: rotateX(-9deg) rotateZ(-3deg);
  }
  .one,
  .one div {
    transform-style: preserve-3d;
  }
  .one {
    --w: calc(17 * var(--u));
    position: absolute;
    width: var(--w);
    height: calc(var(--w) * 1.42);
    left: calc(var(--w) / -2);
    top: calc(var(--w) * -0.71);
    /* Gone before the ring closes and they would lie on each other. */
    opacity: calc(min((var(--s) - 0.16) * 40, 1 - 3 * var(--o)));
    transform: rotateY(calc((var(--n) + 1 - var(--run)) * 36deg + (1 - var(--e)) * 120deg)) translateZ(calc(var(--reach) * var(--e)));
  }
  .one div {
    --f: clamp(0, (var(--run) - var(--n)) * 1.6, 1);
    height: 100%;
    transform: translateY(calc(var(--f) * (1 - var(--f)) * -26 * var(--u))) rotateY(calc(var(--f) * var(--f) * (3 - 2 * var(--f)) * 180deg));
  }
  .one .back,
  .one .face {
    position: absolute;
    inset: 0;
    border-radius: calc(2 * var(--u));
  }
  .one .back {
    background:
      conic-gradient(#5a0f20 25%, #7a1128 0 50%, #5a0f20 0 75%, #7a1128 0) 0 0 / calc(4 * var(--u)) calc(4 * var(--u)),
      #7a1128;
    border: calc(1.2 * var(--u)) solid #fff6dc;
  }
  /* The answered side, on the back until the card turns. A hair in front, so the two never fight. */
  .one .face {
    display: grid;
    place-items: center;
    background: #fff6dc;
    border: calc(1.2 * var(--u)) solid #f5b227;
    color: #7a1128;
    font-size: calc(7.4 * var(--u));
    letter-spacing: 0;
    transform: rotateY(180deg) translateZ(0.6px);
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
  }

  .deal {
    top: 34%;
    height: 20.5%;
    transform-style: preserve-3d;
  }
  .flip {
    --f: clamp(0, (var(--s) - 0.36) / 0.12, 1);
    height: 100%;
    transform-style: preserve-3d;
    transform: rotateY(calc(var(--f) * var(--f) * (3 - 2 * var(--f)) * 180deg));
  }
  .flip p {
    position: absolute;
    inset: 0;
    display: grid;
    align-content: center;
    gap: calc(1.4 * var(--u));
    padding: 0 calc(6 * var(--u));
    border-radius: calc(3.4 * var(--u));
    background: #1d1020;
    box-shadow:
      0 0 0 1px rgba(244, 236, 216, 0.16),
      0 calc(9 * var(--u)) calc(14 * var(--u)) calc(-5 * var(--u)) rgba(11, 7, 16, 0.75);
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
  }
  .flip b {
    font: 800 1.75em / 1.1 var(--site-display);
    letter-spacing: -0.03em;
  }
  .flip .answer {
    background: #fff6dc;
    color: #1d0f21;
    transform: rotateY(180deg);
  }
  .answer .pixel {
    color: #7a1128;
  }

  .hud {
    --up: 22;
    top: 13.6%;
    left: 24%;
    right: calc(-1 * min(var(--r), 16 * var(--u)));
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: calc(2.6 * var(--u)) calc(5 * var(--u)) calc(2.6 * var(--u)) calc(3 * var(--u));
    background: #7a1128;
    border-radius: calc(2.6 * var(--u));
    box-shadow: 0 calc(9 * var(--u)) calc(14 * var(--u)) calc(-5 * var(--u)) rgba(11, 7, 16, 0.75);
  }
  .hud span {
    display: grid;
    justify-items: end;
    font-size: 2.1em;
    line-height: 1;
    letter-spacing: 0;
    color: #f5b227;
    font-variant-numeric: tabular-nums;
  }
  .hud small {
    font-size: 0.36em;
    letter-spacing: 0.1em;
    color: #fff6dc;
  }
  .stamp {
    padding: calc(1 * var(--u)) calc(3 * var(--u));
    border: calc(0.8 * var(--u)) solid #fff6dc;
    font-size: 1.9em;
    line-height: 1.1;
    text-transform: none;
    color: #fff6dc;
    transform: rotate(-6deg);
    animation: stamp 260ms steps(5) both;
  }
  @keyframes stamp {
    from {
      transform: rotate(-16deg) scale(2);
      opacity: 0;
    }
  }
  .burst {
    position: absolute;
    left: 50%;
    top: 42%;
    /* Behind the bonus and the answer, so no piece of it crosses them. */
    transform: translateZ(calc(6 * var(--u)));
  }
  .burst i {
    --k: clamp(0, (var(--s) - 0.74) / 0.22, 1);
    position: absolute;
    width: calc(3 * var(--u));
    height: calc(3 * var(--u));
    opacity: calc(min(var(--k) * 40, (1 - var(--k)) * 5) * (1 - var(--o)));
    transform: rotateZ(var(--turn)) translateX(calc((1 - (1 - var(--k)) * (1 - var(--k))) * var(--far) * var(--reach)));
  }

  @media (max-width: 899px), (max-aspect-ratio: 1/1) {
    .deal {
      top: 30%;
      height: 24%;
    }
    .wheel,
    .burst {
      --reach: calc(50 * var(--u) + min(var(--l), var(--r), 10 * var(--u)));
    }
    .wheel {
      top: min(67%, 100% - var(--b) - 37 * var(--u));
    }
    .hud {
      --up: 14;
      top: 12%;
      left: 12%;
      right: 1%;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .stamp {
      animation: none;
    }
    .burst {
      display: none;
    }
  }
</style>
