<script lang="ts">
  // Spec 077 C10: one phone tells the story. It is on the first screen already, where an intro (intro/) says
  // where it is until the first chapter. Then it stays put while the page scrolls, and the whole screen takes each
  // chapter's colour through the portal's own dither. In each chapter the pieces it is about come out of the phone, over a ground a
  // shader draws (story/). Nothing may cover the words or leave the window: the pieces are told how much room
  // there is beside the phone. Everything follows the scroll, so it runs backwards too. Reduce Motion holds the first
  // screen still and fades between chapters.
  import { onMount, type Snippet } from "svelte";
  import { animate } from "$app_lib/quiet";
  import Lar from "$app_lib/lar/Lar.svelte";
  import PixelIcon from "$app_lib/PixelIcon.svelte";
  import * as Today from "./story/Today.svelte";
  import * as Free from "./story/Free.svelte";
  import * as Paste from "./story/Paste.svelte";
  import * as Game from "./story/Game.svelte";
  import * as Grade from "./story/Grade.svelte";
  import "./story/pieces.css";
  import { air, type Box } from "./story/air";
  import { ground } from "./story/ground";
  import { cue, spots as heard } from "./sound/sound.svelte";
  import { chapter, intro as opened, listener } from "./sound/story";
  import { lar as talking } from "./lar/now.svelte";
  import { placed, type Intro, type Pose } from "./intro/types";
  import { answers, at, CHAPTERS, clamp, disc, lamp, played, smooth, SPAN, waves } from "./story";

  let { intro, children }: { intro: Intro; children: Snippet } = $props();

  const LAST = CHAPTERS.length - 1;
  /** Screens of scrolling from the first chapter settling to the last one letting go. */
  const RUN = (LAST + 0.78) * SPAN;
  let calm = $state(false);
  /** The same with Reduce Motion. */
  const SHORT = 0.8;
  /** Screens of scrolling before the first chapter settles. */
  const lead = $derived(calm ? SHORT : intro.length);
  type Scene = { play?: (s: number) => void; from?: (spots: { x: number; y: number }[]) => void };
  const SCENES = [Today, Free, Paste, Game, Grade];
  const GAME = CHAPTERS.findIndex((c) => c.id === "game");
  /** Taller than wide, or narrow: the words go above or below the phone. The same as in the styles. */
  const STACKED = "(max-width: 899px), (max-aspect-ratio: 1/1)";
  /** The window is as tall as the stage. */
  const TALL = "(min-height: 640px)";

  /** What the dots down the right side and the bar at the top take up, in px. */
  const RAIL = 48;
  const NAV = 76;

  /** The phone's metal frame: straight sides and rounded corners, each a strip standing on its edge. */
  const R = 40;
  const BEND = 6;
  const FRAME = [0, 1, 2, 3].flatMap((side) => {
    const turn = side * 90;
    // The corner this side runs into, from the middle of its circle.
    const cx = side === 0 || side === 1 ? `calc(100% - ${R}px)` : `${R}px`;
    const cy = side === 1 || side === 2 ? `calc(100% - ${R}px)` : `${R}px`;
    const rad = (d: number) => (d * Math.PI) / 180;
    const strip = (deg: number, left: string, top: string, width: string) => ({
      // Lit from the top left, like LAR and the portal.
      light: 0.5 - 0.5 * Math.cos(rad(deg - 90 + 125 - 180)),
      style: `left:${left};top:${top};width:${width};transform:translateZ(calc(-1 * var(--deep))) rotateZ(${deg}deg) rotateX(90deg) translateX(-0.8px)`,
      side: width.startsWith("calc") ? side : -1,
    });
    const from = [
      [`${R}px`, "0px"],
      ["100%", `${R}px`],
      [`calc(100% - ${R}px)`, "100%"],
      ["0px", `calc(100% - ${R}px)`],
    ][side];
    const long = side % 2 ? `calc(100% * 20 / 9 - ${2 * R}px)` : `calc(100% - ${2 * R}px)`;
    const step = 90 / BEND;
    const chord = 2 * R * Math.sin(rad(step / 2));
    const at = (c: string, v: number) => c.replace(/^calc\((.*)\)$/, "$1").replace(/^(.*)$/, `calc($1 + ${v.toFixed(2)}px)`);
    return [
      strip(turn, from[0], from[1], long),
      ...Array.from({ length: BEND }, (_, i) => {
        const a = rad(turn - 90 + i * step);
        return strip(turn + (i + 0.5) * step, at(cx, R * Math.cos(a)), at(cy, R * Math.sin(a)), `${(chord + 1.6).toFixed(2)}px`);
      }),
    ];
  });

  let section: HTMLElement;
  let stage: HTMLElement;
  let phone: HTMLElement;
  let lar: HTMLElement;
  let wipe: HTMLCanvasElement;
  let behind: HTMLCanvasElement;
  let before: HTMLCanvasElement;
  let veil: HTMLElement;
  let hero: HTMLElement;
  let dim: HTMLElement;
  let shown = $state(0);
  /** The first chapter is here. */
  let arrived = $state(false);
  /** The phone has a size and a place: until then it isn't shown, so it never jumps. */
  let up = $state(false);
  const texts: HTMLElement[] = [];
  const arts: HTMLElement[] = [];
  const scenes: Scene[] = [];
  const hear = listener(cue);
  /** No WebGL: the stage has the chapter's flat colour. */
  let flat = $state(false);
  /** The stage is inverted as far as its edge, so what is drawn over it there changes too. */
  let night = $state(false);
  /** Where the eased story is, in screens; NaN draws the next frame outright. */
  let cur = NaN;
  /** The page went on while the phone opened: the story catches up with it at a pace one can follow. */
  let behindhand = false;
  // How long the intro is changes what the same scroll position means.
  $effect(() => {
    void lead;
    cur = NaN;
  });

  onMount(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const stacked = matchMedia(STACKED);
    const tall = matchMedia(TALL);
    /** In a short window the stage's lower end is under the window's, so all words go on top. */
    const low = (i: number) => CHAPTERS[i].low && tall.matches;
    let painter = ground(wipe, CHAPTERS.map((c, i) => ({ id: c.id, tones: c.tones, ground: SCENES[i].ground })), () => ((painter = null), (flat = true)));
    flat = !painter;
    const motes = air(behind, before);
    calm = still.matches;
    const opening = intro.start(stage);
    let W = 0;
    let H = 0;
    let ph = 0;
    let wide = true;
    let last = 0;
    let drawn = 0;
    /** Where the page was a frame earlier, in screens. */
    let goal = 0;
    let unmounted = false;
    /** Where each chapter's words are on the stage: x, y, width, height. */
    let words: number[][] = [];
    /** Where the page's own words are before it scrolls. */
    let front: [number, number, number, number] = [0, 0, 0, 0];
    /** Where the marked words of the message are, from the middle of the phone. */
    let spots: number[] = [];
    let look: Parameters<NonNullable<typeof painter>["draw"]>[0] | undefined;

    /** Where the phone rests in a chapter, from the middle of the stage. */
    function rest(i: number) {
      const [x, , w, h] = words[i];
      // On a wide screen it changes sides, and stands in the middle of the room the words leave; on a
      // phone it hangs off the bottom edge, or the top one, right up to the words.
      if (wide) return { x: (i % 2 ? x / 2 : (x + w + W - RAIL) / 2) - W / 2, y: 30 };
      return { x: 0, y: low(i) ? words[i][1] - 28 - ph / 2 - H / 2 : words[i][1] + h + 28 + ph / 2 - H / 2 };
    }

    /** The box round a chapter's words themselves; their column is wider. */
    function around(el: HTMLElement) {
      const range = document.createRange();
      range.selectNodeContents(el);
      // Where the words end up, not where they are on their way there.
      const shows = el.style.getPropertyValue("--v");
      el.style.setProperty("--v", "1");
      const from = el.getBoundingClientRect();
      const all = [...range.getClientRects(), ...[...el.querySelectorAll(".bubble")].map((b) => b.getBoundingClientRect())].filter((b) => b.width > 1 && b.width < from.width - 1);
      el.style.setProperty("--v", shows);
      const x = Math.min(...all.map((b) => b.left));
      const y = Math.min(...all.map((b) => b.top));
      // Measured against its own box, so where it is on its way in or out makes no difference.
      return [x - from.left + el.offsetLeft, y - from.top + el.offsetTop, Math.max(...all.map((b) => b.right)) - x, Math.max(...all.map((b) => b.bottom)) - y];
    }

    /** Where the phone is `q` chapters after the first one settled. */
    function pose(q: number): Pose {
      const { from, t } = at(q);
      const e = smooth(0, 1, t);
      const [a, b] = [rest(from), rest(Math.min(LAST, from + 1))];
      const swing = Math.sin(Math.PI * e);
      // At rest it leans back a little and keeps turning, so what comes off the screen has depth.
      const lean = (i: number) => (wide ? (i % 2 ? -1 : 1) * (CHAPTERS[i].id === "paste" ? 9 : 25 - 11 * played(q, i)) : (i % 2 ? -1 : 1) * (9 - 6 * played(q, i))) * smooth(0, 0.5, played(q, i));
      return {
        x: a.x + (b.x - a.x) * e,
        y: a.y + (b.y - a.y) * e,
        rx: wide ? 5 * (1 - swing) : 0,
        // It turns toward where it's going; on a small screen, where it only moves up and down, side to side.
        ry: swing * (wide ? Math.sign(b.x - a.x) * 34 : from % 2 ? 26 : -26) + lean(from) * (1 - e) + lean(Math.min(LAST, from + 1)) * e,
        rz: 0,
        scale: 1 - swing * 0.07,
      };
    }

    function layout() {
      W = stage.clientWidth;
      H = stage.clientHeight;
      wide = !stacked.matches;
      words = texts.map(around);
      const room = Math.min(...words.map(([x, , w], i) => (i % 2 ? x : W - RAIL - x - w)));
      // Three quarters of the phone fit beside the longest words above it.
      const shows = Math.min(...words.map(([, y, , h], i) => (low(i) ? y - NAV : H - y - h) - 28));
      const pw = Math.max(120, Math.round(wide ? Math.min(400, (H - 84) * 0.45, room * 0.66) : Math.min(W * 0.76, H * 0.46, 400, shows / 1.64)));
      ph = (pw * 20) / 9;
      phone.style.width = `${pw}px`;
      // A real phone is about a ninth as deep as it is wide.
      phone.style.setProperty("--deep", `${Math.round(pw * 0.11)}px`);
      const pad = wide ? 9 : 7;
      phone.style.setProperty("--pad", `${pad}px`);
      phone.style.setProperty("--u", `${(pw - 2 * pad) / 100}px`);
      const head = section.getBoundingClientRect().top + scrollY;
      section.style.setProperty("--head", `${head}px`);
      // Where they are before an intro moves them.
      front = [hero.offsetLeft, hero.offsetTop, hero.offsetWidth, hero.offsetHeight];
      opening.size({ W, H, fold: Math.min(H, innerHeight - head), nav: NAV, wide, pw, ph, pad, words: front, end: pose(0), lead: (section.offsetHeight - H) * (lead / (RUN + lead)) });
      painter?.size(W, H, [pw / 2, ph / 2]);
      motes?.size(W, H);
      cur = NaN;
      CHAPTERS.forEach((_, i) => {
        const p = rest(i);
        const [x, , w] = words[i];
        // The room around the phone's screen, for the pieces: to the words or the window's edge on either
        // side, and how much of the screen is out of sight above and below.
        const left = W / 2 + p.x - pw / 2 + pad;
        const right = W - (W / 2 + p.x + pw / 2 - pad);
        const top = H / 2 + p.y - ph / 2 + pad;
        for (const [k, v] of Object.entries({
          l: wide && !(i % 2) ? left - x - w - 24 : left - 12,
          r: wide && i % 2 ? x - (W - right) - 24 : right - RAIL + (wide ? 0 : 8),
          t: Math.max(0, NAV - top),
          b: Math.max(0, top + ph - 2 * pad - H),
        }))
          arts[i].style.setProperty(`--${k}`, `${Math.max(0, v).toFixed(0)}px`);
        // The message's own words fly into the list, so its scene has to know where they are.
        const el = texts[i];
        const marks = [...el.querySelectorAll<HTMLElement>("mark")];
        if (!marks.length) return;
        const from = marks.map((m) => ({ x: el.offsetLeft + m.offsetLeft + m.offsetWidth / 2 - W / 2 - p.x, y: el.offsetTop + m.offsetTop + m.offsetHeight / 2 - H / 2 - p.y }));
        spots = from.flatMap((f) => [f.x, f.y]);
        scenes[i].from?.(from);
      });
    }

    const screen = phone.querySelector(".screen")!;
    /** Draws the air: the near motes go behind the phone's pieces, so it needs to know where those are now. */
    function float(l: NonNullable<typeof look>, scrolled: number, now: number) {
      const top = stage.getBoundingClientRect();
      const box = (el: Element): Box => {
        const b = el.getBoundingClientRect();
        return [b.x - top.x, b.y - top.y, b.width, b.height];
      };
      const all = l.still ? [] : [...arts[l.t > 0.5 ? l.from + 1 : l.from].querySelectorAll(".m, .one, .fly:not(.drop)")];
      motes?.draw(l, box(screen), all.filter((el) => !el.classList.contains("fly") || +getComputedStyle(el).opacity > 0).map(box), scrolled, now);
    }

    function frame(now: number) {
      const dt = Math.min(100, now - last);
      // Out of view, or in a tab behind another one, there are no frames.
      const paused = now - last > 300;
      last = now;
      const r = section.getBoundingClientRect();
      const travel = r.height - H;
      const units = RUN + lead;
      const to = clamp(-r.top / travel) * units;
      // Come back to from below, or sent somewhere else by the browser: it is there at once, and nothing plays on the way.
      if (Math.abs(to - goal) > 1.5 || (paused && Math.abs(to - cur) > 1)) cur = NaN;
      goal = to;
      const was = cur;
      const fresh = Number.isNaN(cur);
      // A wheel turns in steps; the story eases after it. A finger is already smooth.
      if (Number.isNaN(cur) || still.matches || Math.abs(to - cur) < 0.0004) cur = to;
      else {
        const step = (to - cur) * (1 - Math.exp(-dt / 80));
        cur += behindhand ? Math.min(step, dt * 0.0026) : step;
      }
      const px = travel / units;
      const p = opening.time(to * px, cur * px, fresh ? -1 : dt);
      // The first chapter waits until the phone is open.
      if (p < 1 && !still.matches) {
        behindhand = cur > lead;
        cur = Math.min(cur, lead);
      } else if (to - cur < 0.3) behindhand = false;
      // At rest only the ground moves, slowly: twenty times a second is enough. The first screen keeps moving.
      const quiet = cur === was && look && (still.matches || (p === 1 && arrived));
      if (quiet && (still.matches || now - drawn < 48)) return;
      drawn = now;
      if (quiet) {
        float(look!, 0, now);
        return painter?.draw(look!, now / 1000);
      }

      const q = (cur - lead) / SPAN;
      const { from, t } = at(q);
      const play = (i: number) => played(q, i);
      // The colour and the phone turn over the whole move; the words leave first and arrive last.
      const e = smooth(0, 1, t);
      const a = rest(from);
      const b = rest(Math.min(LAST, from + 1));
      let posed = p < 1 ? opening.pose(still.matches ? 0 : p, now) : pose(q);
      let alpha = 1;
      // With Reduce Motion the first screen is there or the first chapter is, never something in between. One
      // short fade takes one to the other, at its own speed, so no place to stop shows half of either.
      const inside = still.matches ? p >= 0.5 : p === 1;
      if (still.matches && inside) {
        posed = { ...(e < 0.5 ? a : b), rx: 0, ry: 0, rz: 0, scale: 1 };
        alpha = Math.abs(2 * e - 1);
      }
      if (still.matches && up && inside !== arrived) stage.animate({ opacity: [0, 1] }, { duration: 240, easing: "ease-out" });
      const { x, y, ry } = posed;
      phone.style.transform = `translate(-50%, -50%) ${placed(posed)}`;
      if (p < 1 || !arrived) opening.draw(still.matches ? +inside : p, now, posed);
      phone.style.opacity = `${alpha}`;
      // LAR keeps to the side the words are on, and walks across when it changes.
      const over = still.matches ? Math.round(e) : e;
      const side = wide ? -Math.sign(a.x) + (Math.sign(a.x) - Math.sign(b.x)) * over : -1;
      lar.style.setProperty("--side", side.toFixed(3));
      // One LAR at a time (C15): while the study game is up, he is the one on its screen.
      const away = clamp(played(q, GAME) * 4) * (1 - clamp((q - GAME - 0.86) * 8));
      lar.style.opacity = ((still.matches ? alpha : wide ? 1 : 1 - smooth(0.2, 0.34, p)) * (1 - away)).toFixed(3);
      texts.forEach((el, i) => {
        const v = i === from ? 1 - smooth(0, 0.36, t) : i === from + 1 ? smooth(0.64, 1, t) : 0;
        const o = i === 0 && p < 1 ? (still.matches ? +inside : smooth(0.86, 0.99, p)) : v;
        el.style.opacity = o.toFixed(3);
        el.style.setProperty("--v", still.matches ? "1" : o.toFixed(3));
        el.style.transform = still.matches || i !== from ? "" : `translateY(${(-(1 - o) * 26).toFixed(1)}px)`;
        const gone = i === from ? t : i < from ? 1 : 0;
        const on = play(i) > 0 && gone < 1 && !(still.matches && !inside);
        arts[i].classList.toggle("shown", on);
        if (!on) return;
        arts[i].style.setProperty("--s", play(i).toFixed(4));
        // With Reduce Motion the pieces don't go back into the phone, they fade with it.
        const out = smooth(0, 0.42, gone);
        arts[i].style.setProperty("--o", still.matches ? "0" : out.toFixed(4));
        arts[i].style.opacity = still.matches ? `${1 - out}` : "";
        scenes[i].play?.(still.matches ? 1 : play(i));
      });
      dim.style.opacity = `${smooth(0.2, 0.4, play(from)) * (1 - smooth(0, 0.7, t))}`;
      const cx = W / 2 + x;
      const cy = H / 2 + y;
      const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
      const next = Math.min(LAST, from + 1);
      const rims = still.matches || (from !== GAME && from + 1 !== GAME) ? [] : waves(play(GAME), from === GAME ? t : 0).map((r) => r * far);
      const discs = rims.map((r) => disc(cx, cy, r, far, W, H)).join("");
      veil.style.clipPath = discs && `path(evenodd, "${discs}")`;
      veil.hidden = !discs;
      night = rims.filter((r) => r > W - cx).length % 2 === 1;
      const [la, lb] = [from, next].map((i) => lamp(i, still.matches ? 1 : play(i)));
      const lit = la.map((v, k) => (v + (lb[k] - v) * e) * [(ph * 9) / 40, ph / 2, 1][k]) as [number, number, number];
      if (p < 1 && opening.lamp && !still.matches) lit[2] = Math.max(lit[2], opening.lamp(p, now));
      look = { from, t, played: still.matches ? [1, 1] : [play(from), play(next)], phone: [cx, cy], far, lamp: lit, face: ry, words: [words[from], words[next]], waves: rims, run: still.matches ? 10 : answers(play(GAME)), spots, ring: (!still.matches && p < 1 && opening.ring?.()) || [0, 0], still: still.matches };
      // Nothing plays with Reduce Motion, so the first chapter's ground comes with its phone, not before.
      wipe.style.opacity = still.matches && !inside ? "0" : "";
      painter?.draw(look, now / 1000);
      heard.story = p < 1 ? opened(p) : chapter(from, t, play(GAME));
      hear(Object.fromEntries(CHAPTERS.map((c, i) => [c.id, i === from || i === from + 1 ? play(i) : 0])));
      float(look, Number.isNaN(was) ? 0 : (cur - was) * H, now);
      shown = t > 0.5 ? from + 1 : from;
      talking.wow = p < 1 && !!opening.busy?.();
      arrived = inside;
      up = true;
    }

    const ro = new ResizeObserver(layout);
    // The section too: in a low window only its height changes with the window's.
    [section, stage, hero, ...texts].forEach((el) => ro.observe(el));
    layout();
    // The words are another size once their fonts are in.
    document.fonts.ready.then(() => unmounted || layout());
    // A screen decoded on the way in would hold up the scroll.
    for (const img of phone.querySelectorAll("img")) img.decode().catch(() => {});
    const reset = () => {
      calm = still.matches;
      cur = NaN;
    };
    still.addEventListener("change", reset);
    const stop = animate(frame, () => stage);
    const stir = (e: PointerEvent) => e.pointerType === "mouse" && motes?.stir(e.clientX, e.clientY - stage.getBoundingClientRect().top, performance.now());
    addEventListener("pointermove", stir, { passive: true });
    return () => {
      removeEventListener("pointermove", stir);
      unmounted = true;
      stop();
      opening.stop();
      ro.disconnect();
      still.removeEventListener("change", reset);
    };
  });

  function go(i: number) {
    const travel = section.offsetHeight - stage.offsetHeight;
    // Where the chapter's own scene has finished.
    const top = section.getBoundingClientRect().top + scrollY + ((lead + (i + 0.6) * SPAN) / (RUN + lead)) * travel;
    scrollTo({ top });
  }
