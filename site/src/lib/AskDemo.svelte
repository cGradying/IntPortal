<script lang="ts">
  // Spec 077 C11: nine answers you can touch. A hand does the thing once, then it is yours; touching
  // it at any moment takes over. Everything here is made up (the app's own sample student, Monday,
  // November 16), and every number and date is one the app would give: the core test `website` holds
  // the grades, the reviews and the scanned text.
  import { onMount, tick } from "svelte";
  import Roll from "./Roll.svelte";
  import { needed, POSTED } from "./content/grades";
  import { gap } from "./content/memory";
  import type { Demo } from "./content/questions";
  import { HAND, play, type Step } from "./hand";
  import { clock } from "./clock";

  /** `wait` is how long the answer takes to arrive; `live` ends when the next one covers it. */
  let { demo, wait = 0, live = true }: { demo: Demo; wait?: number; live?: boolean } = $props();
  let room: HTMLElement;
  let hand: HTMLElement;
  let playing = $state(false);
  let still = false;
  const say = $derived(playing ? "off" : "polite");
  /** What was pressed can go away with the press: the keyboard then goes on from what came in its place. */
  async function press(act: () => unknown) {
    const had = room.contains(document.activeElement);
    act();
    await tick();
    const at = document.activeElement;
    if (had && (!room.contains(at) || (at as HTMLButtonElement).disabled)) (room.querySelector<HTMLElement>("button:enabled") ?? room).focus({ preventScroll: true });
  }

  const DAY = [
    { code: "COMP 20073", name: "Data Structures and Algorithms", from: 7.5, to: 9, c: "#7ea3e0" },
    { code: "GEED 10053", name: "Purposive Communication", from: 10.5, to: 12, c: "#e8866f" },
    { code: "MATH 20013", name: "Discrete Structures", from: 13, to: 14.5, c: "#b58ad0" },
    { code: "COMP 20083", name: "Object-Oriented Programming", from: 16, to: 19, c: "#5fbf9c" },
  ];
  const span = (h: number) => {
    const m = Math.round(h * 60);
    return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;
  };

  // next
  let hour = $state(9.75);
  const up = $derived(DAY.find((d) => hour < d.to));

  // move
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const TIMES = [7.5, 10.5, 13, 16];
  let spot = $state({ d: 0, t: 0 });
  let every = $state(false);
  const FIXED = [{ d: 0, t: 1 }, { d: 0, t: 2 }, { d: 0, t: 3 }, { d: 1, t: 2 }, { d: 3, t: 1 }];
  const taken = (d: number, t: number) => FIXED.some((f) => f.d === d && f.t === t);
  const first = $derived(!spot.d && !spot.t);

  // island: a minute passes while it's open
  let open = $state(false);
  let minute = $state(42);
  $effect(() => {
    if (!open || minute > 42) return;
    const t = setTimeout(() => (minute = 43), 1300);
    return () => clearTimeout(t);
  });

  // scan: the core test reads the same three lines
  const BOARD = ["COMP 20073 Quiz 3 on Friday", "GEED 10053 Reflection due Nov 24", "MATH 20013 Seatwork 4 due tomorrow"];
  const FOUND = [
    { name: "Quiz 3", when: "Fri, Nov 20", code: "COMP 20073" },
    { name: "Reflection", when: "Tue, Nov 24", code: "GEED 10053" },
    { name: "Seatwork 4", when: "Tue, Nov 17", code: "MATH 20013" },
  ];
  let scanned = $state(false);
  let landed = $state(false);
  let keep = $state([true, true, true]);
  let added = $state(false);
  const kept = $derived(keep.filter(Boolean).length);
  /** Each line lifts off the board as the beam passes it, and lands in the list. */
  async function scan() {
    scanned = true;
    await tick();
    if (still) return void (landed = true);
    const from = [...room.querySelectorAll(".board p")].map((p) => p.getBoundingClientRect());
    const rows = [...room.querySelectorAll<HTMLElement>(".found label")];
    // With the list under the board, the last line leaves first, so none passes over another.
    const under = rows[0].getBoundingClientRect().top > from[2].bottom;
    const ALL = 1900;
    const trips = rows.map((row, i) => {
      const to = row.getBoundingClientRect();
      const on = `translate(${under ? 0 : from[i].left - to.left}px, ${from[i].top + from[i].height / 2 - to.top - to.height / 2}px)`;
      const [read, go] = [240 + i * 260, under ? 1060 + (2 - i) * 130 : 560 + i * 260];
      const [hidden, whole] = ["inset(0 100% 0 0 round 10px)", "inset(0 0 0 0 round 10px)"];
      return row.animate(
        [
          { transform: on, clipPath: hidden },
          { transform: on, clipPath: hidden, offset: read / ALL, easing: "ease-out" },
          { transform: on, clipPath: whole, offset: (read + 280) / ALL },
          { transform: on, clipPath: whole, offset: go / ALL, easing: "cubic-bezier(0.5, 0, 0.1, 1)" },
          { transform: "none", clipPath: whole, offset: (go + 580) / ALL },
          { transform: "none", clipPath: whole },
        ],
        ALL,
      );
    });
    void trips[2].finished.then(() => (landed = true), () => {});
  }

  // target
  let target = $state(1.5);
  const need = $derived(needed(target));

  // review
  const START = Date.UTC(2026, 10, 16);
  let answers = $state("");
  const hops = $derived([...answers].map((_, i) => gap(answers.slice(0, i + 1))));
  const day = $derived(hops.reduce((a, b) => a + b, 0));
  const date = (n: number) => new Date(START + n * 864e5).toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "UTC" });
  /** The days it was answered on. */
  const seen = $derived(hops.map((_, i) => hops.slice(0, i).reduce((a, b) => a + b, 0)));
  /** The next review hops along the days to the one it lands on. */
  async function answer(a: string) {
    const from = day;
    answers += a;
    await tick();
    const days = [...room.querySelectorAll<HTMLElement>(".months i")];
    const due = days[day]?.querySelector<HTMLElement>("b");
    if (still || !due || day === from) return;
    const n = Math.min(7, day - from);
    const spots = Array.from({ length: n + 1 }, (_, i) => days[from + Math.round(((day - from) * i) / n)]);
    due.animate(
      spots.flatMap((s, i) => {
        const [x, y] = [s.offsetLeft - days[day].offsetLeft, s.offsetTop - days[day].offsetTop];
        const next = spots[i + 1];
        const on = { transform: `translate(${x}px, ${y}px)`, easing: "ease-out" };
        return next ? [on, { transform: `translate(${(x + next.offsetLeft - days[day].offsetLeft) / 2}px, ${(y + next.offsetTop - days[day].offsetTop) / 2 - 16}px) scale(1.12)`, easing: "ease-in" }] : [on];
      }),
      { duration: 200 + n * 130 },
    );
  }

  // why: eight bars split and merge while the words come in
  const CHOICES = ["O(n)", "O(n log n)", "O(n²)"];
  let choice = $state(-1);
  let asked = $state(false);
  const WHY = "Merge sort splits the list in half until each piece has one item. That takes log n rounds. Every round merges all n items back together. So it's n times log n.";
  const BARS = [5, 2, 7, 1, 8, 3, 6, 4];
  /** The size of the pieces at each step: down to one item, then merged back in order. */
  const PIECES = [8, 4, 2, 1, 2, 4, 8];
  let round = $state(0);
  const piece = $derived(PIECES[round]);
  /** Where each bar stands: sorted inside its piece once it has been merged. */
  const place = $derived(BARS.map((b, i) => (round < 4 ? i : i - (i % piece) + BARS.slice(i - (i % piece), i - (i % piece) + piece).filter((o) => o < b).length)));
  $effect(() => {
    if (!asked) return;
    if (still) return void (round = 6);
    const t = setInterval(() => (round < 6 ? round++ : clearInterval(t)), 560);
    return () => (clearInterval(t), (round = 0));
  });

  // password
  const PLACES = [
    { name: "Your school's portal", yes: true, say: "Yes. That's the sign-in, the way your browser would do it." },
    { name: "A server of ours", say: "There isn't one. IntPortal has no server." },
    { name: "Ads or analytics", say: "The app has neither." },
    { name: "LAR's assistant", say: "He runs on the phone. He never gets your login." },
  ];
  let sent = $state(-1);
  /** The login goes in where it may, and is turned back everywhere else. */
  function send(i: number, to: HTMLElement) {
    sent = i;
    if (still) return;
    const key = room.querySelector<HTMLElement>(".key span")!;
    key.getAnimations().forEach((a) => a.cancel());
    const [a, b] = [key.getBoundingClientRect(), to.getBoundingClientRect()];
    const x = b.left + b.width / 2 - a.left - a.width / 2;
    const y = b.top - a.top - a.height / 2;
    if (PLACES[i].yes)
      key.animate(
        [
          { transform: "none", easing: "cubic-bezier(0.5, 0, 0.3, 1)" },
          { transform: `translate(${x}px, ${y + b.height / 2}px) scale(0.3)`, opacity: 1, offset: 0.52 },
          { transform: `translate(${x}px, ${y + b.height / 2}px) scale(0.1)`, opacity: 0, offset: 0.6, easing: "step-end" },
          { transform: "translateY(-14px)", opacity: 0, offset: 0.74, easing: "ease-out" },
          { transform: "none", opacity: 1 },
        ],
        { duration: 1100 },
      );
    else {
      key.animate(
        [
          { transform: "none", easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
          { transform: `translate(${x * 0.86}px, ${y - a.height * 0.2}px) scale(0.8)`, offset: 0.42, easing: "cubic-bezier(0.1, 0.6, 0.2, 1)" },
          { transform: "none" },
        ],
        { duration: 760 },
      );
      to.animate([{ transform: "none" }, { transform: "translateY(7px)" }, { transform: "none" }], { duration: 260, delay: 310, easing: "ease-out" });
    }
  }

  // signal
  let signal = $state(true);

  /** What the hand does, and what it leaves for the visitor. */
  const STEPS: Record<Demo, Step[]> = {
    next: [{ on: ".day input", to: 11, set: (v) => (hour = Math.round(v * 12) / 12) }],
    move: [{ on: ".free", look: 900 }, { on: ".seg button:last-child" }],
    island: [{ on: ".isle", look: 350 }],
    scan: [{ on: ".go", look: 300 }],
    target: [{ on: ".slide input", to: 1.25, set: (v) => (target = Math.round(v * 20) / 20) }],
    review: [{ on: ".knew", look: 1000 }, { on: ".knew", look: 1200 }],
    why: [{ on: ".choices button", look: 500 }, { on: ".said .go", look: 200 }],
    password: [{ on: ".places button:nth-child(3)", look: 1000 }, { on: ".places button" }],
    signal: [{ on: ".switch input" }],
  };
  let stop = new AbortController();
  $effect(() => {
    if (!live) stop.abort();
  });
  onMount(() => {
    still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) {
      void (async () => {
        for (const s of STEPS[demo]) {
          if (s.set) s.set(s.to!);
          else room.querySelector<HTMLElement>(s.on)!.click();
          await tick();
        }
      })();
      return;
    }
    const born = performance.now();
    let timer = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        clearTimeout(timer);
        if (stop.signal.aborted) return io.disconnect();
        if (!e.isIntersecting) return playing && stop.abort();
        timer = window.setTimeout(async () => {
          if (stop.signal.aborted) return;
          playing = true;
          await play(room, hand, STEPS[demo], stop.signal).catch(() => {});
          playing = false;
          stop.abort();
        }, Math.max(350, wait - (performance.now() - born)));
      },
      { threshold: 0.6 },
    );
    io.observe(room);
    return () => (io.disconnect(), clearTimeout(timer), stop.abort());
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions: only listens for the visitor taking over -->
<div class="demo {demo}" class:playing tabindex="-1" bind:this={room} onpointerdowncapture={() => stop.abort()} onkeydowncapture={() => stop.abort()}>
  {#if demo === "next"}
    <div class="clock" style:--k={up?.c ?? "#f5b227"}>
      <p class="pixel">{!up ? "Today" : hour >= up.from ? "In session" : "Up next"}</p>
      <p class="huge">{#if up}<Roll text={span(hour >= up.from ? up.to - hour : up.from - hour)} /><small>{hour >= up.from ? "left in class" : "until class"}</small>{:else}Done{/if}</p>
      {#key up}<div class="push">{#if up}<p class="code">{up.code}</p><p class="sub"><span>{up.name}</span> <span>{clock(up.from)} to {clock(up.to)}</span></p>{:else}<p class="sub">No more classes today.</p>{/if}</div>{/key}
    </div>
    <label class="day">
      <span class="now" style:left="{((hour - 7) / 13) * 100}%">{clock(hour)}</span>
      <span class="track" aria-hidden="true">{#each DAY as d (d.code)}<i style:left="{((d.from - 7) / 13) * 100}%" style:width="{((d.to - d.from) / 13) * 100}%" style:--k={d.c} style:--p={Math.min(1, Math.max(0, (hour - d.from) / (d.to - d.from)))}></i>{/each}</span>
      <input type="range" min="7" max="20" step={1 / 12} bind:value={hour} aria-label="Time of day" aria-valuetext={clock(hour)} />
      <span class="hint">Drag the time</span>
    </label>
  {:else if demo === "move"}
    <div class="seg" role="group" aria-label="How far the change goes">
      <button aria-pressed={!every} onclick={() => (every = false)}>This week only</button>
      <button aria-pressed={every} onclick={() => (every = true)}>Every week</button>
    </div>
    <div class="weeks">
      {#each ["This week", "Next week"] as week, w (week)}
        {@const at = w && !every ? { d: 0, t: 0 } : spot}
        <div class="week" class:small={w === 1}>
          <p class="pixel">{week}</p>
          <div class="heads" aria-hidden="true">{#each DAYS as d (d)}<span>{d}</span>{/each}</div>
          <div class="grid">
            {#each TIMES as time, t (time)}{#each DAYS as d, n (d)}
              {#if w}<i class:busy={taken(n, t)}></i>
              {:else}<button class:free={n === 2 && t === 2} disabled={taken(n, t)} onclick={() => (spot = { d: n, t })} aria-label="{d}, {clock(time)}{taken(n, t) ? ', another class' : ''}"></button>{/if}
            {/each}{/each}
            <b style:--d={at.d} style:--t={at.t}>{#key `${at.d}${at.t}`}<span class:lift={at.d || at.t}>{w ? "" : "COMP 20073"}</span>{/key}</b>
          </div>
        </div>
      {/each}
    </div>
    <p class="toast" aria-live={say}>{#key `${spot.d}${spot.t}`}<span class="pop">{first ? "Your prof moved it. Tap a free slot." : `COMP 20073 is on ${DAYS[spot.d]} at ${clock(TIMES[spot.t])}. The reminder comes at ${clock(TIMES[spot.t] - 1 / 6)}.`}</span>{/key}</p>
  {:else if demo === "island"}
    <div class="lock">
      <button class="isle" class:open aria-expanded={open} onclick={() => (open = !open)}>
        <span class="short"><i></i><b>GEED 10053</b><em>{60 - minute}m</em></span>
        <span class="long">
          <span><b>GEED 10053</b><small>Purposive Communication</small></span>
          <span class="end"><strong><Roll text="{60 - minute}m" /></strong><small>left</small></span>
          <span class="bar"><i style:scale="{(30 + minute) / 90} 1"></i></span>
          <small>Next: MATH 20013 at 1:00 PM</small>
        </span>
      </button>
      <p class="date">Monday, November 16</p>
      <p class="time"><Roll text="11:{minute}" /></p>
    </div>
    <p class="toast">{open ? "It counts down by itself. The app stays closed." : "Tap the island at the top."}</p>
  {:else if demo === "scan"}
    <div class="board" class:scanned>
      {#each BOARD as line, i (line)}<p style:--i={i}>{line}</p>{/each}
      <i class="beam"></i>
    </div>
    <div class="found" class:scanned>
      {#each FOUND as f, i (f.name)}
        <label><input type="checkbox" bind:checked={keep[i]} disabled={!landed || added} /><span><b>{f.name}</b><small>{f.code}</small></span><em>{f.when}</em></label>
      {/each}
    </div>
    {#if !scanned}<button class="go" onclick={() => press(scan)}>Scan the board</button>
    {:else if !landed}<p class="toast" aria-live={say}>Reading the board</p>
    {:else if !added}<button class="go pop" disabled={!kept} onclick={() => press(() => (added = true))}>{kept === 3 ? "Keep all 3" : `Keep ${kept}`}</button>
    {:else}<p class="toast" aria-live={say}><span class="pop">{kept === 1 ? "1 deadline" : `${kept} deadlines`} added. A reminder comes the evening before.</span></p>{/if}
  {:else if demo === "target"}
    <div class="grades">
      {#each POSTED as g (g.code)}<p>{g.code}<em>{g.grade.toFixed(2)}</em></p>{/each}
      {#each ["MATH 20013", "COMP 20083", "GEED 10103"] as code (code)}<p class="wait">{code}<em>{#if need < 1}?{:else if need >= 5}any{:else}<Roll text={need.toFixed(2)} />{/if}</em></p>{/each}
    </div>
    <div class="answer" aria-live={say}>
      {#if need < 1}<p class="huge">No</p><p class="sub">Out of reach this term, even with 1.00 on everything left.</p>
      {:else if need >= 5}<p class="huge">Safe</p><p class="sub">Already secured, whatever the rest turn out to be.</p>
      {:else}<p class="huge"><Roll text={need.toFixed(2)} /></p><p class="sub">is the average you need on the 3 subjects left.</p>{/if}
    </div>
    <label class="slide"><span>Target GPA<b>{target.toFixed(2)}</b></span><input type="range" min="1" max="3" step="0.05" style:--p={(target - 1) / 2} bind:value={target} aria-valuetext={target.toFixed(2)} /></label>
  {:else if demo === "review"}
    <div class="months" aria-hidden="true">
      {#each { length: 56 } as _, n (n)}<i class:seen={seen.includes(n)}>{#if n === day}<b></b>{/if}</i>{/each}
    </div>
    <div class="ask-card">
      {#key answers}<p class="q pop"><span class="pixel">{date(day)}</span><b>Big-O of merge sort</b></p>{/key}
      <p class="sub" aria-live={say}>
        {#if !answers}Do you know it?
        {:else if answers.endsWith("m")}Missed it, so it's back in 10 minutes.
        {:else}Knew it, so it's gone for {hops.at(-1)} {hops.at(-1) === 1 ? "day" : "days"}. Next: {date(day)}.{/if}
      </p>
      <div class="two">
        {#if answers.length < 4}
          <button class="go no" onclick={() => press(() => answer("m"))}>Missed it</button>
          <button class="go knew" onclick={() => press(() => answer("k"))}>Knew it</button>
        {:else}<button class="go" onclick={() => press(() => (answers = ""))}>Start again</button>{/if}
      </div>
    </div>
  {:else if demo === "why"}
    <div class="quiz">
      <p><b>What's the Big-O of merge sort?</b></p>
      <div class="choices">
        {#each CHOICES as c, i (c)}<button class:right={choice >= 0 && i === 1} class:wrong={choice === i && i !== 1} disabled={choice >= 0} onclick={() => press(() => (choice = i))}>{c}</button>{/each}
      </div>
    </div>
    <div class="said">
      {#if asked}
        <div class="bars" aria-hidden="true">{#each BARS as b, i (b)}<i style:--h={b} style:--x={place[i]} style:--g={Math.floor(place[i] / piece) - (8 / piece - 1) / 2}></i>{/each}</div>
        <p class="sr" aria-live={say}>{WHY}</p>
        <p aria-hidden="true">{#each WHY.split(" ") as w, i (i)}<span class="w" style:--i={i}>{w}{" "}</span>{/each}</p>
        <p class="from"><small>From your COMP 20073 notes</small><button class="again" onclick={() => press(() => ((choice = -1), (asked = false)))}>Ask me again</button></p>
      {:else if choice >= 0}
        <p class="pop">{choice === 1 ? "Right. Want to know why anyway?" : "Not this one. It's O(n log n)."}</p>
        <button class="go pop" onclick={() => press(() => (asked = true))}>Why?</button>
      {:else}<p class="sub">Pick an answer.</p>{/if}
    </div>
  {:else if demo === "password"}
    <p class="key"><span><i></i>Your login</span></p>
    <p class="sub mid">Try to send it somewhere.</p>
    <div class="places">
      {#each PLACES as p, i (p.name)}<button class:yes={sent === i && p.yes} class:nope={sent === i && !p.yes} onclick={(e) => send(i, e.currentTarget)}>{p.name}</button>{/each}
    </div>
    <p class="toast" aria-live={say}>{#key sent}<span class="pop">{sent < 0 ? "It's kept in the phone's keychain." : PLACES[sent].say}</span>{/key}</p>
  {:else}
    <label class="switch"><input type="checkbox" role="switch" bind:checked={signal} /><i></i><span>Signal</span><span class="cell" class:none={!signal} aria-hidden="true">{#each [0, 1, 2, 3] as n (n)}<i style:--n={n}></i>{/each}</span><em>{signal ? "On" : "None"}</em></label>
    <div class="pair" class:dead={!signal}>
      <div class="web">
        <p class="pixel">The portal <span class="wide">in a browser</span></p>
        <div class="page">{#each [0, 1, 2, 3, 4] as n (n)}<i style:--n={n}></i>{/each}<p aria-hidden={signal}><b>You're offline</b><small>This page can't load.</small></p></div>
      </div>
      <div class="app">
        <p class="pixel">IntPortal</p>
        <div class="page">
          {#each DAY as d (d.code)}<p style:--k={d.c}><b>{d.code}</b><small>{clock(d.from)}</small></p>{/each}
          {#key signal}<small class="saved pop">{signal ? "Synced just now" : "Saved on this phone"}</small>{/key}
        </div>
      </div>
    </div>
    <p class="toast">{signal ? "Turn the signal off." : "Classes, grades and decks still open. Pull down to sync when you're back."}</p>
  {/if}
  <div class="hand" bind:this={hand} aria-hidden="true">
    <svg viewBox="0 0 12 15" width="36" height="45" shape-rendering="crispEdges">{#each HAND as row, y (y)}{#each row as c, x (x)}{#if c !== "."}<rect {x} {y} width="1" height="1" class={c === "#" ? "line" : c} />{/if}{/each}{/each}</svg>
  </div>
</div>

<style>
  /* It fills the answer's screen, which is the container: side by side when it is wide, stacked on a phone. */
  .demo {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 16px;
    min-width: 0;
    height: 100%;
    padding: 22px clamp(20px, 4cqi, 30px);
    overflow: clip;
  }
  @keyframes in {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
  }
  .pop {
    display: block;
    animation: in 260ms var(--ease) both;
  }
  p {
    margin: 0;
  }
  small,
  em {
    font-style: normal;
  }
  button {
    font: inherit;
    color: inherit;
    cursor: pointer;
  }
  .pixel {
    font-size: 0.8rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: rgba(244, 236, 216, 0.72);
  }
  .huge {
    font: 800 clamp(3.4rem, 15cqi, 5.8rem) / 0.95 var(--site-display);
    letter-spacing: -0.05em;
    font-variant-numeric: tabular-nums;
  }
  .sub {
    font-size: 1.1rem;
    line-height: 1.4;
    color: rgba(244, 236, 216, 0.8);
  }
  .toast {
    display: grid;
    place-items: center;
    min-height: 46px;
    font-size: 1.06rem;
    line-height: 1.35;
    text-align: center;
    text-wrap: balance;
  }
  .go {
    min-height: 50px;
    padding: 0 24px;
    border: 0;
    border-radius: 12px;
    background: #f5b227;
    color: #1b1406;
    font-weight: 700;
    font-size: 1.08rem;
    transition: transform var(--t-quick) var(--ease);
  }
  .go:active {
    transform: translateY(3px);
  }
  .go:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .hand {
    position: absolute;
    z-index: 3;
    left: 0;
    top: 0;
    pointer-events: none;
    opacity: 0;
    transition: opacity 200ms;
  }
  .playing .hand {
    opacity: 1;
    will-change: transform;
  }
  /* It comes up from below, and steps back down when it is done. */
  .hand svg {
    display: block;
    translate: 6px 26px;
    transition: translate 260ms var(--ease);
  }
  .playing .hand svg {
    translate: none;
  }
  .hand .line {
    fill: #1d0f21;
  }
  .hand .o {
    fill: #fff6dc;
  }
  .hand .m {
    fill: #b5412a;
  }
  /* The press: four pixels leave the fingertip. */
  .hand::before {
    content: "";
    position: absolute;
    left: 9px;
    top: 0;
    width: 6px;
    height: 6px;
    opacity: 0;
    box-shadow: -14px -10px #f5b227, 14px -10px #f5b227, -20px 6px #f5b227, 20px 6px #f5b227;
    scale: 0.4;
  }
  .playing .hand:global(.down) svg {
    translate: 0 4px;
    transition-duration: 110ms;
  }
  .hand:global(.down)::before {
    animation: press 340ms var(--ease) both;
  }
  @keyframes press {
    30% {
      opacity: 1;
    }
    to {
      opacity: 0;
      scale: 1.25;
    }
  }

  .next {
    justify-content: space-between;
  }
  .clock .huge {
    margin: 12px 0 14px;
    color: var(--k);
    white-space: nowrap;
    transition: color 260ms;
  }
  .clock .huge small {
    margin-left: 0.6em;
    font: 600 1.1rem var(--site-body, inherit);
    letter-spacing: 0;
    color: rgba(244, 236, 216, 0.8);
  }
  .clock .sub span {
    display: inline-block;
    margin-right: 0.8em;
  }
  .push {
    animation: push 420ms cubic-bezier(0.16, 1, 0.3, 1);
  }
  @keyframes push {
    from {
      opacity: 0;
      transform: translateX(36px);
    }
  }
  .code {
    font: 800 1.5rem var(--site-display);
    letter-spacing: -0.02em;
  }
  .day {
    position: relative;
    display: block;
    padding-top: 40px;
  }
  .now {
    position: absolute;
    top: 0;
    translate: -50% 0;
    padding: 3px 10px;
    border-radius: 8px;
    background: #fff6dc;
    color: #1d0f21;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .track {
    position: absolute;
    inset: 40px 0 auto;
    height: 52px;
    border-radius: 10px;
    background: rgba(244, 236, 216, 0.09);
  }
  /* A class fills up as it runs. */
  .track i {
    position: absolute;
    inset-block: 0;
    overflow: hidden;
    border-radius: 6px;
    background: color-mix(in srgb, var(--k) 42%, #0d0710);
  }
  .track i::after {
    content: "";
    position: absolute;
    inset: 0;
    background: var(--k);
    transform: scaleX(var(--p));
    transform-origin: 0 0;
  }
  input[type="range"] {
    --thumb: 14px;
    position: relative;
    display: block;
    width: 100%;
    margin: 0;
    appearance: none;
    background: none;
    cursor: grab;
  }
  .day input {
    height: 52px;
  }
  .day input::-webkit-slider-thumb {
    appearance: none;
    width: var(--thumb);
    height: 68px;
    border-radius: 7px;
    background: #fff6dc;
    box-shadow: 0 0 0 4px #0d0710;
  }
  .day input::-moz-range-thumb {
    width: var(--thumb);
    height: 68px;
    border: 0;
    border-radius: 7px;
    background: #fff6dc;
  }
  .hint {
    display: block;
    margin-top: 12px;
    text-align: center;
    line-height: 1.3;
    color: rgba(244, 236, 216, 0.72);
  }

  .seg {
    display: grid;
    grid-template-columns: 1fr 1fr;
    padding: 4px;
    border-radius: 12px;
    background: rgba(244, 236, 216, 0.09);
  }
  .seg button {
    min-height: 44px;
    border: 0;
    border-radius: 9px;
    background: none;
    font-weight: 600;
  }
  .seg [aria-pressed="true"] {
    background: #fff6dc;
    color: #1d0f21;
  }
  .weeks {
    display: grid;
    grid-template-columns: 1.6fr 1fr;
    gap: 14px 28px;
  }
  .week {
    display: grid;
    gap: 6px;
  }
  .heads {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    font-size: 0.9rem;
    line-height: 1.2;
    text-align: center;
    color: rgba(244, 236, 216, 0.72);
  }
  .grid {
    position: relative;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    grid-auto-rows: 44px;
  }
  .grid button,
  .grid i {
    margin: 2px;
    border: 0;
    border-radius: 7px;
    background: rgba(244, 236, 216, 0.08);
  }
  .grid button:hover:not(:disabled) {
    background: rgba(126, 163, 224, 0.4);
  }
  .grid button:disabled,
  .grid .busy {
    background: rgba(244, 236, 216, 0.24);
    cursor: default;
  }
  .grid b {
    position: absolute;
    width: 20%;
    height: 25%;
    padding: 2px;
    pointer-events: none;
    translate: calc(var(--d) * 100%) calc(var(--t) * 100%);
    transition: translate 620ms cubic-bezier(0.5, 0, 0.1, 1);
  }
  .small b {
    transition-delay: 120ms;
  }
  .grid b span {
    display: grid;
    place-items: center;
    height: 100%;
    border-radius: 7px;
    background: #7ea3e0;
    color: #10203c;
    font-size: clamp(0.66rem, 2.1cqi, 0.84rem);
    line-height: 1.05;
    text-align: center;
  }
  /* It is picked up on the way. */
  .lift {
    animation: lift 620ms ease-in-out;
  }
  @keyframes lift {
    45% {
      scale: 1.16;
      box-shadow: 0 14px 22px -6px rgba(5, 2, 8, 0.9);
    }
  }

  .lock {
    align-self: center;
    display: grid;
    justify-items: center;
    align-content: start;
    width: min(100%, 380px);
    height: 296px;
    padding-top: 14px;
    border: 8px solid #3a3340;
    border-bottom: 0;
    border-radius: 48px 48px 0 0;
    background: linear-gradient(#2a1430, #7a1128 160%);
    mask: linear-gradient(#000 92%, transparent);
  }
  .isle {
    position: relative;
    width: 218px;
    height: 44px;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: 34px;
    background: #000;
    text-align: left;
    transition: width 560ms cubic-bezier(0.16, 1, 0.3, 1), height 560ms cubic-bezier(0.16, 1, 0.3, 1);
  }
  .isle.open {
    width: 94%;
    height: 148px;
  }
  .short,
  .long {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 16px;
    transition: opacity 200ms;
  }
  .short b {
    font-size: 0.9rem;
  }
  .short em,
  .long strong {
    margin-left: auto;
    color: #f5b227;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .short i {
    width: 10px;
    height: 10px;
    background: #e8866f;
  }
  .long {
    inset: 0 auto auto 50%;
    display: grid;
    grid-template-columns: 1fr auto;
    align-content: center;
    width: min(342px, 82cqi);
    height: 148px;
    padding: 16px 22px;
    opacity: 0;
    translate: -50% 0;
  }
  .long b,
  .long small {
    display: block;
  }
  .long small {
    color: rgba(255, 255, 255, 0.72);
  }
  .long strong {
    font: 800 2.2rem/1 var(--site-display);
  }
  .long .end {
    text-align: right;
  }
  .long .bar,
  .long > small {
    grid-column: 1 / -1;
  }
  .open .long {
    opacity: 1;
    transition-delay: 160ms;
  }
  .open .short {
    opacity: 0;
  }
  .bar {
    height: 6px;
    background: rgba(255, 255, 255, 0.2);
  }
  .bar i {
    display: block;
    height: 100%;
    background: #f5b227;
    transform-origin: 0 0;
    transition: scale 420ms var(--ease);
  }
  .date {
    margin-top: 14px;
    font-weight: 600;
  }
  .time {
    font: 700 4.1rem/1 var(--site-display);
    letter-spacing: -0.04em;
  }

  .scan {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-content: center;
    gap: 18px 22px;
  }
  .scan .go,
  .scan .toast {
    grid-column: 1 / -1;
    min-height: 50px;
  }
  .board {
    position: relative;
    display: grid;
    align-content: space-around;
    gap: 8px;
    padding: 16px 18px;
    overflow: hidden;
    border: 8px solid #8a5a36;
    background: #1f4a3a;
    color: #eef4e6;
  }
  .board p {
    justify-self: start;
    padding: 2px 8px;
    font: italic 600 clamp(0.94rem, 2.6cqi, 1.12rem) / 1.3 var(--site-display);
    letter-spacing: -0.01em;
    outline: 2px solid transparent;
    transition: outline-color 160ms calc(var(--i) * 260ms + 200ms);
  }
  .scanned p {
    outline-color: #f5b227;
  }
  .beam {
    position: absolute;
    inset: 0;
    background: linear-gradient(transparent 70%, rgba(245, 178, 39, 0.45));
    border-bottom: 3px solid #f5b227;
    translate: 0 -104%;
  }
  .scanned .beam {
    translate: 0 104%;
    transition: translate 1500ms linear;
  }
  .found {
    display: grid;
    gap: 6px;
  }
  .found label {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 56px;
    padding: 4px 14px;
    border-radius: 10px;
    background: #241c28;
    cursor: pointer;
    visibility: hidden;
  }
  .found.scanned label {
    visibility: visible;
  }
  .found input {
    width: 22px;
    height: 22px;
    accent-color: #f5b227;
  }
  .found b,
  .found small {
    display: block;
    line-height: 1.25;
  }
  .found small {
    color: rgba(244, 236, 216, 0.76);
  }
  .found em {
    margin-left: auto;
    font-weight: 600;
    white-space: nowrap;
    color: #ffb4a3;
  }

  .target {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-content: center;
    gap: 26px 30px;
  }
  .grades {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-auto-flow: column;
    grid-template-rows: repeat(3, 1fr);
    gap: 6px 10px;
  }
  .grades p {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 48px;
    padding: 0 11px;
    border-radius: 9px;
    background: rgba(244, 236, 216, 0.09);
    font-size: 0.94rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .grades em {
    font-variant-numeric: tabular-nums;
  }
  .grades .wait {
    background: none;
    box-shadow: inset 0 0 0 1.5px rgba(232, 134, 111, 0.6);
  }
  .grades .wait em {
    color: #ffb4a3;
  }
  .answer {
    min-height: 156px;
  }
  .answer .huge {
    color: #e8866f;
  }
  .answer .sub {
    margin-top: 10px;
  }
  .slide {
    grid-column: 1 / -1;
  }
  .slide span {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    font-weight: 600;
  }
  .slide b {
    font: 800 1.7rem var(--site-display);
    font-variant-numeric: tabular-nums;
  }
  .slide input {
    --thumb: 26px;
    height: 48px;
    background: linear-gradient(#f5b227 0 0) 0 50% / calc(13px + (100% - 26px) * var(--p)) 10px no-repeat, linear-gradient(rgba(244, 236, 216, 0.16) 0 0) 0 50% / 100% 10px no-repeat;
  }
  .slide input::-webkit-slider-thumb {
    appearance: none;
    width: var(--thumb);
    height: 40px;
    border-radius: 8px;
    background: #fff6dc;
    box-shadow: 0 0 0 4px #0d0710;
  }
  .slide input::-moz-range-thumb {
    width: var(--thumb);
    height: 40px;
    border: 0;
    border-radius: 8px;
    background: #fff6dc;
  }

  .review {
    display: grid;
    grid-template-columns: 290px 1fr;
    align-items: center;
    align-content: center;
    gap: 16px clamp(20px, 5cqi, 40px);
  }
  .months {
    position: relative;
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 5px;
  }
  .months i {
    aspect-ratio: 1;
    border-radius: 4px;
    background: rgba(244, 236, 216, 0.1);
    transition: background 200ms;
  }
  .months .seen {
    background: #b58ad0;
  }
  .months b {
    position: relative;
    z-index: 1;
    display: block;
    height: 100%;
    border-radius: 4px;
    background: #f5b227;
  }
  .ask-card {
    display: grid;
    gap: 14px;
    text-align: center;
  }
  .ask-card .sub {
    min-height: 2.8em;
    text-wrap: balance;
  }
  .q {
    display: grid;
    gap: 8px;
    padding: 24px 14px;
    border-radius: 14px;
    background: #fff6dc;
    color: #1d0f21;
  }
  .q .pixel {
    color: #7a1128;
  }
  .q b,
  .quiz b {
    font: 800 clamp(1.3rem, 3.4cqi, 1.6rem) / 1.15 var(--site-display);
    letter-spacing: -0.03em;
  }
  .two {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 10px;
  }
  .two .go {
    padding: 0 10px;
  }
  .no {
    background: #3a3040;
    color: var(--parch);
  }

  .why {
    display: grid;
    grid-template-columns: 1fr 1.25fr;
    align-content: center;
    gap: 14px clamp(20px, 5cqi, 40px);
  }
  .quiz {
    display: grid;
    align-content: center;
    gap: 16px;
  }
  .choices {
    display: grid;
    gap: 8px;
  }
  .choices button {
    min-height: 52px;
    padding: 0 18px;
    border: 0;
    border-radius: 11px;
    background: rgba(244, 236, 216, 0.1);
    font-size: 1.1rem;
    font-weight: 600;
    text-align: left;
    white-space: nowrap;
  }
  .choices button:hover:not(:disabled) {
    background: rgba(181, 138, 208, 0.4);
  }
  .choices .right {
    background: #2f7d62;
    color: #fff;
  }
  .choices .wrong {
    background: #a3283f;
    color: #fff;
    animation: shake 300ms linear;
  }
  @keyframes shake {
    25% {
      transform: translateX(-7px);
    }
    75% {
      transform: translateX(7px);
    }
  }
  .said {
    display: grid;
    gap: 14px;
    align-content: center;
    justify-items: start;
    min-height: 296px;
    font-size: 1.08rem;
    line-height: 1.45;
  }
  .said .sub {
    font-size: inherit;
  }
  .bars {
    --w: clamp(20px, 5cqi, 30px);
    position: relative;
    justify-self: stretch;
    height: 82px;
  }
  .bars i {
    position: absolute;
    left: calc(50% - 4 * var(--w));
    bottom: 0;
    width: calc(var(--w) - 4px);
    height: calc(var(--h) * 12.5%);
    background: #b58ad0;
    transform: translateX(calc(var(--x) * var(--w) + var(--g) * 9px));
    transition: transform 460ms cubic-bezier(0.5, 0, 0.1, 1);
  }
  .w {
    animation: word 160ms calc(var(--i) * 76ms) both;
  }
  @keyframes word {
    from {
      opacity: 0;
    }
  }
  .from {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    align-self: end;
    width: 100%;
    gap: 0 14px;
  }
  .from small {
    color: rgba(244, 236, 216, 0.76);
  }
  .again {
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    font-weight: 600;
    text-decoration: underline;
  }

  .key {
    position: relative;
    z-index: 1;
    display: grid;
    place-items: center;
    height: 84px;
  }
  .key span {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 16px 26px;
    border-radius: 14px;
    background: #fff6dc;
    color: #1d0f21;
    font: 800 1.4rem var(--site-display);
    letter-spacing: -0.02em;
  }
  .key span i {
    width: 14px;
    height: 14px;
    background: #7a1128;
  }
  .mid {
    text-align: center;
  }
  .places {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
  }
  .places button {
    min-height: 84px;
    padding: 8px 12px;
    border: 0;
    border-radius: 12px;
    background: rgba(244, 236, 216, 0.1);
    font-weight: 600;
    font-size: 1.05rem;
    line-height: 1.2;
    transition: background 200ms 300ms;
  }
  .places button:hover {
    background: rgba(95, 191, 156, 0.3);
  }
  .places .yes,
  .places .yes:hover {
    background: #2f7d62;
    color: #fff;
  }
  .places .nope,
  .places .nope:hover {
    background: #a3283f;
    color: #fff;
  }

  .switch {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 48px;
    font: 800 1.5rem var(--site-display);
    letter-spacing: -0.02em;
    cursor: pointer;
  }
  .switch input {
    position: absolute;
    width: 70px;
    height: 40px;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .switch > i {
    width: 70px;
    height: 40px;
    border-radius: 20px;
    background: radial-gradient(circle at 50%, #fff6dc 14px, transparent 14.5px) -15px 0 / 70px 40px no-repeat, rgba(244, 236, 216, 0.24);
    transition: background-position 260ms cubic-bezier(0.16, 1, 0.3, 1), background-color 200ms;
  }
  .switch :checked + i {
    background-position: 15px 0;
    background-color: #2f7d62;
  }
  .switch :focus-visible + i {
    outline: 3px solid #f5b227;
    outline-offset: 3px;
  }
  .switch em {
    min-width: 3.2em;
    font-size: 1.05rem;
    text-align: right;
  }
  /* The bars go out from the tallest down. */
  .cell {
    display: flex;
    align-items: end;
    gap: 3px;
    height: 24px;
    margin-left: auto;
  }
  .cell i {
    width: 6px;
    height: calc(6px + var(--n) * 6px);
    background: #fff6dc;
    transition: background 60ms calc(var(--n) * 90ms);
  }
  .none i {
    background: #4a4150;
    transition-delay: calc((3 - var(--n)) * 90ms);
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1.15fr;
    gap: 12px 20px;
  }
  .pair > div {
    display: grid;
    grid-template-rows: auto 1fr;
    gap: 8px;
    min-width: 0;
  }
  .page {
    position: relative;
    display: grid;
    align-content: start;
    gap: 6px;
    height: 232px;
    padding: 12px;
    overflow: hidden;
    border-radius: 12px;
    background: rgba(244, 236, 216, 0.09);
  }
  .web .page {
    background: #e9e6df;
    color: #fff;
    transition: background 300ms;
  }
  .web .page i {
    height: 32px;
    border-radius: 4px;
    background: #cbc6bb;
    transition: transform 380ms cubic-bezier(0.16, 1, 0.3, 1) calc(var(--n) * 70ms), opacity 200ms calc(var(--n) * 70ms);
  }
  .web .page i:first-child {
    background: #7a1128;
  }
  .web .page p {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    text-align: center;
    visibility: hidden;
  }
  /* The page falls out of the browser, the last line first. */
  .dead .web .page {
    background: #55525c;
    transition-delay: 460ms;
  }
  .dead .web i {
    opacity: 0;
    transform: translateY(150px);
    transition: transform 460ms cubic-bezier(0.5, 0, 0.9, 0.6) calc((4 - var(--n)) * 70ms), opacity 160ms calc((4 - var(--n)) * 70ms + 280ms);
  }
  .dead .page > p[aria-hidden] {
    visibility: visible;
    animation: in 300ms 700ms var(--ease) backwards;
  }
  .app .page p {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-height: 40px;
    padding: 0 10px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--k) 26%, #0d0710);
    font-size: 0.95rem;
  }
  .app small {
    color: rgba(244, 236, 216, 0.8);
    white-space: nowrap;
  }

  @container (max-width: 520px) {
    .demo {
      gap: 12px;
      padding: 14px;
    }
    .toast {
      font-size: 1rem;
    }
    .weeks,
    .scan,
    .target,
    .review,
    .why {
      grid-template-columns: minmax(0, 1fr);
    }
    .grid {
      grid-auto-rows: 44px;
    }
    .weeks {
      gap: 10px;
    }
    .week:not(.small) .pixel,
    .small .heads {
      display: none;
    }
    .small {
      grid-template-columns: 5.4em 1fr;
      align-items: center;
    }
    .small .grid {
      grid-auto-rows: 11px;
    }
    .small .grid i {
      margin: 1.5px;
      border-radius: 3px;
    }
    .small .grid b {
      padding: 1.5px;
    }
    .small .grid b span {
      border-radius: 3px;
    }
    .board {
      padding: 12px 8px;
    }
    .board p {
      padding: 2px 6px;
      font: italic 600 clamp(0.78rem, 4.7cqi, 0.98rem) / 1.35 var(--site-body);
      white-space: nowrap;
    }
    .found label {
      min-height: 50px;
    }
    .scan {
      gap: 12px;
    }
    .target {
      gap: 14px;
    }
    .grades p {
      min-height: 40px;
      padding: 0 9px;
      font-size: 0.86rem;
    }
    .answer {
      min-height: 122px;
    }
    .months {
      grid-template-columns: repeat(14, 1fr);
      gap: 4px;
    }
    .quiz {
      gap: 12px;
    }
    .quiz b {
      font-size: 1.2rem;
    }
    .wide {
      display: none;
    }
    .page {
      height: 214px;
    }
    .app .page p {
      min-height: 38px;
    }
    .choices {
      grid-template-columns: 1fr 1.4fr 1fr;
    }
    .choices button {
      padding: 0 6px;
      font-size: 1rem;
      text-align: center;
    }
    .said {
      align-content: start;
      gap: 10px;
      min-height: 236px;
      font-size: 0.98rem;
      line-height: 1.4;
    }
    .bars {
      height: 60px;
    }
    .places {
      grid-template-columns: 1fr 1fr;
    }
    .places button {
      min-height: 64px;
    }
    .key {
      height: 70px;
    }
    .app .page p {
      flex-wrap: wrap;
      align-content: center;
      gap: 0 6px;
      font-size: 0.84rem;
      line-height: 1.2;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .demo,
    .demo :global(*) {
      animation: none !important;
      transition: none !important;
    }
    .hand {
      display: none;
    }
  }
</style>
