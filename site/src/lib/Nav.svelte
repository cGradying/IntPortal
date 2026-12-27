<script lang="ts">
  // 057 C15 and 077 C22: the top bar is an island that floats over the page. It spans the page's width at the
  // top and draws in once the page scrolls. On a phone the links fold into it: it grows down into the menu,
  // which holds focus and closes on Escape.
  import { page } from "$app/state";
  import { tick } from "svelte";
  import PixelIcon from "$app_lib/PixelIcon.svelte";
  import PixelPortal from "./PixelPortal.svelte";
  import Search from "./Search.svelte";
  import SoundButton from "./sound/SoundButton.svelte";
  import { REPO_URL } from "./releases";

  const links = [
    ["/features", "Features"],
    ["/roadmap", "Roadmap"],
    ["/help", "Help"],
    [REPO_URL, "GitHub"],
  ] as const;
  const more = [
    ["/download", "Download"],
    ["/changelog", "What's new"],
    ["/reel", "Reel"],
    ["/about", "About"],
  ] as const;

  let drawn = $state(false);
  let open = $state(false);
  /** The page's own big gold button is in view and not on its way out, so the one up here steps back: one gold action at a time. */
  let second = $state(false);
  let sheet = $state<HTMLElement>();
  let toggle = $state<HTMLButtonElement>();
  let finder = $state<ReturnType<typeof Search>>();
  let list = $state<HTMLElement>();
  /** The pixel highlight under the links, as under the app's tabs: where it is, how wide, and whether it shows. */
  let glow = $state({ x: 0, w: 0, on: false });

  const here = (href: string) => page.url.pathname === href || page.url.pathname.startsWith(href + "/");

  async function show(v: boolean) {
    open = v;
    await tick();
    if (v) sheet?.querySelector<HTMLElement>("a, button")?.focus();
    else toggle?.focus();
  }
  function keys(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === "Escape") return void show(false);
    if (e.key !== "Tab" || !sheet || !toggle) return;
    // The toggle and what is in the menu are the only stops while it is open.
    const f = [toggle, ...sheet.querySelectorAll<HTMLElement>("a, button")];
    const at = f.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  }
  function light(el: EventTarget | null | undefined) {
    const a = el as HTMLElement | null | undefined;
    glow = a ? { x: a.offsetLeft, w: a.offsetWidth, on: true } : { ...glow, on: false };
  }
  /** Back under the page the visitor is on, or out. */
  const rest = () => light(list?.querySelector<HTMLElement>("[aria-current]"));
  $effect(() => {
    void page.url.pathname;
    open = false;
    second = false;
    void tick().then(rest);
    document.fonts.ready.then(rest);
    const big = document.querySelector("#main .gold.get");
    if (!big) return;
    const io = new IntersectionObserver(([e]) => (second = e.isIntersecting), { rootMargin: "-34% 0px 0px" });
    io.observe(big);
    return () => io.disconnect();
  });
</script>

<svelte:window onscroll={() => (drawn = scrollY > 40)} onkeydown={keys} />

