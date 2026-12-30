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
  import Screen from "./phone/Screen.svelte";
  import { CEILING, FLOOR, WIDE } from "./phone/screens";
  import { cast, type Sight } from "./story/view";

  let { intro, children }: { intro: Intro; children: Snippet } = $props();

  const LAST = CHAPTERS.length - 1;
  /** Screens of scrolling from the first chapter settling to the last one letting go. */
  const RUN = (LAST + 0.78) * SPAN;
  let calm = $state(false);
  /** The same with Reduce Motion. */
  const SHORT = 0.8;
  /** Screens of scrolling before the first chapter settles. */
  const lead = $derived(calm ? SHORT : intro.length);
  /** `play` sets a chapter's screen and what is off it, `s` of its scene in and `out` of the way out of it; it says how far that screen is scrolled. */
  type Scene = { play: (s: number, sight: Sight, out: number) => number; from?: (spots: { x: number; y: number }[]) => void; at?: () => number; bands?: () => { bands: [number, number][]; sides: [number, number]; z: number } | undefined };
  const SCENES = [Today, Free, Paste, Game, Grade];
  const [FREE, PASTE, GAME] = ["free", "paste", "game"].map((id) => CHAPTERS.findIndex((c) => c.id === id));
  /** Taller than wide, or narrow: the words go above or below the phone. The same as in the styles. */
  const STACKED = "(max-width: 899px), (max-aspect-ratio: 1/1)";
  /** A small window on its side: the words and the phone stand next to each other, the same way round in every chapter. The same as in the styles. */
  const SIDEWAYS = "(max-width: 899px) and (min-aspect-ratio: 4/3)";
  /** How long a new screen takes to push in, in ms. The same as in the styles. */
  const PUSH = 560;

  /** What the dots down the right side and the bar at the top take up, in px. */
  const RAIL = 48;
  const NAV = 76;
  /** Between the words and the phone under them. */
  const UNDER = 26;

  /** The phone's metal frame: straight sides and rounded corners, each a strip standing on its edge. */
  const R = "var(--round)";
  const BEND = 6;
  const FRAME = [0, 1, 2, 3].flatMap((side) => {
    const turn = side * 90;
    // The corner this side runs into, from the middle of its circle.
    const cx = side === 0 || side === 1 ? `100% - ${R}` : R;
    const cy = side === 1 || side === 2 ? `100% - ${R}` : R;
    const rad = (d: number) => (d * Math.PI) / 180;
    const strip = (deg: number, left: string, top: string, width: string, on = -1) => ({
      // Lit from the top left, like LAR and the portal.
      light: 0.5 - 0.5 * Math.cos(rad(deg - 90 + 125 - 180)),
      style: `left:calc(${left});top:calc(${top});width:calc(${width});transform:translateZ(calc(-1 * var(--deep))) rotateZ(${deg}deg) rotateX(90deg) translateX(-0.8px)`,
      side: on,
    });
    const from = [
      [R, "0px"],
      ["100%", R],
      [`100% - ${R}`, "100%"],
      ["0px", `100% - ${R}`],
    ][side];
    const long = side % 2 ? `100% * 20 / 9 - 2 * ${R}` : `100% - 2 * ${R}`;
    const step = 90 / BEND;
    const chord = 2 * Math.sin(rad(step / 2));
    const at = (c: string, v: number) => `${c} + ${v.toFixed(5)} * ${R}`;
    return [
      strip(turn, from[0], from[1], long, side),
      ...Array.from({ length: BEND }, (_, i) => {
        const a = rad(turn - 90 + i * step);
        return strip(turn + (i + 0.5) * step, at(cx, Math.cos(a)), at(cy, Math.sin(a)), `${chord.toFixed(5)} * ${R} + 1.6px`);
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
  let shown = $state(0);
  /** The first chapter is here. */
  let arrived = $state(false);
  /** The phone has a size and a place: until then it isn't shown, so it never jumps. */
  let up = $state(false);
  const texts: HTMLElement[] = [];
  const arts: HTMLElement[] = [];
  const layers: HTMLElement[] = [];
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
  /** How fast it goes after it, in units a ms, and for how long it has. */
  let rush = 0;
  let late = 0;
  /** How far round the phone goes from one chapter to the next: 1 is all the way. */
  let swings = 1;
  // How long the intro is changes what the same scroll position means.
  $effect(() => {
    void lead;
    cur = NaN;
  });

  onMount(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const stacked = matchMedia(STACKED);
    const sideways = matchMedia(SIDEWAYS);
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
    /** How far the page scrolls through the story, in px. */
    let ran = 0;
    /** Where the page was a frame earlier, in screens. */
    let goal = 0;
    let unmounted = false;
    /** Where each chapter's words are on the stage: x, y, width, height. */
    let words: number[][] = [];
    /** Where the page's own words are before it scrolls. */
    let front: [number, number, number, number] = [0, 0, 0, 0];
    /** Where the marked words of the message are, from the middle of the phone. */
    let spots: number[] = [];
    /** What can be seen of the screen in each chapter. */
    let sights: Sight[] = [];
    /** px on the page to one of the app's, and from the stage's top to the top of the screen. */
    let zoom = 1;
    let pad = 9;
    /** Which chapters are on, and when the screen last changed: what lifts off it waits until it is there. */
    const on: boolean[] = [];
    let turned = -1e9;
    /** It changed to an earlier chapter. */
    let returns = false;
    let stirred = -1e9;
    /** How much of the stage is in the window: a short one shows its upper part. */
    let fold = 0;
    /** How much of the phone is under the window's lower edge in a low window: LAR stands that much higher. */
    let below = 0;
    let look: Parameters<NonNullable<typeof painter>["draw"]>[0] | undefined;

    /** How far the eye is from the stage, in px. The same as in the styles. */
    const eye = () => (wide ? 1400 : 900);

    /** Where the phone rests in a chapter, from the middle of the stage. */
    function rest(i: number) {
      const [x, y, w, h] = words[i];
      /** The bars at the bottom of the screen are in the window or out of it, never cut through: then it is a little lower. */
      const clear = (top: number) => {
        const shows = (fold - top - pad) / zoom;
        const whole = [806, 739].find((v) => shows > v);
        return whole && shows < 887 ? top + (shows - whole) * zoom : top;
      };
      // On a wide screen it changes sides, and stands in the middle of the room the words leave. On a small one it
      // is always under the words, and runs off the window's lower edge.
      if (wide) return { x: (i % 2 ? x / 2 : (x + w + W - RAIL) / 2) - W / 2, y: Math.max(30, clear(NAV + 2) + ph / 2 - H / 2) };
      if (sideways.matches) return { x: W / 2 - RAIL - 34 - ph * 0.225, y: NAV + 10 + ph / 2 - H / 2 };
      return { x: 0, y: clear(Math.max(y + h + UNDER, fold + 28 - ph)) + ph / 2 - H / 2 };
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

    /** On its way from one chapter to the next. */
    const turns = (q: number) => at(q).t > 0 && at(q).t < 1;
    /** Where the phone is `q` chapters after the first one settled. */
    function pose(q: number): Pose {
      const { from, t } = at(q);
      const e = smooth(0, 1, t);
      const [a, b] = [rest(from), rest(Math.min(LAST, from + 1))];
      const swing = Math.sin(Math.PI * e) * swings;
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

    /** How far down a phone's screen that begins at `top` can be seen, in the app's px. */
    const under = (top: number) => Math.min(FLOOR, (Math.min(H, innerHeight) - top) / zoom - 5);
    const tops: number[] = [];
    /** A browser's bars come and go as the page scrolls. A row shows as soon as there is room for all of it. */
    const bars = () => {
      sights.forEach((s, i) => {
        s.floor = under(tops[i]);
        // One that has begun is drawn again anyway.
        if (!on[i]) scenes[i].play(0, s, 1);
      });
      look = undefined;
    };
    function layout() {
      // Where the visitor is in the story: in a window of another height that is somewhere else on the page.
      const place = arrived && cur < RUN + lead ? cur / (RUN + lead) : NaN;
      W = stage.clientWidth;
      H = stage.clientHeight;
      wide = !stacked.matches;
      fold = Math.min(H, innerHeight);
      const lies = sideways.matches;
      const beside = Math.min(W * 0.4, (fold - NAV - 10) * 0.98, 400);
      stage.style.setProperty("--fold", `${fold}px`);
      stage.style.setProperty("--words", `${Math.round(W - RAIL - 34 - beside - 26)}px`);
      words = texts.map(around);
      const room = Math.min(...words.map(([x, , w], i) => (i % 2 ? x : W - RAIL - x - w)));
      // Under the longest words, enough of its screen has to be in the window to hold what they are about.
      const left = fold - Math.max(...words.map(([, y, , h]) => y + h)) - UNDER;
      // In a low window a whole phone would be too small to read: a larger one runs off the lower edge.
      const tall = (H - 84) * 0.45;
      const pw = Math.max(170, Math.round(wide ? Math.min(400, tall < 290 ? Math.min(320, 18 + (fold - NAV - 11) * 0.528) : tall, room * 0.66) : lies ? beside : Math.min(W * 0.76, 400, left * 1.28)));
      ph = (pw * 20) / 9;
      phone.style.width = `${pw}px`;
      // Safari adds the frame to what `aspect-ratio` makes of the width.
      phone.style.height = `${ph.toFixed(2)}px`;
      // A real phone is about a ninth as deep as it is wide.
      phone.style.setProperty("--deep", `${Math.round(pw * 0.11)}px`);
      pad = wide ? 9 : 7;
      zoom = (pw - 2 * pad) / WIDE;
      phone.style.setProperty("--pad", `${pad}px`);
      // A small phone's corners are smaller too: they would cut its clock.
      phone.style.setProperty("--round", `${Math.min(wide ? 40 : 36, pw * 0.122).toFixed(1)}px`);
      phone.style.setProperty("--zoom", zoom.toFixed(5));
      phone.style.setProperty("--half", `${((ph / 2 - pad) / zoom).toFixed(2)}px`);
      const head = section.getBoundingClientRect().top + scrollY;
      const travel = section.offsetHeight - H;
      if (place && Math.abs(travel - ran) > 1) scrollTo({ top: head + place * travel, behavior: "instant" });
      ran = travel;
      section.style.setProperty("--head", `${head}px`);
      // Where they are before an intro moves them.
      front = [hero.offsetLeft, hero.offsetTop, hero.offsetWidth, hero.offsetHeight];
      opening.size({ W, H, fold: Math.min(H, innerHeight - head), nav: NAV, wide, pw, ph, pad, words: front, lead: (section.offsetHeight - H) * (lead / (RUN + lead)) });
      painter?.size(W, H, [pw / 2, ph / 2]);
      motes?.size(W, H);
      cur = NaN;
      below = wide ? Math.max(0, H / 2 + rest(0).y + ph / 2 - fold - 6) : 0;
      CHAPTERS.forEach((_, i) => {
        const p = rest(i);
        const [x, , w] = words[i];
        // The room around the phone's screen, for what comes off it: to the words or the window's edge on either
        // side, and how much of the screen can be seen.
        const left = W / 2 + p.x - pw / 2 + pad;
        const right = W - (W / 2 + p.x + pw / 2 - pad);
        const top = (tops[i] = H / 2 + p.y - ph / 2 + pad);
        sights[i] = {
          top: Math.max(CEILING, (NAV - top) / zoom) + 6,
          bottom: Math.min(FLOOR, (fold - top) / zoom) - 8,
          floor: under(top),
          left: Math.max(0, (wide && !(i % 2)) || lies ? left - x - w - 24 : left - 12) / zoom,
          right: Math.max(0, wide && i % 2 ? x - (W - right) - 24 : right - RAIL + (wide ? 0 : 8)) / zoom,
          mid: (H / 2 - top) / zoom,
          deep: eye() / zoom,
          lean: 0,
          tip: 0,
          aside: 0,
        };
        // Before its own chapter a screen is as the app has it, with nothing half in sight.
        if (!on[i]) scenes[i].play(0, sights[i], 1);
        // The message's own words fly into the list, so its scene has to know where they are.
        const el = texts[i];
        const marks = [...el.querySelectorAll<HTMLElement>("mark")];
        if (!marks.length) return;
        const from = marks.map((m) => ({ x: el.offsetLeft + m.offsetLeft + m.offsetWidth / 2 - W / 2 - p.x, y: el.offsetTop + m.offsetTop + m.offsetHeight / 2 - H / 2 - p.y }));
        spots = from.flatMap((f) => [f.x, f.y]);
        scenes[i].from?.(from.map((f) => ({ x: f.x / zoom, y: f.y / zoom })));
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
      const all = l.still ? [] : [...arts[l.t > 0.5 ? l.from + 1 : l.from].querySelectorAll<HTMLElement>(".m, .fly:not(.drop)")];
      motes?.draw(l, box(screen), all.filter((el) => (el.classList.contains("fly") ? +getComputedStyle(el).opacity > 0 : el.style.visibility === "visible")).map(box), scrolled, now);
    }

    function frame(now: number) {
      const dt = Math.min(100, now - last);
      // Out of view, or in a tab behind another one, there are no frames.
      const paused = now - last > 300;
      last = now;
      // Before anything is worked out from where the page is: a phone that is turned keeps its place in the story.
      if (Math.abs(section.offsetHeight - stage.clientHeight - ran) > 1) layout();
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
        // The page went on while the phone was opening. The story goes after it from standing still, and slower and less far
        // round where the phone turns, so that it never whips. After two seconds that eases off, for a visitor who keeps scrolling.
        late += dt;
        const most = (0.0013 * (1 + 0.35 * Math.max(0, to - cur - 2)) * Math.exp(Math.max(0, late - 2200) / 700)) / (turns((cur - lead) / SPAN + 0.05) ? 3.5 : 1);
        rush += (most - rush) * (1 - Math.exp(-dt / 160));
        if (step <= dt * rush) behindhand = false;
        cur += behindhand ? dt * rush : step;
      }
      const px = travel / units;
      const p = opening.time(to * px, cur * px, fresh ? -1 : dt);
      // The first chapter waits until the phone is open.
      if (p < 1 && !still.matches) {
        behindhand = cur > lead;
        cur = Math.min(cur, lead);
        rush = late = 0;
      }
      // At rest only the ground moves, slowly: twenty times a second is enough. The first screen keeps moving.
      // What is still on its way when the page stops gets a moment to arrive.
      if (cur !== was) stirred = now;
      const quiet = cur === was && look && (still.matches || (p === 1 && arrived && now - Math.max(stirred, turned + PUSH) > 900));
      if (quiet && (still.matches || now - drawn < 48)) return;
      drawn = now;
      if (quiet) {
        float(look!, 0, now);
        return painter?.draw(look!, now / 1000);
      }

      const q = (cur - lead) / SPAN;
      const { from, t } = at(q);
      if (!turns(q)) swings = behindhand ? 0.35 : 1;
      const show = t > 0.5 ? from + 1 : from;
      if (show !== shown) [returns, shown, turned] = [show < shown, show, now];
      // A screen that is still sliding in keeps what is on it. Once it is there, its scene catches up with the page: on
      // from its start, or, coming back to it, as it was left, with its parts coming off it again.
      const there = still.matches ? 1 : smooth(PUSH, PUSH + 360, now - turned);
      const play = (i: number) => {
        // The page can be further on than the opening is: the first chapter waits for the end of it.
        const s = played(q, i) * (i || still.matches ? 1 : smooth(0.86, 1, p));
        return i === shown && !returns ? Math.min(s, 0.15) + Math.max(0, s - 0.15) * there : s;
      };
      // The colour and the phone turn over the whole move; the words leave first and arrive last.
      const e = smooth(0, 1, t);
      const a = rest(from);
      const b = rest(Math.min(LAST, from + 1));
      let posed = p < 1 ? opening.pose(still.matches ? 0 : p, now, pose(q)) : pose(q);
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
      // The last phone leans his way: a step back keeps his hand off its tabs.
      if (wide) lar.style.setProperty("--out", `${(16 * clamp(q - GAME)).toFixed(1)}px`);
      lar.style.setProperty("--side", side.toFixed(3));
      // On his way he goes behind the phone, so he never stands on what its screen says.
      lar.style.setProperty("--back", `${(-clamp((1 - Math.abs(side)) * 14) * (ph * 0.05 + 24)).toFixed(1)}px`);
      lar.style.setProperty("--rise", `${(-below * smooth(0.5, 1, p)).toFixed(1)}px`);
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
        const goes = play(i) > 0 && gone < 1 && !(still.matches && (!inside || i !== shown));
        arts[i].classList.toggle("shown", goes);
        // Once more as it leaves, so that everything is back in its place.
        if (!goes && !on[i]) return;
        on[i] = goes;
        [sights[i].lean, sights[i].tip, sights[i].aside] = [posed.ry, posed.rx, posed.x / zoom];
        // With Reduce Motion nothing goes back into the phone, it fades with it.
        const y = scenes[i].play(still.matches && goes ? 1 : play(i), sights[i], !goes ? 1 : still.matches ? 0 : Math.max(smooth(0, 0.42, gone), i === shown && returns ? 1 - there : 0));
        for (const el of [arts[i], layers[i]]) el.style.setProperty("--y", y.toFixed(2));
      });
      // The free hours as they are seen: their light goes on over the page from there.
      const day = scenes[FREE].bands?.();
      const ends = day && day.sides.map((x) => day.bands.map((b) => b.map((y) => cast(posed, eye(), (x - WIDE / 2) * zoom, y * zoom + pad - ph / 2, day.z * zoom))));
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
      look = { from, t, played: still.matches ? [1, 1] : [play(from), play(next)], phone: [cx, cy], far, lamp: lit, face: ry, words: [words[from], words[next]], waves: rims, run: still.matches ? 10 : answers(play(GAME)), spots, list: (scenes[PASTE].at?.() ?? 0) * zoom, bands: ends ? ends[0].flatMap((b, i) => [b[0][1], b[1][1], ends[1][i][0][1], ends[1][i][1][1]]) : [], edges: ends ? [ends[0][1][0][0], ends[1][1][0][0]] : [0, 0], ring: (!still.matches && p < 1 && opening.ring?.()) || [0, 0], still: still.matches };
      // Nothing plays with Reduce Motion, so the first chapter's ground comes with its phone, not before.
      wipe.style.opacity = still.matches && !inside ? "0" : "";
      painter?.draw(look, now / 1000);
      heard.story = p < 1 ? opened(p) : chapter(from, t, play(GAME));
      hear(Object.fromEntries(CHAPTERS.map((c, i) => [c.id, i === from || i === from + 1 ? play(i) : 0])));
      float(look, Number.isNaN(was) ? 0 : (cur - was) * H, now);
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
    addEventListener("resize", bars);
    return () => {
      removeEventListener("pointermove", stir);
      removeEventListener("resize", bars);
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
          <div class="layer" class:on={i === shown} class:under={i < shown} style:z-index={i} aria-hidden={i !== shown} data-screen={c.screen} bind:this={layers[i]}><Screen id={c.screen} alt={c.alt} eager={!i} /></div>
        {/each}
        {#if intro.Glass}<div class="glass" class:over={arrived} aria-hidden="true"><intro.Glass /></div>{/if}
      </div>
      {#each SCENES as { default: Pieces }, i (i)}<div class="art" data-screen={CHAPTERS[i].screen} bind:this={arts[i]} aria-hidden="true"><Pieces bind:this={scenes[i]} /></div>{/each}
      <div class="lar" bind:this={lar} aria-hidden="true"><div class="self" class:away={CHAPTERS[shown].id === "game"}><Lar size={4} gesture={arrived ? CHAPTERS[shown].gesture : talking.says ? "reach" : "wave"} mood={talking.wow ? "wow" : !arrived && talking.says ? "happy" : undefined} cube={arrived || !talking.form} shadow={false} label="" /></div></div>
    </div>
    {#each CHAPTERS as c, i (c.id)}
      <article class:right={i % 2 === 1} class:ink={c.colour} class:game={c.id === "game"} bind:this={texts[i]}>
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
    --round: 40px;
    --pad: 9px;
    border-radius: var(--round);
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
    border-radius: calc(var(--round) - var(--pad));
    background: var(--void-2);
    container-type: inline-size;
  }
  /* A new screen pushes in over the last, as the app's own navigation does (058 C10). */
  .layer {
    position: absolute;
    inset: 0;
    background: #0b0710;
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
    left: calc(50% + var(--side, -1) * (50% + 72px + var(--out, 0px)));
    bottom: 3%;
    transform: translate3d(-50%, var(--rise, 0), var(--back, 0));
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
  /* The waves invert it, and it has to be as easy to read then. */
  article.game,
  article.game > p {
    color: #0b040d;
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

  /* A low, wide window sees only the top of the stage: the words stand in the middle of that, and LAR has no room beside them. */
  @media (min-width: 900px) and (min-aspect-ratio: 1/1) and (max-height: 600px) {
    article,
    article.right {
      bottom: calc(max(640px, 100lvh) - 100svh);
    }
    article h2 {
      font-size: min(clamp(2.5rem, 4.4vw, 4rem), 11svh);
    }
    article p {
      margin-top: 14px;
      font-size: clamp(1rem, 4svh, 1.2rem);
    }
    article .bubble {
      margin-top: 14px;
      padding: 10px 16px;
      font-size: 0.95rem;
    }
    .arrived .self {
      opacity: 0;
      transition: opacity 200ms;
    }
  }
  @media (max-width: 899px), (max-aspect-ratio: 1/1) {
    .stage {
      perspective: 900px;
    }
    .phone {
      --round: 36px;
      --pad: 7px;
      padding: 7px;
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
    /* The dots stay clear of the words above, and in the window. */
    .rail {
      top: calc(var(--fold, 100%) / 2 + 28px);
    }
    article,
    article.right {
      left: var(--site-gutter);
      right: var(--site-gutter);
      bottom: auto;
      width: auto;
      padding-top: 88px;
    }
    article h2 {
      font-size: clamp(1.9rem, 8.6vw, 2.9rem);
    }
    article p {
      margin-top: 10px;
      max-width: 36ch;
      font-size: 1.08rem;
    }
    article .bubble {
      /* Clear of the dots. */
      max-width: calc(100% - 26px);
      margin-top: 14px;
      padding: 10px 14px;
      font-size: 0.95rem;
      line-height: 1.35;
    }
  }
  /* The smallest phones, with the browser's bars out. */
  @media (max-width: 899px) and (max-aspect-ratio: 4/3) and (max-height: 530px) {
    article,
    article.right {
      padding-top: 78px;
    }
    article h2 {
      font-size: 1.6rem;
    }
    article p {
      margin-top: 6px;
      font-size: 0.95rem;
      line-height: 1.3;
    }
    article .bubble {
      margin-top: 8px;
      padding: 7px 12px;
      font-size: 0.82rem;
      line-height: 1.25;
    }
  }
  @media (max-width: 899px) and (min-aspect-ratio: 4/3) {
    article,
    article.right {
      right: auto;
      width: calc(var(--words) - var(--site-gutter));
      padding-top: 84px;
    }
    article h2 {
      font-size: clamp(1.5rem, 8.2vh, 2.4rem);
    }
    article p {
      margin-top: 8px;
      font-size: 1rem;
      line-height: 1.35;
    }
    article .bubble {
      max-width: none;
      margin-top: 10px;
      font-size: 0.9rem;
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
