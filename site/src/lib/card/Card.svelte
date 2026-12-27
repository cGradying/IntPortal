<script lang="ts">
  // Spec 077 C12: the last part. A sample IntPortal card on a lanyard: a teaser for the card in specs 069 and 078,
  // which isn't out yet. It can be pulled, thrown and turned over, and scrolling makes it hop. It comes in blank, then its
  // ink settles into a made-up student (demo.ts). Every pull is a day of studying, and the card counts it. There are
  // four kinds of card: a new one comes down the straps as fire and burns the old one away from the hole. No face, on purpose.
  // Its straps are elastic. Drawn out they heat up, and when they snap back a wave runs through the wall's own dots.
  // Its physics are in Rust, and nothing here runs while it hangs still.
  import { onMount, tick } from "svelte";
  import PixelPortal from "../PixelPortal.svelte";
  import { BAYER, burn } from "../ramp";
  import Roll from "../Roll.svelte";
  import { cue } from "../sound/sound.svelte";
  import { clamp, disc } from "../story";
  import { after, BADGES, KINDS, SAMPLES } from "./demo";
  import type { Lanyard } from "./lanyard";

  const BARS = [2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 1, 2, 2, 1, 1, 3, 1, 2, 1, 1, 1, 2, 3, 1, 2, 1, 1, 2, 1, 3, 1, 1, 2, 1];
  /** The burn, in squares across the card; when fire has come down the straps, how long the card burns, in seconds. */
  const ACROSS = 48;
  const [FALL, BURNS] = [0.3, 0.85];
  /** How long a square burns, and how far the dither spreads them, as shares of the way to the last corner. */
  const [HOT, SPREAD] = [0.17, 0.1];

  let stage: HTMLElement;
  let cv: HTMLCanvasElement;
  let sky: HTMLCanvasElement;
  let words: HTMLElement;
  let hung: HTMLElement;
  let card: HTMLElement;
  let shade: HTMLElement;
  let fire: HTMLCanvasElement;
  /** The clasp, in front of the card and behind it. */
  const clips: HTMLElement[] = [];
  let back = $state(false);
  let held = $state(false);
  /** Its edge can be seen, so it needs its thickness. */
  let edge = $state(false);
  /** Lifted, the clasp has fallen over the card's front, and the straps with it. */
  let over = $state(false);
  let ready = $state(false);
  /** It has been touched, so the hint can go. */
  let known = $state(false);
  let still = $state(false);
  /** The ink has settled. */
  let filled = $state(false);
  /** Which kind of card it is, and which one is burning its way in. */
  let kind = $state(0);
  let next = $state<number | null>(null);
  /** The fire has reached the card, so its clasp and its edge are the new one's. */
  let struck = $state(false);
  /** The days each sample student has studied here. */
  const days = $state(SAMPLES.map(() => 0));
  const says = $derived(SAMPLES.map((p, i) => ({ ...p, ...after(p, days[i]) })));
  const now = $derived(says[next ?? kind]);
  /** What the last day changed, for whoever can't see it. */
  let news = $state("");
  /** This browser can't run it: the words stand alone. */
  let off = $state(false);
  let it: Lanyard | undefined;
  let go = () => {};
  let wear: (k: number) => void = (k) => (kind = k);

  function study() {
    const was = now;
    days[next ?? kind]++;
    // The card's own show says nothing: nobody asked for it.
    if (known) news = `Day ${now.streak} in a row.${now.level > was.level ? ` Level ${now.level}.` : ""}${now.badges > was.badges ? " A new badge." : ""}`;
    cue(now.level > was.level || now.badges > was.badges ? { is: "build" } : { is: "note", at: 0.9 });
  }
  function flip(way = 1) {
    if (!it) return;
    known = true;
    it.x.flip(way);
    if (still) it.x.still();
    cue({ is: "build" });
    go();
  }
  function keys(e: KeyboardEvent) {
    const push = { ArrowLeft: [-2.6, 0], ArrowRight: [2.6, 0], ArrowUp: [0, -2.2], ArrowDown: [0, 1.4] }[e.key];
    if (!push || still || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    known = true;
    it?.x.push(push[0], push[1]);
    go();
  }

  onMount(() => {
    const rm = matchMedia("(prefers-reduced-motion: reduce)");
    still = rm.matches;
    let paint: ReturnType<typeof import("./lanyard")["straps"]>;
    let sparks: ReturnType<typeof import("./lanyard")["wall"]>;
    let flags: typeof import("./lanyard");
    const inks = [...card.querySelectorAll<HTMLCanvasElement>(".ink")].map((c) => c.getContext("2d")!);
    const pen = fire.getContext("2d")!;
    /** Front, back, and the same of the card that is burning in: as they come and go. */
    const glosses = card.getElementsByClassName("gloss");
    let [cw, ch] = [0, 0];
    let hold: { id: number; far: number; x: number; y: number; left: boolean } | null = null;
    let [raf, then, y] = [0, 0, 0];
    let [here, dropped] = [false, false];
    /** The next snap is from a pull, so it counts as a day. */
    let pulled = false;
    /** The change of card under way: for how long, and what is new on it. */
    let change: { t: number; faces: HTMLElement[] } | null = null;
    /** When each square of the card burns, and the picture of it. */
    let when = new Float32Array();
    let embers = new ImageData(1, 1);
    const none = () => new Uint8ClampedArray(when.length * 4);

    // Left alone, it shows once what it can do: two days go by, then the other kinds. Any touch ends that.
    const SHOW: [number, () => void][] = [[1300, study], [800, study], [2400, () => wear(1)], [3200, () => wear(2)], [3200, () => wear(3)]];
    let [turn, timer, settles] = [0, 0, 0];
    function play() {
      clearTimeout(timer);
      if (known || still || !here || !filled || turn >= SHOW.length) return;
      timer = window.setTimeout(() => {
        if (known || !here) return;
        SHOW[turn++][1]();
        play();
      }, SHOW[turn][0]);
    }

    wear = async (k) => {
      if (k === (next ?? kind)) return;
      if (next !== null) end();
      if (still || !it || !filled) {
        kind = k;
        if (it) draw(it.x.advance(0));
        return;
      }
      next = k;
      await tick();
      if (next !== k || !card) return;
      change = { t: 0, faces: [...card.querySelectorAll<HTMLElement>(".new")] };
      go();
    };
    /** The old card is gone. */
    function end() {
      if (next !== null) kind = next;
      for (const f of change?.faces ?? []) f.style.clipPath = "";
      next = change = null;
      struck = false;
      fire.width = 0;
    }
    /** The new card, as far as it has burned in. */
    function spread(dt: number) {
      if (!change) return;
      change.t += dt;
      const { t, faces } = change;
      if (t > FALL && !struck) {
        struck = true;
        it!.x.strike(0.75);
        cue({ is: "build" });
      }
      const p = clamp((t - FALL) / BURNS) * (1 + HOT);
      const far = Math.hypot(cw / 2, ch * 0.938);
      const tile = cw / ACROSS;
      // The edge of the new card stays where every square still burns, whatever the dither says.
      const path = disc(cw / 2, ch * 0.062, Math.max(0, (p - (HOT + SPREAD) / 2) / (1 - SPREAD)) * far, far * 1.1, cw, ch, tile) || "M0 0";
      for (const f of faces) f.style.clipPath = `path("${path}")`;
      if (fire.width !== ACROSS) [fire.width, fire.height] = [embers.width, embers.height];
      burn(embers.data, none(), when, HOT, p);
      pen.putImageData(embers, 0, 0);
      if (t >= FALL + BURNS) end();
    }

    function resize() {
      const [w, h] = [stage.clientWidth, stage.clientHeight];
      [cw, ch] = [card.offsetWidth, card.offsetHeight];
      const upright = w <= h;
      const [slot, hook, wide, reachy, neck] = [ch * 0.062, cw * 0.202, Math.max(17, cw * 0.078), cw * 0.33, ch * -0.25];
      const x = upright ? w / 2 : w * 0.68;
      // The card's middle is a little below the room's, so its foot has space to bounce.
      const down = Math.max(ch * 0.3, (upright ? hung.offsetHeight * 0.605 : h * 0.565) - ch / 2 + slot - hook - neck);
      const scale = Math.min(2, devicePixelRatio || 1);
      const long = it!.x.hang(x, neck, reachy, down, cw, ch, slot, hook, wide, scale);
      it!.x.wall(w, h);
      const box = stage.getBoundingClientRect();
      const lines = document.createRange();
      lines.selectNodeContents(words);
      sparks.size(w, h, [...lines.getClientRects()].map((r) => new DOMRect(r.x - box.x - 10, r.y - box.y - 4, r.width + 20, r.height + 8)));
      const reach = Math.max(long - reachy, reachy) + wide * 1.5;
      const from = Math.max(0, Math.floor(x - reach));
      paint.size(from, Math.min(w, Math.ceil(x + reach)) - from, Math.min(h, Math.ceil(neck + long + wide)), wide, scale);
      const rows = Math.round((ACROSS * ch) / cw);
      if (embers.height !== rows) {
        embers = new ImageData(ACROSS, rows);
        const hole = [ACROSS / 2, rows * 0.062];
        const most = Math.hypot(ACROSS / 2, rows * 0.938);
        when = Float32Array.from({ length: ACROSS * rows }, (_, i) => {
          const [a, b] = [i % ACROSS, Math.floor(i / ACROSS)];
          return (1 - SPREAD) * (Math.hypot(a + 0.5 - hole[0], b + 0.5 - hole[1]) / most) + SPREAD * (BAYER[(b % 4) * 4 + (a % 4)] / 16);
        });
      }
      draw(it!.x.advance(0) | flags.INKED);
      go();
    }

    function draw(what: number) {
      const { x, y, lean, turn, tip, hook, light } = it!.pose;
      card.style.transform = `translate3d(${x}px,${y}px,0) rotateZ(${lean}rad) rotateY(${turn}rad) rotateX(${tip}rad)`;
      for (const c of clips) c.style.transform = `translate(${x}px,${y}px) rotate(${hook}rad)`;
      shade.style.transform = `translate(${x + cw * 0.16}px,${y + ch * 0.09}px) rotate(${lean}rad) scaleX(${Math.max(0.16, Math.abs(Math.cos(turn)))})`;
      back = !!(what & flags.BACK);
      edge = !!(what & flags.EDGE);
      over = !!(what & flags.OVER);
      // The light rolls over the side that shows.
      for (let i = +back; i < glosses.length; i += 2) (glosses[i] as HTMLElement).style.transform = `translateX(${(light * (back ? -100 : 100)).toFixed(1)}%)`;
      paint.draw(it!.slices, kind, change && next !== null ? { kind: next, at: change.t / FALL } : undefined);
      sparks.draw(it!.squares);
      if (what & flags.SNAP) {
        cue({ is: "note", at: 0.4 + it!.snap * 0.6, loud: 0.8 + it!.snap });
        if (pulled && filled) study();
        pulled = false;
      }
      if (what & flags.INKED && !filled) it!.inks().forEach((d, i) => inks[i].putImageData(d, 0, 0));
    }

    function frame(now: number) {
      raf = 0;
      const dt = then ? Math.min(0.05, (now - then) / 1000) : 1 / 60;
      then = now;
      // The page moving under it is what shakes it. A jump to somewhere else on the page isn't.
      const d = scrollY - y;
      y = scrollY;
      if (!still) it!.x.scroll(Math.abs(d) < 300 ? d : 0, dt);
      spread(dt);
      const what = it!.x.advance(dt);
      draw(what);
      // At rest it asks for no more frames, until somebody touches it or the page moves.
      if (here && (what & flags.MOVES || d || change)) raf = requestAnimationFrame(frame);
      else then = 0;
    }
    go = () => {
      if (it && here && !raf) raf = requestAnimationFrame(frame);
    };

    const spot = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    function down(e: PointerEvent) {
      if (e.button || !it) return;
      card.setPointerCapture(e.pointerId);
      const [x, y] = spot(e);
      hold = { id: e.pointerId, far: 0, x, y, left: x < it.pose.x };
      if (still) return;
      it.x.grab(x, y);
      held = true;
      cue({ is: "note", at: 0.2 });
      go();
    }
    function drag(e: PointerEvent) {
      if (!hold || e.pointerId !== hold.id) return;
      const [x, y] = spot(e);
      hold.far += Math.hypot(x - hold.x, y - hold.y);
      [hold.x, hold.y] = [x, y];
      if (still) return;
      if (hold.far > 8) known = true;
      it!.x.drag(x, y);
      go();
    }
    function up(e: PointerEvent) {
      if (!hold || e.pointerId !== hold.id) return;
      const { far, left } = hold;
      hold = null;
      held = false;
      pulled = far > 8;
      it!.x.let_go();
      // A tap turns it over, here and not on `click`: Chrome can give the click of a tap on a 3D card to what lies
      // behind the card.
      if (far <= 8 && e.type === "pointerup") flip(left ? -1 : 1);
      else if (!still) cue({ is: "note", at: 0.7, loud: 1.2 });
    }
    // A finger that goes up scrolls the page on, also from the card. Any other way it pulls the card: down is how the
    // straps are drawn out, so the page has to leave that to it.
    let finger: { x: number; y: number; pulls?: boolean } | null = null;
    const touch = ({ touches: [t] }: TouchEvent) => void (finger = { x: t.clientX, y: t.clientY });
    function pull(e: TouchEvent) {
      if (!finger || still) return;
      const [dx, dy] = [e.touches[0].clientX - finger.x, e.touches[0].clientY - finger.y];
      if (dx || dy) finger.pulls ??= dy > -Math.abs(dx);
      if (finger.pulls && e.cancelable) e.preventDefault();
    }
    /** Enter, Space and a screen reader's press come without a pointer. */
    const click = (e: MouseEvent) => void (e.detail || flip());
    /** A mouse passing by brushes it. */
    function brush(e: PointerEvent) {
      if (e.pointerType !== "mouse" || hold || still || !it) return;
      const by = (v: number, most: number) => Math.max(-most, Math.min(most, v * 0.03));
      it.x.knock(...spot(e), by(e.movementX, 0.8), by(e.movementY, 0.4));
      go();
    }

    const ro = new ResizeObserver(resize);
    const moved = () => dropped && go();
    const io = new IntersectionObserver(([e]) => {
      here = e.isIntersecting;
      // It drops in when the visitor gets there, not before.
      if (it && !dropped && (still ? here : e.intersectionRatio >= 0.35)) {
        dropped = ready = true;
        y = scrollY;
        if (!still) it.x.drop_in();
        // The ink settles once the card does, more or less.
        settles = window.setTimeout(() => ((filled = true), play()), still ? 0 : 1900);
      }
      play();
      if (dropped) go();
    }, { threshold: [0, 0.35] });
    const calm = () => {
      still = rm.matches;
      if (still) it?.x.still();
      go();
    };
    // One screen ahead of the visitor.
    const near = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      near.disconnect();
      try {
        flags = await import("./lanyard");
        it = await flags.lanyard();
      } catch {
        off = true;
        return;
      }
      if (!stage) return;
      paint = flags.straps(cv);
      sparks = flags.wall(sky);
      ro.observe(stage);
      ro.observe(card);
      resize();
      io.observe(stage);
    }, { rootMargin: "100% 0px" });
    near.observe(stage);

    rm.addEventListener("change", calm);
    addEventListener("scroll", moved, { passive: true });
    card.addEventListener("touchstart", touch, { passive: true });
    card.addEventListener("touchmove", pull, { passive: false });
    card.addEventListener("pointerdown", down);
    card.addEventListener("pointermove", drag);
    card.addEventListener("pointerup", up);
    card.addEventListener("pointercancel", up);
    card.addEventListener("pointerenter", brush);
    card.addEventListener("click", click);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearTimeout(settles);
      ro.disconnect();
      io.disconnect();
      near.disconnect();
      rm.removeEventListener("change", calm);
      removeEventListener("scroll", moved);
    };
  });
