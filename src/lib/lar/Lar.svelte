<script lang="ts" module>
  import { activeTheme, app } from "../state.svelte";
  import { larLook } from "../theme";
  import { SIS, THEMES, type Theme } from "./sprite";

  export type { Gesture } from "./sprite";

  /** The colour the student gave him in their theme (047 C12), else the portal they use: Mabini's when it is the only one connected. */
  export const larTheme = (): Theme => {
    const hue = activeTheme()?.lar;
    if (hue != null) return larLook(hue);
    return app.mabiniConnected && !app.sisConnected ? THEMES.mabini : SIS;
  };
</script>

<script lang="ts">
  // LAR on screen: one canvas, drawn by drawLar (sprite.ts) from his pose for
  // the state he is in. A rig eases every change of state, so nothing pops.
  // He wears the colours of the student's portal unless given a `theme`.
  // Pass `t` to drive him from a timeline; without it he keeps his own
  // clock. Reduce Motion holds him in a still pose.
  import { onMount } from "svelte";
  import { animate } from "../quiet";
  import { BOX, H, W, drawLar, hands, rig, type Gesture, type Mood, type State } from "./sprite";

  let {
    size = 4,
    mood,
    gesture = "idle",
    state: mode = "idle",
    theme,
    vx,
    vy,
    t: driven,
    cube = true,
    shadow = true,
    k,
    fit = false,
    label = "LAR, the Lakbay-Aral Robot",
  }: {
    size?: number;
    /** Overrides the face his state would wear. */
    mood?: Mood;
    gesture?: Gesture;
    state?: State;
    /** A portal's ramp and accent; defaults to the portal the student uses. */
    theme?: Theme;
    /** Fly velocity in sprite px per second. */
    vx?: number;
    vy?: number;
    t?: number;
    cube?: boolean;
    shadow?: boolean;
    /** Holds spawn progress (0 to 1) instead of his clock: run it down and the fire takes him back. */
    k?: number;
    /** Take up the room his cube, mitts and glow reach, so a box round him never clips them. */
    fit?: boolean;
    label?: string;
  } = $props();

  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let own = $state(0);
  const t = $derived(driven ?? (reduce ? 0 : own));
  const look = $derived(theme ?? larTheme());

  onMount(() => {
    if (driven !== undefined || reduce) return;
    const start = performance.now();
    // His slow states need no more than 30 frames a second (065 C9); what is quick keeps every frame.
    const calm = () => (mode === "idle" || mode === "think" || mode === "sleep" ? 33 : 0);
    return animate((now) => (own = (now - start) / 1000), () => canvas, calm);
  });

  // Starts idle, so a first state of error or spawn plays its entrance.
  const r = rig();
  const mitts = hands();
  let canvas: HTMLCanvasElement;
  const BW = BOX.x1 - BOX.x0;
  const BH = BOX.y1 - BOX.y0;

  $effect(() => {
    const now = t;
    const o = k === undefined ? { vx, vy } : { vx, vy, k };
    r.set(mode, now, o);
    const p = r.at(now, o, reduce);
    if (mood && mood !== "open") p.mood = mood;
    mitts.at(gesture, now, reduce).forEach((g, i) => {
      const m = p.mitts[i];
      m.x += g.dx;
      m.y += g.dy;
      m.rot += g.rot;
      if (g.thumb) m.kind = "thumb";
    });
    const dpr = Math.min(3, devicePixelRatio || 1);
    const s = size * dpr;
    const w = Math.round(BW * s);
    const h = Math.round(BH * s);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(s, 0, 0, s, -BOX.x0 * s, -BOX.y0 * s);
    drawLar(ctx, p, look, now, { cube, shadow });
  });
</script>

<span class="lar" class:fit role="img" aria-label={label} style:width="{(fit ? BW : W) * size}px" style:height="{(fit ? BH : H) * size}px" style:--s="{size}px">
  <canvas bind:this={canvas} style:left="{fit ? 0 : BOX.x0 * size}px" style:top="{fit ? 0 : BOX.y0 * size}px" style:width="{BW * size}px" style:height="{BH * size}px"></canvas>
</span>

<style>
  /* The mitts float 5 sprite pixels past the body on each side. */
  .lar {
    position: relative;
    display: inline-block;
    flex: none;
    margin-inline: calc(var(--s) * 5);
  }
  .lar.fit {
    margin-inline: 0;
  }
  /* The canvas is wider than the span on purpose (the mitts float past it), so
     a page's max-width on canvases would squash him. */
  canvas {
    position: absolute;
    max-width: none;
    pointer-events: none;
    image-rendering: pixelated;
  }
</style>