<header class="site" class:drawn class:open>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions: Escape closes it too -->
  <div class="shade" onclick={() => show(false)}></div>
  <div class="cast">
    <div class="isle">
      <nav aria-label="Main">
        <a class="mark" href="/" aria-label="IntPortal home"><PixelPortal size={3} /><span>IntPortal</span></a>
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions: only the highlight follows, the links do the work -->
        <ul class="wide" bind:this={list} onpointerleave={rest} onfocusout={rest}>
          <i class="glow" class:on={glow.on} style:width="{glow.w}px" style:transform="translateX({glow.x}px)" aria-hidden="true"></i>
          {#each links as [href, text] (href)}
            <li><a {href} rel={href === REPO_URL ? "noopener" : undefined} aria-current={here(href) ? "page" : undefined} onpointerenter={(e) => light(e.currentTarget)} onfocus={(e) => light(e.currentTarget)}>{text}</a></li>
          {/each}
        </ul>
        <div class="end">
          <button class="find" aria-label="Search" aria-keyshortcuts="/ Control+K Meta+K" onclick={() => finder?.open()}><PixelIcon name="search" size={18} /><span aria-hidden="true">Search<kbd>/</kbd></span></button>
          {#if page.data.sound}<SoundButton />{/if}
          <a class="get" class:second href="/download">Get it</a>
          <button class="menu" bind:this={toggle} aria-expanded={open} aria-controls="menu" aria-label={open ? "Close the menu" : "Open the menu"} onclick={() => show(!open)}>
            <PixelIcon name={open ? "close" : "dots"} size={20} />
          </button>
        </div>
      </nav>
      <div class="fold" inert={!open}>
        <div class="sheet" id="menu" bind:this={sheet} role="dialog" aria-modal="true" aria-label="Menu">
          <ul>
            {#each [...links.slice(0, 3), ...more, links[3]] as [href, text] (href)}
              <li><a {href} rel={href === REPO_URL ? "noopener" : undefined} aria-current={here(href) ? "page" : undefined} onclick={() => (open = false)}>{text}</a></li>
            {/each}
          </ul>
          <button class="seek" onclick={() => ((open = false), finder?.open())}><PixelIcon name="search" size={18} />Search the site</button>
        </div>
      </div>
    </div>
  </div>
</header>
<Search bind:this={finder} />

<style>
  /* The box in the page's flow; the island is all that shows of it. */
  header {
    --step: 4px;
    position: sticky;
    top: 0;
    z-index: 10;
    height: var(--nav);
    pointer-events: none;
    view-transition-name: site-nav;
  }
  .cast {
    position: relative;
    width: min(var(--site-max) + 40px, 100% - 20px);
    margin-inline: auto;
    padding-top: 10px;
    filter: drop-shadow(0 14px 22px rgba(5, 3, 8, 0.55));
    transition: width 520ms var(--ease);
  }
  .drawn .cast {
    width: min(812px, 100% - 20px);
  }
  /* Pixel corners, 12 px round, with a hairline of their own: the edge is the island a size larger. */
  .isle,
  .isle::before {
    clip-path: polygon(
      0 calc(3 * var(--step)), var(--step) calc(3 * var(--step)), var(--step) var(--step), calc(3 * var(--step)) var(--step), calc(3 * var(--step)) 0,
      calc(100% - 3 * var(--step)) 0, calc(100% - 3 * var(--step)) var(--step), calc(100% - var(--step)) var(--step), calc(100% - var(--step)) calc(3 * var(--step)), 100% calc(3 * var(--step)),
      100% calc(100% - 3 * var(--step)), calc(100% - var(--step)) calc(100% - 3 * var(--step)), calc(100% - var(--step)) calc(100% - var(--step)), calc(100% - 3 * var(--step)) calc(100% - var(--step)), calc(100% - 3 * var(--step)) 100%,
      calc(3 * var(--step)) 100%, calc(3 * var(--step)) calc(100% - var(--step)), var(--step) calc(100% - var(--step)), var(--step) calc(100% - 3 * var(--step)), 0 calc(100% - 3 * var(--step))
    );
  }
  .isle {
    position: relative;
    background: #3b2a45;
    pointer-events: auto;
  }
  .isle::before {
    content: "";
    position: absolute;
    inset: 2px;
    background: #130b18;
  }
  nav {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    height: calc(var(--nav) - 20px);
    padding: 0 8px 0 18px;
  }
  .mark {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 11px;
    min-height: 44px;
    font-family: var(--site-display);
    font-weight: 800;
    font-size: 1.14rem;
    letter-spacing: -0.02em;
    text-decoration: none;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .wide {
    position: relative;
    display: flex;
    margin-inline: auto;
  }
  .glow {
    position: absolute;
    left: 0;
    top: 4px;
    bottom: 4px;
    background: #35203d;
    opacity: 0;
    clip-path: polygon(0 4px, 4px 4px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 4px), 0 calc(100% - 4px));
    transition: opacity var(--t-quick) var(--ease);
  }
  /* It glides from link to link, but comes up in place. */
  .glow.on {
    opacity: 1;
    transition: opacity var(--t-quick) var(--ease), transform 340ms var(--ease), width 340ms var(--ease);
  }
  .wide a {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 15px;
    color: rgba(244, 236, 216, 0.8);
    font-weight: 600;
    font-size: 1.02rem;
    text-decoration: none;
    transition: color var(--t-quick) var(--ease);
  }
  .wide a:hover,
  .wide a[aria-current="page"] {
    color: var(--site-ink);
  }
  .end {
    display: flex;
    flex: none;
    align-items: center;
    gap: 6px;
  }
  .find,
  .menu {
    display: grid;
    height: 44px;
    place-items: center;
    padding: 0;
    border: 0;
    background: none;
    color: rgba(244, 236, 216, 0.8);
    font: inherit;
    cursor: pointer;
    transition: color var(--t-quick) var(--ease);
  }
  .find {
    display: flex;
    align-items: center;
    padding: 0 13px;
  }
  .find:hover,
  .menu:hover {
    color: var(--site-ink);
  }
  /* The word and its key fold away as the island draws in. */
  .find span {
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: 120px;
    margin-left: 10px;
    overflow: hidden;
    font-weight: 600;
    font-size: 1.02rem;
    transition: max-width 520ms var(--ease), margin 520ms var(--ease), opacity 200ms var(--ease);
  }
  .drawn .find span {
    max-width: 0;
    margin-left: 0;
    opacity: 0;
  }
  kbd {
    display: grid;
    width: 22px;
    height: 22px;
    place-items: center;
    background: #35203d;
    color: rgba(244, 236, 216, 0.86);
    font: 600 0.86rem/1 var(--font-pixel);
  }
  .menu {
    display: none;
    width: 44px;
    color: var(--site-ink);
  }
  .get {
    display: inline-flex;
    align-items: center;
    min-height: 42px;
    padding: 0 18px;
    border-radius: 7px;
    background: var(--gold);
    color: #1b1406;
    font-family: var(--site-display);
    font-weight: 700;
    text-decoration: none;
    box-shadow: inset 0 -3px 0 #b87a10;
    transition: transform var(--t-quick) var(--ease), background var(--t-move) var(--ease), color var(--t-move) var(--ease), box-shadow var(--t-move) var(--ease);
  }
  .get.second:not(:hover) {
    background: #35203d;
    color: var(--site-ink);
    box-shadow: inset 0 -3px 0 #26162d;
  }
  .get:active {
    transform: translateY(1px);
    box-shadow: inset 0 -1px 0 #b87a10;
  }
  .fold,
  .shade {
    display: none;
  }
  @media (max-width: 860px) {
    .cast,
    .drawn .cast {
      width: calc(100% - 16px);
    }
    nav {
      justify-content: space-between;
      padding: 0 6px 0 14px;
    }
    .wide,
    .find {
      display: none;
    }
    .menu {
      display: grid;
    }
    .shade {
      display: block;
      position: fixed;
      inset: 0;
      background: rgba(5, 3, 8, 0.66);
      opacity: 0;
      transition: opacity var(--t-move) var(--ease);
    }
    .open .shade {
      opacity: 1;
      pointer-events: auto;
    }
    /* The island grows down into the menu. */
    .fold {
      position: relative;
      display: grid;
      grid-template-rows: 0fr;
      visibility: hidden;
      transition: grid-template-rows 420ms var(--ease), visibility 0s 420ms;
    }
    .open .fold {
      grid-template-rows: 1fr;
      visibility: visible;
      transition: grid-template-rows 420ms var(--ease);
    }
    .sheet {
      min-height: 0;
      max-height: calc(100svh - var(--nav) - 12px);
      overflow: hidden auto;
      overscroll-behavior: contain;
    }
    .sheet ul {
      padding: 8px 18px 0;
    }
    .sheet a {
      display: flex;
      align-items: center;
      min-height: 50px;
      color: var(--site-ink);
      font-family: var(--site-display);
      font-weight: 700;
      font-size: 1.5rem;
      letter-spacing: -0.02em;
      text-decoration: none;
    }
    .sheet a[aria-current="page"] {
      color: var(--gold);
    }
    .seek {
      display: flex;
      align-items: center;
      gap: 12px;
      width: calc(100% - 28px);
      min-height: 52px;
      margin: 12px 14px 16px;
      padding: 0 16px;
      border: 0;
      border-radius: 7px;
      background: #35203d;
      color: var(--site-ink);
      font: 600 1.06rem var(--site-body);
      cursor: pointer;
    }
  }
  @media (max-width: 359px) {
    .mark span {
      display: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .cast,
    .find span,
    .fold,
    .glow.on {
      transition: none;
    }
  }
</style>