</script>

<section class="story" data-sound="story" bind:this={section} style="--full:{(RUN + intro.length) * 100}svh;--short:{(RUN + SHORT) * 100}svh" aria-labelledby="hero-h">
  <div class="stage {intro.name}" class:lit={CHAPTERS[shown].colour} class:up class:arrived class:night class:flat style:background-color={flat ? CHAPTERS[shown].colour : undefined} bind:this={stage}>
    <canvas class="wipe" hidden={flat} bind:this={wipe} aria-hidden="true"></canvas>
    <canvas class="wipe" bind:this={behind} aria-hidden="true"></canvas>
    {#if intro.Behind}<div class="behind" class:over={arrived} aria-hidden="true"><intro.Behind /></div>{/if}
    <div class="words" class:over={arrived} bind:this={hero}>{@render children()}</div>
    <div class="phone" bind:this={phone}>
      <i class="back"></i>
      {#each FRAME as f}
        <i class="edge" style="{f.style};--light:{(f.light * 100).toFixed(0)}%">{#if f.side === 1}<b style="left:22%;width:13%"></b>{:else if f.side === 3}<b style="right:20%;width:8%"></b><b style="right:30%;width:8%"></b>{/if}</i>
      {/each}
      <div class="screen">
        {#each CHAPTERS as c, i (c.id)}
          <div class="layer" class:on={i === shown} class:under={i < shown} style:z-index={i}>
            <img src={c.src} alt={c.alt} decoding="async" width="450" height="1000" />
            {#if c.id === "paste"}<i class="empty"></i>{/if}
          </div>
        {/each}
        <i class="dim" bind:this={dim}></i>
        {#if intro.Glass}<div class="glass" class:over={arrived} aria-hidden="true"><intro.Glass /></div>{/if}
      </div>
      {#each SCENES as { default: Pieces }, i (i)}<div class="art" bind:this={arts[i]} aria-hidden="true"><Pieces bind:this={scenes[i]} /></div>{/each}
      <div class="lar" bind:this={lar} aria-hidden="true"><div class="self" class:away={CHAPTERS[shown].id === "game"}><Lar size={4} gesture={arrived ? CHAPTERS[shown].gesture : talking.says ? "reach" : "wave"} mood={talking.wow ? "wow" : !arrived && talking.says ? "happy" : undefined} cube={arrived || !talking.form} shadow={false} label="" /></div></div>
    </div>
    {#each CHAPTERS as c, i (c.id)}
      <article class:right={i % 2 === 1} class:low={c.low} class:ink={c.colour} bind:this={texts[i]}>
        <h2>{#each c.title.split(" ") as word, n (n)}<span class="word"><span style:--n={n}>{word}</span></span>{" "}{/each}</h2>
        <p>{c.body}</p>
        {#if c.id === "paste"}
          <p class="bubble"><b>Class rep</b>Guys, reminders:<br />COMP 20073 <mark>Problem Set 2</mark> due <mark>Thursday</mark><br />GEED 10053 <mark>PETA 1</mark> due <mark>Nov 20</mark></p>
        {/if}
      </article>
    {/each}
    {#if intro.Front}<div class="front" class:over={arrived}><intro.Front /></div>{/if}
    <div class="veil" bind:this={veil} hidden></div>
    <canvas class="wipe near" bind:this={before} aria-hidden="true"></canvas>
    <ol class="rail" aria-label="Parts of the story">
      {#each CHAPTERS as c, i (c.id)}
        <li><button class:on={i === shown} aria-label={c.title} aria-current={i === shown ? "step" : undefined} onclick={() => go(i)}></button></li>
      {/each}
      <li><a href="#after-story" aria-label="Skip the story"><PixelIcon name="down" size={12} /></a></li>
    </ol>
  </div>
</section>

<style>
  /* The stage is as tall as the screen with the browser's bars tucked away, so nothing shows under it
     when they go; --bar is what they cover while they're out. */
  .story {
    --run: var(--full);
    --bar: calc(max(640px, 100lvh) - max(640px, 100svh));
    /* What stands above the stage before the page scrolls: the beta bar and the menu. */
    --head: 36px;
    position: relative;
    /* It runs behind the site's bar, which floats over it. */
    margin-top: calc(-1 * var(--nav));
    height: calc(max(640px, 100lvh) + var(--run));
  }
  .stage {
    position: sticky;
    top: 0;
    height: max(640px, 100lvh);
    overflow: hidden;
    /* Nor may the browser scroll it, to a word it found in there. */
    overflow: clip;
    perspective: 1400px;
    /* The page's own dots. */
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='15' height='15'%3E%3Crect y='12' width='3' height='3' fill='%23f5b227' fill-opacity='.26'/%3E%3C/svg%3E") left bottom / 15px 15px var(--void);
  }
  .behind,
  .front {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .behind {
    z-index: 1;
  }
  .words {
    position: absolute;
    z-index: 2;
  }
  .front {
    z-index: 4;
  }
  /* Over the phone's first screen, in the phone's own corners. 1cqw is 1% of its width. */
  .glass {
    position: absolute;
    inset: 0;
    z-index: 100;
  }
  .over {
    visibility: hidden;
  }
  .stage::after {
    content: "";
    position: absolute;
    inset: 0;
    background: radial-gradient(rgba(23, 11, 26, 0.17) 1.5px, transparent 2px) 0 0 / 15px 15px;
    pointer-events: none;
  }
  .wipe {
    position: absolute;
    left: 0;
    top: 0;
    max-width: none;
    image-rendering: pixelated;
  }
  /* Over the ground and the words, under the phone: whatever a wave has passed is inverted, words and all,
     so they stay as easy to read. Hues are kept, so violet stays violet. */
  .veil {
    position: absolute;
    inset: 0;
    z-index: 2;
    pointer-events: none;
    -webkit-backdrop-filter: invert(1) hue-rotate(180deg);
    backdrop-filter: invert(1) hue-rotate(180deg);
  }
  .near {
    z-index: 4;
    pointer-events: none;
  }
  .phone {
    position: absolute;
    z-index: 3;
    left: 50%;
    top: 50%;
    width: 300px;
    aspect-ratio: 9 / 20;
    padding: 9px;
    border-radius: 40px;
    background: #050307;
    box-shadow: inset 0 0 0 1.5px #7d7389;
    transform: translate(-50%, -50%);
    transform-style: preserve-3d;
    will-change: transform;
    opacity: 0;
    /* How deep the body is. */
    --deep: 34px;
  }
  .up .phone {
    animation: come 520ms var(--ease) backwards;
  }
  @keyframes come {
    from {
      opacity: 0;
    }
  }
  .back,
  .edge,
  .edge b {
    position: absolute;
    pointer-events: none;
  }
  .back {
    inset: 0;
    border-radius: inherit;
    background: #1a141f;
    transform: translateZ(calc(-1 * var(--deep)));
  }
  /* The ground draws its shadow, when there is one. */
  .flat .back {
    box-shadow: 0 50px 80px -30px rgba(11, 7, 16, 0.75);
  }
  /* From the back (top) to the glass (bottom): a chamfer, brushed metal, a chamfer. */
  .edge {
    --metal: color-mix(in srgb, #a99fb6 var(--light), #2c2434);
    height: var(--deep);
    transform-origin: 0 0;
    backface-visibility: hidden;
    background: linear-gradient(
      color-mix(in srgb, var(--metal) 45%, #0b0710),
      color-mix(in srgb, var(--metal) 60%, #f4ecd8) 7% 11%,
      color-mix(in srgb, var(--metal) 78%, #0b0710) 17%,
      var(--metal) 48%,
      color-mix(in srgb, var(--metal) 82%, #0b0710) 84%,
      color-mix(in srgb, var(--metal) 45%, #f4ecd8) 91% 96%,
      #7d7389
    );
  }
  /* The buttons on the sides, a little proud of the metal. */
  .edge b {
    top: 30%;
    height: 38%;
    border-radius: 5px;
    background: linear-gradient(color-mix(in srgb, var(--metal) 55%, #f4ecd8), var(--metal) 30%, color-mix(in srgb, var(--metal) 70%, #0b0710));
    box-shadow: 0 0 0 1px rgba(11, 7, 16, 0.55);
  }
  .screen {
    --push: cubic-bezier(0.32, 0.72, 0, 1);
    position: relative;
    height: 100%;
    overflow: hidden;
    isolation: isolate;
    /* A hair above the phone's body: while the phone faces the visitor squarely, Safari would draw only the body. */
    transform: translateZ(0.2px);
    border-radius: 31px;
    background: var(--void-2);
    container-type: inline-size;
  }
  /* A new screen pushes in over the last, as the app's own navigation does (058 C10). */
  .layer {
    position: absolute;
    inset: 0;
    transform: translateX(100%);
    transition:
      transform 560ms var(--push),
      box-shadow 560ms var(--push),
      filter 560ms var(--push);
  }
  /* Only the screen on show casts a shadow: the ones waiting outside would darken its edge. */
  .layer.on {
    transform: none;
    box-shadow: -12px 0 32px rgba(0, 0, 0, 0.5);
  }
  .layer.under {
    transform: translateX(-30%);
    filter: brightness(0.5);
  }
  /* The app comes towards the glass as the portal opens. */
  .opening .layer:first-child > :global(*) {
    transform: scale(calc(1.16 - 0.16 * var(--near, 1)));
    filter: brightness(calc(1.7 - 0.7 * var(--near, 1)));
  }
  .layer img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  /* The screen steps back once its pieces are in front of it. */
  .dim {
    position: absolute;
    inset: 0;
    z-index: 99;
    background: rgba(5, 3, 7, 0.42);
    opacity: 0;
  }
  /* The message fills the Due card, so the screen starts without one. */
  .empty {
    position: absolute;
    left: 0;
    right: 0;
    top: 51.4%;
    height: 34%;
    background: #120a12;
  }
  /* He is on the study game's own screen, so he steps out until that screen has slid away. */
  .self {
    transition: opacity 160ms 460ms;
  }
  .away {
    opacity: 0;
    transition: opacity 80ms;
  }
  .lar {
    position: absolute;
    z-index: 3;
    /* Beside the phone, one hand in front of it, so he hides none of its screen's words. */
    left: calc(50% + var(--side, -1) * (50% + 72px));
    bottom: 3%;
    transform: translateX(-50%);
  }

  article {
    position: absolute;
    z-index: 2;
    left: max(var(--site-gutter), (100% - var(--site-max)) / 2);
    top: 0;
    bottom: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    width: min(540px, 42%);
    padding-top: 60px;
    opacity: 0;
    pointer-events: none;
  }
  article.right {
    left: auto;
    right: max(var(--site-gutter), (100% - var(--site-max)) / 2);
  }
  article h2 {
    font-size: clamp(2.5rem, 4.4vw, 4rem);
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 1;
  }
  /* The heading comes up a word at a time. */
  .word {
    display: inline-block;
    overflow: clip;
    overflow-clip-margin: 0.12em;
    vertical-align: top;
    /* Room for the tail of a g. */
    padding-bottom: 0.3em;
    margin-bottom: -0.22em;
  }
  .word > span {
    display: inline-block;
    transform: translateY(calc((1 - clamp(0, var(--v, 1) * 2.2 - var(--n) * 0.14, 1)) * 130%));
  }
  mark {
    padding: 0 0.12em;
    border-radius: 3px;
    background: rgba(245, 178, 39, 0.45);
    color: inherit;
    font-weight: 600;
  }
  article p {
    margin-top: 20px;
    max-width: 32ch;
    font-size: clamp(1.15rem, 1.6vw, 1.4rem);
    line-height: 1.45;
    color: var(--site-ink-2);
    /* After the heading, whose words come up over its place. */
    opacity: clamp(0, var(--v, 1) * 4 - 3, 1);
  }
  article.ink,
  article.ink > p {
    color: #1d0f21;
  }
  article .bubble {
    align-self: flex-start;
    max-width: 25em;
    margin-top: 28px;
    padding: 14px 18px;
    border-radius: 20px 20px 20px 5px;
    background: #fff6dc;
    font-size: 1.05rem;
    box-shadow: 0 18px 30px -18px rgba(29, 15, 33, 0.6);
  }
  .bubble b {
    display: block;
    font-size: 0.92rem;
    color: #7a1128;
  }

  .rail {
    position: absolute;
    z-index: 4;
    right: max(2px, (var(--site-gutter) - 40px) / 2);
    top: 50%;
    margin: 0;
    padding: 0;
    list-style: none;
    color: var(--parch);
    translate: 0 -50%;
    opacity: 0;
    visibility: hidden;
    transition: opacity var(--t-move) var(--ease);
  }
  .arrived .rail {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
  }
  .lit .rail {
    color: #1d0f21;
  }
  .night .rail {
    color: #f3ecf6;
  }
  .rail button,
  .rail a {
    display: grid;
    width: 44px;
    height: 32px;
    place-items: center;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    cursor: pointer;
  }
  .rail button::before {
    content: "";
    width: 9px;
    height: 9px;
    background: currentColor;
    opacity: 0.4;
    transition: opacity var(--t-quick) var(--ease), scale var(--t-quick) var(--ease);
  }
  .rail button:hover::before,
  .rail button.on::before {
    opacity: 1;
  }
  .rail button.on::before {
    scale: 1.35;
  }
  .rail :focus-visible {
    outline-color: currentColor;
    outline-offset: -4px;
  }

  @media (max-width: 899px), (max-aspect-ratio: 1/1) {
    .stage {
      perspective: 900px;
    }
    .phone {
      padding: 7px;
      border-radius: 36px;
    }
    .screen {
      border-radius: 29px;
    }
    /* Only on the first screen: later the phone hangs off the window's edge and leaves him no room. */
    .lar {
      left: calc(50% - 50% - 64px);
      scale: 0.78;
      transform-origin: 50% 100%;
    }
    .arrived .lar {
      display: none;
    }
    /* The dots stay clear of the words above. */
    .rail {
      top: calc(50% + 28px);
    }
    article,
    article.right {
      left: var(--site-gutter);
      right: var(--site-gutter);
      bottom: auto;
      width: auto;
      padding-top: 88px;
    }
    @media (min-height: 640px) {
      article.low {
        top: auto;
        bottom: calc(28px + var(--bar));
        padding: 0;
      }
    }
    article h2 {
      font-size: clamp(1.9rem, 8.6vw, 2.9rem);
    }
    article p {
      margin-top: 10px;
      max-width: 36ch;
      font-size: 1.08rem;
    }
    /* The sound button is beside these. */
    article.low > p:not(.bubble) {
      max-width: min(36ch, 100% - 36px);
    }
    article .bubble {
      margin-top: 14px;
      padding: 10px 14px;
      font-size: 0.95rem;
      line-height: 1.35;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .story {
      --run: var(--short);
    }
    .layer,
    .layer.under {
      transform: none;
      filter: none;
      opacity: 0;
      transition: none;
    }
    .layer.on {
      opacity: 1;
    }
  }
</style>
