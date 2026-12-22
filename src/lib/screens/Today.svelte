<script lang="ts">
  import { tick as settled } from "svelte";
  import { fade, slide } from "svelte/transition";
  import { cubicOut } from "svelte/easing";
  import { reduced as still } from "../motion";
  // The Now row gets one gold sweep the moment its class begins, never on first paint.
  function sweep(el: HTMLElement, phase: string) {
    let last = phase;
    return {
      update(next: string) {
        const was = last;
        last = next;
        if (next !== "in_session" || was === "in_session" || still()) return;
        el.querySelector(".sweep")?.animate([{ translate: "-100% 0" }, { translate: "100% 0" }], { duration: 700, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      },
    };
  }
  import PixelNum from "../PixelNum.svelte";
  import Synced from "../Synced.svelte";
  import NeedSis from "../NeedSis.svelte";
  import CampusStrip from "../CampusStrip.svelte";
  import Scene from "../Scene.svelte";
  import DueCard from "../DueCard.svelte";
  import { FLOW_MS } from "../doneRun";
  import Skeleton from "../Skeleton.svelte";
  import { previewOf } from "../photos";
  import { app, editClass, hasClasses, openDeck, openFromNotification, openNote, openSubject, startReview, syncNow } from "../state.svelte";
  import ClassSheet from "../ClassSheet.svelte";
  import Lar from "../lar/Lar.svelte";
  import { ago } from "../glance";
  import { longpress } from "../press";
  import { openLink, openPortalLink } from "../openLink";
  import { buzz } from "../haptics";
  import { dateLine as longDate } from "../greeting";
  import { dayRows } from "../dayrows";
  import { BELOW, inGroup, TOP, type CardId } from "../you";
  import { api, clock, isoDate, moment, span, subjectColor, type Meeting, type Nudge, type Standing } from "../api";

  // Re-read the clock whenever the minute ticker refreshes today.
  const now = $derived((app.today, new Date()));
  const dateLine = $derived(longDate(now));
  const t = $derived(app.today);
  const next = $derived(t?.next ?? null);
  const items = $derived(t?.agenda.items ?? []);
  // The class whose quick actions are open, from a long press.
  let held = $state<Meeting | null>(null);
  const colors = $derived(app.snapshot?.colors ?? {});
  const dayKey = $derived(`day:${isoDate(now)}`);

  // Where the student stands: the reality check behind the day's plans.
  let standing = $state<Standing | null>(null);
  $effect(() => {
    void app.snapshot;
    api.standing().then((st) => (standing = st)).catch(() => {});
  });
  const unitsPct = $derived(standing?.goals.program_units ? Math.min(100, (standing.units_done / standing.goals.program_units) * 100) : null);

  // The coach's one nudge; dismissals last for the day on this device.
  let nudge = $state<{ nudge: Nudge; line: string; key: string } | null>(null);
  // Already there when you arrive: LAR's card opens only for a nudge that changes after that.
  let coachLoaded = false;
  // The card opens once, on its first appearance. After that it only closes on dismiss;
  // a changed nudge swaps its line in place, and a vanished one closes with no motion.
  let coachShown = $state(false);
  let coachSilent = false;
  const showNudge = (n: typeof nudge) => {
    nudge = n;
    if (n) coachShown = true;
    else if (coachShown) {
      coachSilent = true;
      coachShown = false;
      settled().then(() => (coachSilent = false));
    }
  };
  const dismissKey = () => `coach-dismissed-${isoDate(new Date())}`;
  const dismissed = (): string[] => {
    try {
      return JSON.parse(localStorage.getItem(dismissKey()) ?? "[]");
    } catch {
      return [];
    }
  };
  $effect(() => {
    void app.snapshot;
    void app.today;
    api.coach(moment(), dismissed(), app.busy)
      .then(showNudge)
      .catch(() => {})
      .finally(() => settled().then(() => (coachLoaded = true)));
  });
  function dismiss() {
    if (!nudge) return;
    buzz.tick();
    try {
      localStorage.setItem(dismissKey(), JSON.stringify([...dismissed(), nudge.key]));
    } catch {
      // It comes back next launch; harmless.
    }
    // Closed by the student: the slide plays, then a later nudge may open it again, silently.
    coachShown = false;
    api.coach(moment(), [...dismissed(), nudge.key], app.busy).then((n) => (nudge = n));
  }
  function act() {
    if (!nudge) return;
    const n = nudge.nudge;
    if (n.kind === "plan") return startPlan(n);
    if (n.kind === "later") return n.url ? openPortalLink(n.url) : n.subject && openSubject(n.subject, describe(n.subject), "outline");
    if (n.kind === "deadline" && n.url) openPortalLink(n.url);
    else if (n.kind === "deadline") openSubject(n.subject, describe(n.subject), "outline");
    else if (n.kind === "target") app.tab = "grades";
    else if (n.kind === "keep_streak" && n.deck) openDeck(n.deck);
    else if (n.kind !== "day_off") app.tab = "study";
  }
  /** Spec 042 C4: the deadline first (eMabini, or its subject's outline), else the cards. */
  function startPlan(n: Extract<Nudge, { kind: "plan" }>) {
    if (n.step?.url) return openPortalLink(n.step.url);
    if (n.step?.subject) return openSubject(n.step.subject, describe(n.step.subject), "outline", n.step.id.startsWith("syl:") ? n.step.id.split(":").pop() : undefined);
    if (n.subject) openFromNotification(`study:${n.subject}:${n.cards}`);
    else startReview(null);
  }
  const describe = (code: string) => app.snapshot?.sessions.find((x) => x.subject_code === code)?.description ?? "";
  const dayNote = $derived(app.notes.find((n) => n.key === dayKey));

  /** Big number and its unit for the hero countdown. */
  const hero = $derived.by(() => {
    if (!next) return null;
    if (next.is_now) {
      const left = next.session.end - (now.getHours() * 60 + now.getMinutes());
      return { big: span(Math.max(0, left)), unit: "left in class" };
    }
    if (next.minutes_away < 60) return { big: String(next.minutes_away), unit: next.minutes_away === 1 ? "minute" : "minutes" };
    const today = t?.countdown?.startsWith("at");
    return { big: clock(next.session.start), unit: today ? `in ${span(next.minutes_away)}` : (t?.countdown ?? "").split(" ")[0] };
  });

  const progress = $derived.by(() => {
    if (!next?.is_now) return 0;
    const m = now.getHours() * 60 + now.getMinutes();
    return (m - next.session.start) / (next.session.end - next.session.start);
  });

  /** Classes and the student's own events, with the free stretches between them. */
  // Hiding Your events in You (spec 047 C6) drops their rows; the free stretches still count them.
  const rows = $derived(dayRows(items, app.busy, isoDate(now), now.getHours() * 60 + now.getMinutes()).filter((r) => r.kind !== "busy" || !app.cards.hidden.includes("events")));
  // LAR's card leaves and arrives by closing and opening, so the page under it never jumps.
  const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coachFlow = () => ({ duration: quiet || !coachLoaded || coachSilent ? 0 : FLOW_MS, easing: cubicOut });
</script>

<div class="screen">
  <header>
    <!-- The greeting moved to the launch hello (spec 010 C35); the date is the title. -->
    <h1>{dateLine}</h1>
    <Synced />
  </header>

  {#if app.sisRejected || app.mabiniRejected}
    <section class="offline card notch" role="status">
      <p><strong>{app.sisRejected ? "The SIS turned your login down." : "eMabini turned your login down."}</strong>{app.sisRejected ? " Changed your password?" : ""}</p>
      <button onclick={() => ((app.openYou = "accounts"), (app.tab = "you"))}>Update password</button>
    </section>
  {/if}
  {#if app.sync === "failed"}
    <section class="offline card notch" role="status">
      <p><strong>{app.syncError ?? "Can't reach the SIS right now. Showing what was saved."}</strong> Last synced {ago(app.snapshot?.last_synced)}.</p>
      <button onclick={syncNow}>Try again</button>
    </section>
  {/if}

  <!-- Today's cards in the student's order (spec 047 C6), rendered in that order so VoiceOver and focus follow it. -->
  {#snippet card(id: CardId)}
    {#if id === "coach"}
      {#if coachShown && nudge}
        <section class="coach card notch" data-kind={nudge.nudge.kind} transition:slide={coachFlow()}>
          <Lar size={2} cube={false} state={now.getHours() >= 23 || now.getHours() < 5 ? "sleep" : "idle"} />
          <button class="say" onclick={act}>
            <span class="label">LAR</span>
            {#key nudge.line}<span class="line" in:fade={{ duration: quiet ? 0 : 160 }}>{nudge.line}</span>{/key}
          </button>
          <button class="x" aria-label="Dismiss for today" onclick={dismiss}>×</button>
        </section>
      {/if}
    {:else if id === "next"}
      <section class="hero card notch">
        <CampusStrip litKey={next?.session.subject_code ?? ""} />
        <div class="up">
          {#if next && hero}
            {#key `${next.session.subject_code}${next.is_now}`}
            <div class="who" in:fade={{ duration: quiet ? 0 : 220 }}>
              <p class="label">{next.is_now ? "In session" : "Up next"}</p>
              <h2 style:color={subjectColor(next.session.subject_code, colors)}>{next.session.subject_code}</h2>
              <p class="desc">{next.session.description}</p>
              <p class="meta">{clock(next.session.start)}–{clock(next.session.end)}{next.session.faculty ? ` · ${next.session.faculty}` : ""}</p>
              {#if t?.join}<button class="join" aria-label="Join {next.session.subject_code} class" onclick={() => { buzz.tick(); openLink(t!.join!, true); }}>Join</button>{/if}
            </div>
            <div class="count" in:fade={{ duration: quiet ? 0 : 220 }}>
              <span class="big"><PixelNum text={hero.big} size={5} roll /></span>
              <span class="unit">{hero.unit}</span>
            </div>
            {/key}
          {:else if !t && app.snapshot}
            <!-- Spec 040 C2: still loading is not "nothing scheduled". -->
            <div class="who"><Skeleton rows={2} height={22} /></div>
          {:else}
            <div class="who">
              <p class="label">Up next</p>
              {#if app.ownSchedule !== null}
                <h2>Add your classes</h2>
                <div class="adds">
                  <button onclick={() => editClass()}>Add by hand</button>
                  <button class="quiet" onclick={() => (app.scanning = true)}>Scan a schedule</button>
                </div>
              {:else}
                <h2>Nothing scheduled</h2>
                <p class="desc">Sync to pull your classes from the SIS.</p>
              {/if}
            </div>
          {/if}
        </div>
        {#if next?.is_now}
          <div class="bar" aria-hidden="true"><span style:translate="{(progress - 1) * 100}% 0"></span></div>
        {/if}
      </section>

      {#if !hasClasses()}<NeedSis what="your classes" />{/if}
    {:else if id === "due"}
      <DueCard />
    {:else if id === "term"}
      {#if standing && (standing.term_gpa !== null || standing.units_done > 0)}
        <button class="reality card notch" in:fade={{ duration: quiet ? 0 : 200 }} onclick={() => (app.tab = "grades")} aria-label="Where you stand; open Grades">
          <span>
            <small>This term</small>
            <strong class="num">{standing.term_gpa?.toFixed(2) ?? "—"}</strong>
            {#if standing.goals.target_gpa}<em class:ok={standing.term_gpa !== null && standing.term_gpa <= standing.goals.target_gpa}>target {standing.goals.target_gpa.toFixed(2)}</em>{/if}
          </span>
          <span>
            <small>Overall</small>
            <strong class="num">{standing.cumulative_gpa?.toFixed(2) ?? "—"}</strong>
          </span>
          <span class="units">
            <small>Units</small>
            <strong class="num">{standing.units_done}{#if standing.goals.program_units}<i>/{standing.goals.program_units}</i>{/if}</strong>
            {#if unitsPct !== null}<b class="bar"><b style:width="{unitsPct}%"></b></b>{/if}
          </span>
        </button>
      {/if}
    {/if}
  {/snippet}
  {#each inGroup(app.cards.order, TOP).filter((id) => !app.cards.hidden.includes(id)) as id (id)}{@render card(id)}{/each}

  <section class="day">
    <div class="head">
      <p class="label">Today</p>
      {#if t && t.agenda.free_minutes_left > 0}
        <p class="free num">{span(t.agenda.free_minutes_left)} free ahead</p>
      {/if}
      <button class="daynote" onclick={() => openNote(dayKey, dateLine)}>{dayNote ? previewOf(dayNote) || "Today's note" : "+ Note for today"}</button>
    </div>

    {#if !t}
      <Skeleton rows={3} height={56} />
    {:else if items.length === 0}
      <div class="empty card notch">
        <Scene name="hammock" label="A hammock between two palm trees" />
        <p>No classes today. Rest up.</p>
      </div>
    {/if}
    {#if rows.length}
      <ol>
        {#each rows as r, k (k)}
          {#if r.kind === "gap"}
            <li class="gap" class:past={r.past}><span class="num">{span(r.minutes)} free</span></li>
          {:else if r.kind === "busy"}
            <li class="busy card notch" class:past={r.past}>
              <span class="time num">{r.b.from.date < r.b.to.date && r.start === 0 ? "Until" : clock(r.start)}<small>{clock(r.end % 1440)}</small></span>
              <span class="title">{r.b.title || "Busy"}</span>
            </li>
          {:else}
            {@const s = r.i.session}
            <li><button
              class="class"
              data-phase={r.i.phase}
              style:--c={subjectColor(s.subject_code, colors)}
              onclick={() => (held = r.i)}
              use:longpress={() => { buzz.press(); held = r.i; }}
              use:sweep={r.i.phase}
              aria-label="{s.subject_code}, {clock(s.start)}. Opens its class sheet"
            >
              <span class="time num">{clock(s.start)}<small>{clock(s.end)}</small></span>
              <span class="stripe"></span>
              <span class="what">
                <strong>{s.subject_code}</strong>
                <span>{s.description}</span>
              </span>
              {#if r.i.phase === "in_session"}<span class="now">Now</span><span class="sweep" aria-hidden="true"></span>{/if}
              {#if r.i.mark === "online"}<span class="tag">Online</span>{/if}
              {#if r.i.moved}<span class="tag">Moved</span>{/if}
            </button></li>
          {/if}
        {/each}
      </ol>
    {/if}

    {#if t?.agenda.tomorrow_first}
      {@const f = t.agenda.tomorrow_first}
      <p class="tomorrow">Tomorrow starts with <strong>{f.subject_code}</strong> at {clock(f.start)}</p>
    {/if}
  </section>

  {#each inGroup(app.cards.order, BELOW).filter((id) => !app.cards.hidden.includes(id)) as id (id)}{@render card(id)}{/each}
</div>

{#if held}<ClassSheet meeting={held} onclose={() => (held = null)} />{/if}

<style>
  .reality {
    --step: 4px;
    display: grid;
    grid-template-columns: 1fr 1fr 1.2fr;
    gap: 8px;
    width: 100%;
    padding: 12px 16px;
    border: 0;
    color: var(--ink);
    text-align: left;
    font: inherit;
  }
  .reality span {
    display: grid;
    gap: 1px;
    align-content: start;
  }
  .reality small {
    font-size: var(--text-label);
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ink-3);
  }
  .reality strong {
    font-size: var(--text-headline);
    font-weight: 800;
  }
  .reality strong i {
    font-style: normal;
    font-size: var(--text-caption);
    color: var(--ink-3);
  }
  .reality em {
    font-style: normal;
    font-size: var(--text-label);
    color: var(--bad);
  }
  .reality em.ok {
    color: var(--good);
  }
  .reality .bar {
    display: block;
    height: 5px;
    margin-top: 4px;
    background: var(--sunk);
  }
  .reality .bar b {
    display: block;
    height: 100%;
    background: var(--gold);
  }
  .offline {
    --step: 4px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 12px 12px 16px;
    box-shadow: inset 3px 0 0 var(--bad);
  }
  .offline p {
    flex: 1;
    margin: 0;
    font-size: var(--text-sub);
    color: var(--ink-2);
  }
  .offline strong {
    color: var(--ink);
  }
  .offline button {
    flex: none;
    height: 44px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--radius);
    background: var(--gold);
    color: var(--on-gold);
    font-family: var(--font-display);
    font-weight: 700;
  }
  .coach {
    --step: 4px;
    display: flex;
    align-items: center;
    gap: 12px;
    /* Room above him: the card's clip-path cut the top of his sleeping z's. */
    padding: 28px 6px 12px 14px;
    box-shadow: inset 3px 0 0 var(--gold);
  }
  .coach .say {
    flex: 1;
    display: grid;
    gap: 2px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    text-align: left;
  }
  .coach .line {
    font-size: var(--text-body);
    line-height: 1.35;
  }
  .coach .x {
    width: 44px;
    height: 44px;
    flex: none;
    border: 0;
    background: none;
    color: var(--ink-3);
    font-size: var(--text-headline);
  }
  .screen > header {
    min-width: 0;
  }
  /* A quiet text button at the right of the day list's head; the 44 pt target is vertical padding. */
  .daynote {
    flex: 0 1 auto;
    min-width: 0;
    min-height: 44px;
    margin: -12px 0 -12px auto;
    padding: 0 0 0 12px;
    border: 0;
    background: none;
    color: var(--ink-3);
    font-size: var(--text-caption);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .screen {
    display: grid;
    gap: 18px;
  }
  /* Compact lists in You (spec 047 C7): shorter class rows, still past 44 pt. */
  :global(:root[data-density="compact"]) .class {
    padding-block: 8px;
  }
  /* After the launch hello, Today rises one block at a time (spec 010 C35). */
  :global(html[data-entering]) .screen > :global(*) {
    animation: rise var(--t-flow) var(--ease) backwards;
    animation-delay: calc(120ms + var(--n, 6) * 60ms);
  }
  .screen > :global(:nth-child(1)) { --n: 0; }
  .screen > :global(:nth-child(2)) { --n: 1; }
  .screen > :global(:nth-child(3)) { --n: 2; }
  .screen > :global(:nth-child(4)) { --n: 3; }
  .screen > :global(:nth-child(5)) { --n: 4; }
  @keyframes rise {
    from { opacity: 0; translate: 0 18px; }
  }
  @media (prefers-reduced-motion: reduce) {
    :global(html[data-entering]) .screen > :global(*) {
      animation: none;
    }
  }
  header h1 {
    margin: 2px 0 0;
    font-family: var(--font-display);
    font-size: var(--text-title);
    font-weight: var(--title-weight);
    letter-spacing: var(--title-track);
  }
  .hero {
    --step: 4px;
    overflow: hidden;
    box-shadow: inset 0 0 0 1px var(--edge), var(--shadow);
  }
  .up {
    display: flex;
    gap: 12px;
    align-items: flex-end;
    justify-content: space-between;
    padding: 14px 16px 16px;
  }
  .who {
    min-width: 0;
  }
  .who h2 {
    margin: 4px 0 0;
    font-family: var(--font-display);
    font-size: var(--text-title);
    font-weight: 800;
    letter-spacing: -0.01em;
    color: var(--gold);
  }
  .join {
    min-height: 44px;
    margin-top: 8px;
    padding: 0 20px;
    border: 0;
    border-radius: var(--radius);
    background: var(--gold);
    color: var(--on-gold);
    font-weight: 700;
  }
  .desc {
    margin: 2px 0 0;
    color: var(--ink);
    font-size: var(--text-body);
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .meta {
    margin: 4px 0 0;
    font-size: var(--text-caption);
    color: var(--ink-2);
  }
  .count {
    display: grid;
    justify-items: end;
    flex: none;
  }
  .big {
    font-size: var(--text-numeral);
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.03em;
  }
  .unit {
    margin-top: 4px;
    font-size: var(--text-label);
    color: var(--ink-2);
  }
  .bar {
    height: 4px;
    overflow: hidden;
    background: var(--sunk);
  }
  .bar span {
    display: block;
    height: 100%;
    background: repeating-linear-gradient(90deg, var(--gold) 0 6px, color-mix(in srgb, var(--gold) 70%, transparent) 6px 8px);
    transition: translate var(--t-hero) var(--ease);
  }
  .day {
    display: grid;
    gap: 10px;
  }
  .head {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  /* The student's own events: hatched, quieter than classes. */
  .busy {
    --step: 4px;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 16px;
    background: repeating-linear-gradient(135deg, var(--card) 0 6px, var(--sunk) 6px 9px);
    color: var(--ink-2);
  }
  .busy .time {
    display: grid;
    min-width: 64px;
    font-size: var(--text-caption);
    font-weight: 600;
  }
  .busy .time small {
    color: var(--ink-3);
    font-weight: 400;
  }
  .busy .title {
    overflow-wrap: anywhere;
  }
  .busy.past {
    opacity: 0.5;
  }
  .free {
    margin: 0;
    font-size: var(--text-label);
    font-weight: 600;
    color: var(--gold);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .class {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border: 0;
    color: inherit;
    font: inherit;
    text-align: left;
    -webkit-touch-callout: none;
    user-select: none;
    border-radius: var(--radius);
    background: var(--card);
    box-shadow: inset 0 0 0 1px var(--edge);
    position: relative;
    overflow: hidden;
    transition:
      opacity var(--t-move) var(--ease),
      box-shadow var(--t-move) var(--ease);
  }
  /* One pass of gold light across the row as it becomes Now. */
  .sweep {
    position: absolute;
    inset: 0;
    translate: -100% 0;
    background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--gold) 28%, transparent) 50%, transparent 70%);
    pointer-events: none;
  }
  .class[data-phase="past"] {
    opacity: 0.5;
  }
  .class[data-phase="in_session"] {
    box-shadow: inset 0 0 0 1.5px var(--gold), 0 6px 18px var(--gold-soft);
  }
  .time {
    display: grid;
    width: 64px;
    flex: none;
    font-size: var(--text-caption);
    font-weight: 700;
  }
  .time small {
    font-size: var(--text-label);
    font-weight: 500;
    color: var(--ink-3);
  }
  .stripe {
    width: 3px;
    align-self: stretch;
    border-radius: var(--radius-sm);
    background: var(--c);
  }
  .what {
    display: grid;
    min-width: 0;
    flex: 1;
  }
  .what strong {
    font-family: var(--font-display);
    font-size: var(--text-body);
  }
  .what span {
    font-size: var(--text-sub);
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .now,
  .tag {
    flex: none;
    padding: 3px 8px;
    font-family: var(--font-pixel);
    font-size: var(--text-label);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .now {
    background: var(--gold);
    color: var(--on-gold);
  }
  .tag {
    box-shadow: inset 0 0 0 1px var(--edge-2);
    color: var(--ink-2);
  }
  .gap {
    display: flex;
    align-items: center;
    height: 30px;
    padding: 0 14px 0 84px;
    border-radius: var(--radius);
    background-image: radial-gradient(color-mix(in srgb, var(--gold) 35%, transparent) 1px, transparent 1.2px);
    background-size: 5px 5px;
    color: var(--gold);
    font-size: var(--text-label);
    font-weight: 600;
  }
  .gap.past {
    opacity: 0.35;
  }
  .empty {
    display: grid;
    justify-items: center;
    gap: 8px;
    padding: 22px;
    color: var(--ink-2);
  }
  .empty p,
  .tomorrow {
    margin: 0;
    font-size: var(--text-sub);
    color: var(--ink-2);
  }
  .tomorrow strong {
    color: var(--ink);
  }
  /* Own schedule with no classes yet (spec 061 C8). */
  .adds {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
  }
  .adds button {
    min-height: 44px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--radius);
    background: var(--gold);
    color: var(--on-gold);
    font-weight: 700;
  }
  .adds .quiet {
    background: var(--sunk);
    box-shadow: inset 0 0 0 1px var(--edge);
    color: var(--ink);
  }
</style>