</script>

{#snippet blank(n: number)}
  {#if !kind && next === null}<canvas class="ink" width={n} height="2" style:width="{n * 0.62}em"></canvas>{/if}
{/snippet}

{#snippet logo()}<span class="mark"><PixelPortal size={4} /><span>IntPortal</span></span>{/snippet}

{#snippet faces(k: number, fresh: boolean)}
  {@const p = says[k]}
  <span class="face front is-{KINDS[k].toLowerCase()}" class:new={fresh} class:blank={!filled} aria-hidden="true">
    <span class="slot"></span>
    {#if k === 1}<svg class="rose" viewBox="-50 -50 100 100">{#each { length: 36 } as _, i (i)}<ellipse rx={i % 2 ? 49 : 34} ry={i % 2 ? 21 : 12} transform="rotate({i * 5})" />{/each}</svg>{/if}
    {#if k === 3}<span class="big"><PixelPortal size={11} /></span>{/if}
    {@render logo()}
    <span class="who"><b>{p.name}</b><span>{p.from}</span>{@render blank(26)}</span>
    <span class="f id"><small>ID</small><b>{p.id}</b>{@render blank(11)}</span>
    <span class="f level"><small>Level</small><b><Roll text={`${p.level}`} /></b><i class="bar"><i style:transform="scaleX({(Math.round(p.next * 16) / 16).toFixed(4)})"></i></i>{@render blank(5)}</span>
    <span class="f streak"><small>Streak</small><b><Roll text={`${p.streak}`} /><em>days</em></b>{#if days[k]}{#key days[k]}<i class="plus">+1</i>{/key}{/if}{@render blank(9)}</span>
    <span class="f badges"><small>Badges</small><span class="pins">{#each { length: BADGES } as _, i (i)}<i class:got={i < p.badges}></i>{/each}</span>{@render blank(12)}</span>
    <span class="foot">
      <svg viewBox="0 0 {BARS.reduce((a, b) => a + b, 0)} 10" preserveAspectRatio="none" shape-rendering="crispEdges">{#each BARS as b, i (i)}{#if i % 2 === 0}<rect x={BARS.slice(0, i).reduce((a, c) => a + c, 0)} y="0" width={b} height="10" />{/if}{/each}</svg>
      <b>Coming soon</b>
    </span>
    <i class="gloss"></i>
  </span>
  <span class="face rear is-{KINDS[k].toLowerCase()}" class:new={fresh} aria-hidden="true">
    <span class="slot"></span>
    <span class="big"><PixelPortal size={13} /></span>
    <span class="what"><b>What goes on it</b><span>Your streak and your level</span><span>Badges you earn by studying</span><span>A link to show it to anyone</span></span>
    <i class="gloss"></i>
  </span>
{/snippet}

{#snippet hook(front: boolean)}
  <div class="clip" class:behind={!front} bind:this={clips[+front]} aria-hidden="true">
    <svg viewBox="-36 -104 72 120">
      {#if front}
        <defs>
          <linearGradient id="ip-steel" x1="0" x2="1"><stop offset="0" class="m1" /><stop offset=".2" class="m4" /><stop offset=".46" class="m3" /><stop offset=".8" class="m1" /><stop offset="1" class="m2" /></linearGradient>
        </defs>
        <!-- A soft shadow on the card, then the leg that comes down over it and into the hole. -->
        <path d="M-10 -30C-14 -22 -13 -8 -10 -3" class="cast" />
        <path d="M-3 -52C-15 -48 -17 -36 -17 -24V-6C-17 2 -10 5 0 5S17 2 17 -6V-9" class="wire dark" />
        <path d="M-3 -52C-15 -48 -17 -36 -17 -24V-6C-17 2 -10 5 0 5S17 2 17 -6V-9" class="wire" />
        <path d="M-5 -51C-15 -47 -18.4 -36 -18.4 -24V-7" class="wire lit" />
        <!-- The thumb piece that opens it. -->
        <path d="M-20 -37h-5.5a2.5 2.5 0 0 0-2.5 2.5v4a2.5 2.5 0 0 0 2.5 2.5h5.5z" class="solid" />
        <!-- The swivel. -->
        <rect x="-8" y="-59" width="16" height="9" rx="2.5" class="solid" />
        <rect x="-5" y="-64" width="10" height="6" class="solid" />
        <!-- The crimp holds both straps. -->
        <path d="M-29 -101h58a3 3 0 0 1 3 3v22c0 6-9 7-14 12a4 4 0 0 1-3 1.500h-30a4 4 0 0 1-3-1.500c-5-5-14-6-14-12v-22a3 3 0 0 1 3-3z" class="solid" />
        <path d="M-28 -98h56v4h-56z" class="shine" />
        <path d="M-32 -88.500h64M-32 -76.500h64" class="groove" />
        <path d="M-5 -87h10v9h-10z" class="stamp" /><path d="M-3 -85h6v7h-6z" class="ember" />
      {:else}
        <path d="M3 -52C15 -48 17 -36 17 -24V-6" class="wire dark" /><path d="M3 -52C15 -48 17 -36 17 -24V-6" class="wire far" />
      {/if}
    </svg>
  </div>
{/snippet}

<section class="soon" class:off data-sound="card" aria-labelledby="c-h">
  <div class="stage" bind:this={stage}>
    <canvas class="sky" bind:this={sky} width="0" height="0" aria-hidden="true"></canvas>
    <div class="wrap words" bind:this={words}>
      <h2 id="c-h">Make it yours. Soon.</h2>
      <p>Your own ID, with your progress on it, to show and share with anyone.</p>
      <div class="tools" class:ready>
        <div class="kinds" role="group" aria-label="Kind of ID">
          {#each KINDS as name, k (name)}
            <button aria-pressed={(next ?? kind) === k} onclick={() => ((known = true), wear(k))}><i class="mini is-{name.toLowerCase()}"></i>{name}</button>
          {/each}
        </div>
        <button class="day" onclick={() => (back && flip(), (known = true), study())}>Study a day</button>
      </div>
    </div>
    <div class="room" bind:this={hung}></div>

    <div class="hang wears-{KINDS[struck && next !== null ? next : kind].toLowerCase()}" class:ready>
      <div class="shade" bind:this={shade} aria-hidden="true"></div>
      {@render hook(false)}
      <canvas class="straps" class:over bind:this={cv} aria-hidden="true"></canvas>
      <button class="pass" class:held class:edge class:back bind:this={card} onkeydown={keys} aria-pressed={back} aria-label="A sample IntPortal card, coming soon. {now.name}, {now.from}. ID {now.id}, level {now.level}, {now.streak} days in a row, {now.badges} of {BADGES} badges. Turn it over." aria-describedby="c-back">
        {#each [-3, -2, -1, 0, 1, 2, 3] as z (z)}<i class="core" style:transform="translateZ({z}px)"></i>{/each}
        {#each next === null ? [kind] : [kind, next] as k (k)}{@render faces(k, k === next)}{/each}
        <canvas class="fire" bind:this={fire} width="0" height="0"></canvas>
      </button>
      {@render hook(true)}
    </div>
    <p id="c-back" hidden>On the back: your streak and your level, badges you earn by studying, and a link to show it to anyone.</p>
    <p class="sr" aria-live="polite">{news}</p>
    <p class="hint" class:known aria-hidden="true">{still ? "Tap it to turn it over." : "Pull it and let go: every pull is a day of studying."}</p>
  </div>
</section>

<style>
  .soon {
    margin-top: clamp(88px, 14vh, 150px);
    /* LAR's violet, lit from where the card hangs. */
    background:
      radial-gradient(rgba(244, 236, 216, 0.09) 1.5px, transparent 1.9px) 0 0 / 18px 18px,
      radial-gradient(62% 78% at 68% 46%, #6a4a8c, #42295c 46%, #1e1230 88%);
    color: #fff6dc;
  }
  .stage {
    position: relative;
    display: grid;
    align-items: center;
    min-height: max(620px, 100svh);
    overflow: clip;
  }
  .sky {
    position: absolute;
    left: 0;
    top: 0;
    max-width: none;
    image-rendering: pixelated;
    pointer-events: none;
  }
  .words {
    position: relative;
    z-index: 1;
    pointer-events: none;
  }
  h2 {
    max-width: 7ch;
    font-size: clamp(2.6rem, 6.4vw, 6rem);
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 0.96;
  }
  .words p {
    margin-top: 20px;
    max-width: 26ch;
    font-size: clamp(1.12rem, 1.6vw, 1.4rem);
    line-height: 1.42;
  }
  .room {
    display: none;
  }
  .hint {
    position: absolute;
    left: 68%;
    bottom: clamp(16px, 3.4svh, 34px);
    margin: 0;
    transform: translateX(-50%);
    transition: opacity 400ms;
    white-space: nowrap;
  }
  .hint.known {
    opacity: 0;
  }

  .hang {
    --w: clamp(236px, min(25vw, 42svh), 400px);
    /* Steel. */
    --m0: #2f2839;
    --m1: #6e6680;
    --m2: #8d849e;
    --m3: #b1a8c2;
    --m4: #f4f0fa;
    position: absolute;
    inset: 0;
    perspective: 1300px;
    perspective-origin: 68% 46%;
    visibility: hidden;
    pointer-events: none;
    /* It can be pulled over the words. */
    z-index: 2;
  }
  .hang.ready {
    visibility: visible;
  }
  .straps {
    position: absolute;
    top: 0;
    max-width: none;
  }
  .straps.over,
  .clip {
    z-index: 1;
  }
  .off .hang,
  .off .hint,
  .soon.off :is(.room, .tools) {
    display: none;
  }
  .soon.off .stage {
    min-height: 0;
    padding-block: clamp(110px, 18svh, 170px);
  }
  .pass,
  .shade {
    position: absolute;
    left: calc(var(--w) / -2);
    top: calc(var(--w) * 1.42 * -0.062);
    width: var(--w);
    height: calc(var(--w) * 1.42);
    border-radius: calc(var(--w) * 0.065);
  }
  .shade {
    background: rgba(12, 5, 20, 0.5);
    filter: blur(22px);
    will-change: transform;
    transform-origin: 50% 6.2%;
  }
  .pass {
    display: block;
    padding: 0;
    border: 0;
    background: none;
    font: calc(var(--w) * 0.05) / 1.2 var(--site-body);
    text-align: left;
    transform-style: preserve-3d;
    transform-origin: 50% 6.2%;
    will-change: transform;
    pointer-events: auto;
    cursor: grab;
    /* A finger going up scrolls the page; `pull` keeps the other ways for the card. */
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  .pass.held {
    cursor: grabbing;
  }
  .pass:focus-visible {
    outline: none;
  }
  .pass:focus-visible .face {
    box-shadow: 0 0 0 4px #f5b227;
  }
  .core,
  .face {
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }
  .core {
    display: none;
    background: var(--rim);
  }
  .edge .core {
    display: block;
  }
  .wears-paper {
    --rim: #cdbf9d;
  }
  .hang.wears-metal {
    --rim: #8a6a26;
    --m1: #6b4c12;
    --m2: #8a6520;
    --m3: #d9a83c;
    --m4: #ffe9a8;
    --m0: #3a2708;
  }
  /* Only its edge is there to see: whole sheets would add up to milk. */
  .wears-clear .core {
    background: none;
    box-shadow: inset 0 0 0 1.5px rgba(240, 232, 255, 0.42);
  }
  .wears-clear .shade {
    opacity: 0.45;
  }
  .wears-foil {
    --rim: #b9a7d8;
  }

  /* One card, four materials. Each says what it is made of and where its words stand; the words are the same. */
  .is-paper {
    --base: radial-gradient(rgba(122, 17, 40, 0.15) 1.1px, transparent 1.5px) 0 0 / 14px 14px, #fff6dc;
    --ink: #1d0f21;
    --soft: rgba(29, 15, 33, 0.72);
    --got: #b5412a;
    --not: rgba(29, 15, 33, 0.16);
    --line: #1b1024;
    --gleam: linear-gradient(104deg, transparent 32%, rgba(255, 255, 255, 0.6) 49%, rgba(255, 255, 255, 0.2) 55%, transparent 68%);
  }
  .is-metal {
    --base: linear-gradient(112deg, #1c1920, #131117 38%, #211e27 62%, #100e13);
    --ink: #f2cf7a;
    --soft: rgba(242, 218, 160, 0.78);
    --got: #f5b227;
    --not: rgba(242, 207, 122, 0.2);
    --line: transparent;
    --gleam: linear-gradient(108deg, transparent 30%, rgba(255, 236, 196, 0.05) 38%, rgba(255, 240, 210, 0.3) 48%, rgba(255, 236, 196, 0.08) 56%, transparent 66%);
  }
  .is-clear {
    --base: linear-gradient(128deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0.07) 34%, rgba(255, 255, 255, 0.12) 70%, rgba(255, 255, 255, 0.22));
    --ink: #fff;
    --soft: rgba(255, 255, 255, 0.86);
    --got: #ffe08a;
    --not: rgba(255, 255, 255, 0.24);
    --line: rgba(20, 9, 32, 0.34);
    --gleam: linear-gradient(104deg, transparent 38%, rgba(255, 255, 255, 0.34) 46%, transparent 47%, rgba(255, 255, 255, 0.2) 52%, transparent 60%);
  }
  .is-foil {
    --base: linear-gradient(150deg, #f4eaff, #e6f3ff 40%, #fff0f6);
    --ink: #221230;
    --soft: rgba(34, 18, 48, 0.8);
    --got: #7a2a8c;
    --not: rgba(34, 18, 48, 0.17);
    --line: #221230;
    /* The colours of a hologram turn as it does. */
    --gleam: linear-gradient(112deg, #ffd3e6 8%, #ffe9b8 20%, #c9f5dc 32%, #bfe0ff 44%, #dcc8ff 56%, #ffd3e6 68%, #ffe9b8 80%, #c9f5dc 92%);
  }

  .face {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 4em auto auto auto 1fr auto;
    grid-template-areas: "top top" "mark mark" "who who" "a b" "c d" "foot foot";
    align-content: start;
    column-gap: 1.2em;
    padding: 0 1.8em;
    overflow: hidden;
    isolation: isolate;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    background: var(--base);
    color: var(--ink);
    transform: translateZ(4px);
  }
  .new {
    transform: translateZ(4.3px);
  }
  .rear {
    display: flex;
    flex-direction: column;
    padding: 0;
    transform: rotateY(180deg) translateZ(4px);
  }
  .rear.new {
    transform: rotateY(180deg) translateZ(4.3px);
  }
  .rear.is-paper {
    --base: radial-gradient(rgba(245, 178, 39, 0.16) 1.1px, transparent 1.5px) 0 0 / 14px 14px, #1b1024;
    --ink: #fff6dc;
  }
  .fire {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border-radius: inherit;
    image-rendering: pixelated;
    transform: translateZ(4.7px);
    pointer-events: none;
  }
  .back .fire {
    transform: rotateY(180deg) translateZ(4.7px);
  }
  /* The hole, with a steel eye round it: the wall shows in it. */
  .slot {
    position: absolute;
    left: 50%;
    top: 4.1%;
    width: 23%;
    height: 4.4%;
    border: calc(var(--w) * 0.0085) solid #b3aac3;
    border-color: #efeaf6 #a79eb8 #7d748f #cfc8dc;
    border-radius: 99px;
    background: #4c3168;
    box-shadow:
      inset 0 2px 3px rgba(12, 5, 20, 0.75),
      0 0 0 1px rgba(29, 15, 33, 0.35),
      0 1.5px 2px rgba(29, 15, 33, 0.3);
    transform: translateX(-50%);
  }
  .is-metal .slot {
    border-color: #ffe9a8 #c0902f #7a5616 #e2b850;
  }
  .mark {
    grid-area: mark;
    display: flex;
    align-items: center;
    gap: 0.55em;
    font: 800 1.86em/1 var(--site-display);
    letter-spacing: -0.035em;
  }
  .mark :global(svg) {
    width: 0.98em;
    height: auto;
  }
  small {
    display: block;
    margin-bottom: 0.42em;
    font: 600 0.88em/1 var(--site-body);
    color: var(--soft);
  }
  .who {
    grid-area: who;
    position: relative;
    margin-top: 1.5em;
  }
  .who b {
    display: block;
    font: 800 3.1em/0.95 var(--site-display);
    letter-spacing: -0.045em;
  }
  .who > span {
    display: block;
    margin-top: 0.5em;
    font-size: 1.02em;
    line-height: 1.15;
    color: var(--soft);
  }
  .f {
    position: relative;
    margin-top: 1.35em;
  }
  .id {
    grid-area: a;
  }
  .level {
    grid-area: b;
  }
  .streak {
    grid-area: c;
  }
  .badges {
    grid-area: d;
  }
  .f > b {
    display: block;
    font: 800 1.5em/1 var(--site-display);
    letter-spacing: -0.03em;
    white-space: nowrap;
  }
  .f em {
    margin-left: 0.3em;
    font: 600 0.62em/1 var(--site-body);
    letter-spacing: 0;
    color: var(--soft);
  }
  .bar {
    display: block;
    height: 0.38em;
    margin-top: 0.5em;
    background: var(--not);
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--got);
    transform-origin: 0 0;
    transition: transform 420ms steps(6);
  }
  .pins {
    display: grid;
    grid-template-columns: repeat(6, 0.95em);
    gap: 0.28em;
  }
  .pins i {
    height: 0.95em;
    background: var(--not);
  }
  .pins .got {
    background: var(--got);
    box-shadow: inset 0 0 0 0.16em color-mix(in srgb, var(--got) 62%, #fff);
    animation: pin 460ms steps(5) backwards;
  }
  @keyframes pin {
    from {
      scale: 2.6;
      background: #fff6dc;
    }
  }
  /* A day goes on the streak. */
  .plus {
    position: absolute;
    left: 3.6em;
    bottom: 1.1em;
    padding: 0.2em 0.45em;
    background: var(--got);
    color: var(--on, #fff6dc);
    font: 800 0.92em/1 var(--site-display);
    opacity: 0;
    animation: plus 900ms steps(9) backwards;
  }
  .is-metal .plus,
  .is-clear .plus {
    --on: #1d0f21;
  }
  @keyframes plus {
    from {
      transform: none;
      opacity: 1;
    }
    55% {
      opacity: 1;
    }
    to {
      transform: translateY(-2.2em);
      opacity: 0;
    }
  }
  /* Blank until the ink has settled; then the words come out of it from the left. */
  .ink {
    position: absolute;
    left: 0;
    bottom: 0;
    max-width: 100%;
    height: 1.24em;
    image-rendering: pixelated;
    clip-path: inset(0 0 0 100%);
    transition: clip-path 520ms steps(13);
  }
  .who .ink {
    top: 0.2em;
    width: 100% !important;
    height: 2.4em;
  }
  .blank .ink {
    clip-path: inset(0);
  }
  .is-paper :is(.who > b, .who > span, .f > b, .f > .bar, .pins) {
    clip-path: inset(-0.4em 0 -0.4em 0);
    transition: clip-path 520ms steps(13);
  }
  .blank :is(.who > b, .who > span, .f > b, .f > .bar, .pins) {
    clip-path: inset(-0.4em 100% -0.4em 0);
  }
  .foot {
    grid-area: foot;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1em;
    height: 4.1em;
    /* A pixel past the card's edge, or Safari shows a line of the card under it. */
    margin: 0 -1.8em -1px;
    padding: 0 1.8em 1px;
    background: var(--line);
    color: #fff6dc;
  }
  .foot svg {
    width: 46%;
    height: 52%;
    fill: currentColor;
  }
  .foot b {
    font: 700 1.02em/1 var(--site-display);
    letter-spacing: -0.01em;
    color: #f5b227;
  }

  /* Metal: flat and black, its gold only in the words and the engraving, the name at the foot. */
  .front.is-metal {
    grid-template-rows: 4em auto 1fr auto auto auto;
    grid-template-areas: "top top" "mark mark" ". ." "who who" "c b" "a d" "foot foot";
    box-shadow: inset 0 0 0 1px rgba(242, 207, 122, 0.42);
  }
  .rose {
    position: absolute;
    left: 27%;
    top: -9%;
    width: 104%;
    fill: none;
    stroke: #e6bd62;
    stroke-width: 0.17;
    opacity: 0.62;
    z-index: -2;
    /* It stops before the words. */
    -webkit-mask-image: linear-gradient(200deg, #000 38%, transparent 66%);
    mask-image: linear-gradient(200deg, #000 38%, transparent 66%);
  }
  .is-metal .who {
    margin-top: 0;
  }
  .is-metal .who b {
    font-size: 4em;
  }
  .is-metal .f {
    margin-top: 1.25em;
  }
  .is-metal .foot {
    height: 3.6em;
    justify-content: flex-start;
  }
  .is-metal .foot svg {
    display: none;
  }

  /* Clear: the wall shows through, and the streak is as big as the card. */
  .is-clear {
    box-shadow:
      inset 0 0 0 1.5px rgba(255, 255, 255, 0.5),
      inset 0 0 22px rgba(255, 255, 255, 0.14);
  }
  .front.is-clear {
    grid-template-rows: 4em auto auto 1fr auto auto;
    grid-template-areas: "top top" "mark mark" "c c" "who who" "a b" "d d" "foot foot";
  }
  .is-clear .streak {
    margin-top: 1em;
  }
  .is-clear .streak small {
    margin-bottom: 0;
  }
  .is-clear .streak b {
    font-size: 5.4em;
    line-height: 0.92;
    letter-spacing: -0.06em;
  }
  .is-clear .streak em {
    font-size: 0.19em;
  }
  .is-clear .plus {
    left: auto;
    right: 0;
    bottom: 3.6em;
    font-size: 1.3em;
  }
  .is-clear .who {
    align-self: end;
    margin-top: 0;
  }
  .is-clear .who b {
    font-size: 2em;
  }
  .is-clear .f:not(.streak) {
    margin-top: 1.05em;
  }
  .is-clear .pins {
    grid-template-columns: repeat(12, 0.95em);
  }
  .is-clear .foot {
    margin-top: 0.9em;
    height: 3em;
  }

  /* Foil: a ticket. The portal in the middle, and everything on it straight down the middle too. */
  .front.is-foil {
    grid-template-columns: 1fr 1fr 1fr;
    grid-template-rows: 4em auto auto auto auto 1fr auto;
    grid-template-areas: "top top top" "mark mark mark" "big big big" "who who who" "a a a" "c b d" "foot foot foot";
    justify-items: center;
    text-align: center;
  }
  .front .big {
    grid-area: big;
    margin: 1.2em 0 0;
  }
  .front .big :global(svg) {
    width: 4.2em;
    height: auto;
  }
  .is-foil .mark {
    font-size: 1.4em;
  }
  .is-foil .mark :global(svg) {
    display: none;
  }
  .is-foil .who {
    margin-top: 0.9em;
  }
  .is-foil .f {
    margin-top: 1.05em;
  }
  .is-foil .id {
    display: flex;
    align-items: baseline;
    gap: 0.5em;
    margin-top: 0.55em;
  }
  .is-foil .id small {
    margin: 0;
  }
  .is-foil .id b {
    font-size: 1em;
  }
  .is-foil .pins {
    grid-template-columns: repeat(4, 0.8em);
  }
  .is-foil .pins i {
    height: 0.8em;
  }
  .is-foil .foot {
    height: 3.1em;
  }
  .is-foil .plus {
    left: 50%;
    margin-left: 0.6em;
  }
  .is-foil .gloss {
    inset: 0 -100%;
    background:
      repeating-conic-gradient(rgba(255, 255, 255, 0.34) 0 25%, transparent 0 50%) 0 0 / 12px 12px,
      var(--gleam);
    opacity: 0.86;
  }

  .rear .big {
    display: grid;
    margin-top: 24%;
    place-items: center;
  }
  .rear .big :global(svg) {
    width: 33%;
    height: auto;
  }
  .what {
    display: grid;
    gap: 0.55em;
    margin: auto 9% 11%;
    font-size: 1.06em;
    line-height: 1.25;
  }
  .what b {
    margin-bottom: 0.2em;
    font: 800 1.36em/1.1 var(--site-display);
    letter-spacing: -0.03em;
  }
  /* A soft light that rolls over it. */
  .gloss {
    position: absolute;
    inset: 0;
    background: var(--gleam);
    will-change: transform;
    pointer-events: none;
    /* On the material, under the print: the words stay as dark as they are. */
    z-index: -1;
  }
  .rear.is-paper .gloss {
    opacity: 0.24;
  }

  /* The hole of the card is at 0, 0 of its drawing. */
  .clip {
    position: absolute;
    left: calc(var(--w) * -0.1011);
    top: calc(var(--w) * -0.2921);
    width: calc(var(--w) * 0.2022);
    transform-origin: 50% 86.667%;
    will-change: transform;
    pointer-events: none;
  }
  .clip.behind {
    z-index: 0;
  }
  .clip svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .clip path,
  .clip rect {
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .m1 {
    stop-color: var(--m1);
  }
  .m2 {
    stop-color: var(--m2);
  }
  .m3 {
    stop-color: var(--m3);
  }
  .m4 {
    stop-color: var(--m4);
  }
  .solid {
    fill: url(#ip-steel);
    stroke: var(--m0);
    stroke-width: 1.4;
  }
  .wire {
    fill: none;
    stroke: var(--m3);
    stroke-width: 5.2;
  }
  .wire.dark {
    stroke: var(--m0);
    stroke-width: 7.8;
  }
  .wire.lit {
    stroke: var(--m4);
    stroke-width: 1.5;
  }
  .wire.far {
    stroke: var(--m1);
  }
  .cast {
    fill: none;
    stroke: rgba(29, 15, 33, 0.26);
    stroke-width: 6;
  }
  .shine {
    fill: #fff;
    opacity: 0.4;
  }
  .groove {
    fill: none;
    stroke: var(--m0);
    stroke-width: 1;
    opacity: 0.55;
  }
  .stamp {
    fill: var(--m0);
  }
  .ember {
    fill: #f5b227;
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    gap: 12px 18px;
    margin-top: 30px;
    pointer-events: auto;
    width: fit-content;
    visibility: hidden;
  }
  .tools.ready {
    visibility: visible;
  }
  .kinds {
    display: flex;
    gap: 4px;
  }
  .tools button {
    border: 0;
    background: none;
    color: inherit;
    font: 600 0.95rem/1 var(--site-body);
    cursor: pointer;
  }
  .kinds button {
    display: grid;
    justify-items: center;
    gap: 8px;
    min-width: 58px;
    padding: 10px 6px 9px;
    background: transparent;
    transition: background-color var(--t-quick) var(--ease);
  }
  .kinds button:hover {
    background: rgba(255, 246, 220, 0.08);
  }
  .kinds button[aria-pressed="true"] {
    background: rgba(255, 246, 220, 0.15);
    box-shadow: inset 0 -3px #f5b227;
  }
  .mini {
    position: relative;
    width: 27px;
    height: 38px;
    border-radius: 3px;
    background: var(--base);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 34%, transparent);
  }
  .mini.is-foil {
    background: var(--gleam);
  }
  .mini::before {
    content: "";
    position: absolute;
    left: 9px;
    top: 4px;
    width: 9px;
    height: 3px;
    border-radius: 2px;
    background: #4c3168;
  }
  .mini::after {
    content: "";
    position: absolute;
    left: 5px;
    right: 5px;
    bottom: 7px;
    height: 9px;
    border-block: 3px solid var(--ink);
    opacity: 0.8;
  }
  .day {
    align-self: center;
    min-height: 48px;
    padding: 0 20px;
    box-shadow: inset 0 0 0 2px #f5b227;
    transition: background-color var(--t-quick) var(--ease), color var(--t-quick) var(--ease);
  }
  .day:hover,
  .day:active {
    background: #f5b227;
    color: #1d0f21;
  }
  .tools :focus-visible {
    outline: 3px solid #f5b227;
    outline-offset: 2px;
  }

  /* Taller than wide: the strap comes down from the top, so the words stand under the card. */
  @media (max-aspect-ratio: 1/1) {
    .soon {
      background:
        radial-gradient(rgba(244, 236, 216, 0.09) 1.5px, transparent 1.9px) 0 0 / 18px 18px,
        radial-gradient(90% 52% at 50% 42%, #6a4a8c, #42295c 50%, #1e1230 92%);
    }
    .stage {
      grid-template-rows: minmax(0, 1fr) auto;
      padding-bottom: clamp(22px, 4svh, 44px);
    }
    .words {
      grid-row: 2;
    }
    h2 {
      max-width: none;
      font-size: clamp(2.2rem, 9.6vw, 4.4rem);
      text-align: center;
    }
    .words p {
      margin: 12px auto 0;
      max-width: 30ch;
      text-align: center;
    }
    .room {
      display: block;
      grid-row: 1;
      align-self: stretch;
      min-height: calc(var(--nav) + 390px);
    }
    .hang {
      --w: clamp(196px, min(64vw, 33svh), 400px);
      perspective-origin: 50% 42%;
    }
    .tools {
      justify-content: center;
      margin: 14px auto 0;
      gap: 8px 14px;
    }
    .kinds button {
      min-width: 52px;
      gap: 6px;
      padding: 7px 4px 8px;
      font-size: 0.88rem;
    }
    .mini {
      width: 22px;
      height: 31px;
    }
    .mini::before {
      left: 7px;
      width: 8px;
    }
    .mini::after {
      left: 4px;
      right: 4px;
    }
    .day {
      min-height: 44px;
      padding: 0 14px;
    }
    .hint {
      position: relative;
      grid-row: 3;
      left: 0;
      bottom: 0;
      margin-top: 16px;
      transform: none;
      text-align: center;
    }
  }
</style>
