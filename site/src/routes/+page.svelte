<script lang="ts">
  import { onMount } from "svelte";
  import PixelIcon, { type SpriteName } from "$app_lib/PixelIcon.svelte";
  import Ask from "$lib/Ask.svelte";
  import Downloads from "$lib/Downloads.svelte";
  import Memory from "$lib/Memory.svelte";
  import Card from "$lib/card/Card.svelte";
  import Story from "$lib/Story.svelte";
  import lens from "$lib/intro/lens";
  import { ROWS } from "$lib/intro/lens/title";
  import { device } from "$lib/device";
  import { firstFor, PLATFORMS } from "$lib/platforms";
  import { REPO_URL, SITE_URL } from "$lib/releases";

  let { data } = $props();
  let first = $state<string>("any");

  onMount(() => {
    first = firstFor(device(navigator.userAgent, navigator.maxTouchPoints));
  });

  const cta = $derived.by(() => {
    const p = PLATFORMS.find((x) => x.id === first);
    const file = data.release?.assets.find((a) => a.platform === first);
    if (p && file) return { href: file.url, text: p.button };
    return { href: "#download", text: "Get IntPortal" };
  });

  const facts: { icon: SpriteName; lead: string; more: string; href?: string; link?: string }[] = [
    { icon: "lock", lead: "Your login only goes to your school.", more: "It's kept in the phone's keychain and used only to sign in to your school's own portal." },
    { icon: "disk", lead: "Your data is encrypted on the phone.", more: "Schedule, grades, notes and decks sit in an encrypted database. Each student who signs in gets their own." },
    { icon: "you", lead: "There is no IntPortal server.", more: "No account, no analytics, no ads, no tracking. Nothing to sell, because nothing is collected." },
    { icon: "sync", lead: "It only talks to your school.", more: "It signs in to your school's portal with your own login, the way your browser would, then works offline. If you add LAR's AI, it also downloads the model files from Hugging Face, sending nothing about you beyond the download itself." },
    { icon: "find", lead: "Anyone can read the code.", more: "It's published on GitHub, so anyone can check what the app does.", href: REPO_URL, link: "The code on GitHub" },
  ];
  const shipped = $derived(
    data.release?.date ? new Date(data.release.date).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Manila" }) : null,
  );
  // What the site and the app are, for search engines (schema.org).
  const about = JSON.stringify([
    { "@context": "https://schema.org", "@type": "WebSite", name: "IntPortal", url: `${SITE_URL}/` },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "IntPortal",
      url: `${SITE_URL}/`,
      image: `${SITE_URL}/og.png`,
      description: "Unofficial student app that keeps your schedule, grades and deadlines from PUP SIS and eMabini on your phone.",
      applicationCategory: "EducationalApplication",
      operatingSystem: "Android, iOS, macOS, Windows, Linux",
      offers: { "@type": "Offer", price: "0", priceCurrency: "PHP" },
    },
  ]);
</script>

<svelte:head>
  <title>IntPortal: PUP SIS and eMabini on your phone (unofficial)</title>
  <meta name="description" content="Free, unofficial student app. Your schedule, grades and deadlines from PUP SIS and eMabini, on your phone. Works offline. For Android, iPhone and computers." />
  <meta property="og:title" content="IntPortal: your school portal, on your phone" />
  <meta property="og:description" content="Free, unofficial student app. Your schedule, grades and deadlines from PUP SIS and eMabini, on your phone. Works offline." />
  <meta property="og:image" content="{SITE_URL}/og.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <!-- eslint-disable-next-line svelte/no-at-html-tags: our own constant text -->
  {@html `<script type="application/ld+json">${about}<\/script>`}
  <!-- Without scripts the story and the questions are plain text, in order (077, Errors). -->
  <noscript>
    <style>
      .story, .story .stage { height: auto !important; }
      .story .stage { padding: 96px 0 24px; }
      .story .stage .words { position: static !important; width: auto !important; max-width: 640px; margin: 0 auto 72px !important; padding: 0 20px !important; }
      .story .stage::after, .story .phone, .story .behind, .story .front, .story .rail, .ask .tabs, .ask .screen, .soon .hang, .soon .hint { display: none !important; }
      .story article { position: static !important; width: auto !important; max-width: 640px; margin: 0 auto 56px !important; padding: 0 20px !important; opacity: 1 !important; }
      .story article h2, .story article > p:not(.bubble) { color: var(--site-ink) !important; }
    </style>
  </noscript>
</svelte:head>

<!-- Under the headline, but on a small screen, where the phone is, under the rows. -->
{#snippet line()}<p class="line">Your classes, grades and deadlines from PUP SIS and eMabini, on your phone.</p>{/snippet}

<Story intro={lens}>
  <div class="title">
    <h1 id="hero-h"><span>Stop asking</span> <span>the group chat.</span></h1>
    {@render line()}
    <p class="now" aria-hidden="true"><b>11:42</b>Monday, November 16</p>
    {#each ROWS as r (r.ask)}<p class="row" style:--c={r.colour}><span class="ask">{r.ask}</span> <b class="guess"><span>{r.guess}</span></b><span class="seen" aria-hidden="true">{r.seen}</span><b class="fact" aria-hidden="true">{r.fact}</b> <b class="ans">{r.is}</b></p>{/each}
  </div>
  <div class="do">
    {@render line()}
    <a class="gold big get" href={cta.href}>{cta.text}</a>
    <p class="un">Free, in beta, and unofficial. Not made by or affiliated with any school.</p>
  </div>
</Story>

<section id="after-story" class="band" aria-label="What it costs you">
  <ul class="wrap">
    <li>Free.</li>
    <li>No account.</li>
    <li>No ads.</li>
    <li>Works with no signal.</li>
  </ul>
</section>

<section class="wrap memory" aria-labelledby="m-h">
  <div>
    <h2 id="m-h">Two quick reviews. Still there a month later.</h2>
    <p class="lede">IntPortal asks you again on the day a card starts to fade, and leaves it alone until then.</p>
    <a class="gold big" href={cta.href}>{cta.text}</a>
  </div>
  <Memory />
</section>

<Ask />

<section class="wrap data" aria-labelledby="d-h">
  <h2 id="d-h">Stays on your phone</h2>
  <dl>
    {#each facts as f (f.lead)}
      <div>
        <span class="tile" aria-hidden="true"><PixelIcon name={f.icon} size={20} /></span>
        <dt>{f.lead}</dt>
        <dd>{f.more}{#if f.href}{" "}<a href={f.href} rel="noopener">{f.link}</a>{/if}</dd>
      </div>
    {/each}
  </dl>
  <p class="fine">The whole of it is in the <a href="/privacy">privacy policy</a>.</p>
</section>

<section class="wrap maker" aria-labelledby="w-h">
  <h2 id="w-h">Made by one student</h2>
  <div>
    <p class="lede">
      Students check their schedule many times a day, often on weak data, while the portal itself is slow or down. So a student at PUP built an app
      that signs in once and keeps everything on the phone.
    </p>
    <a class="more" href="/about">Who makes it<PixelIcon name="chev" size={12} /></a>
  </div>
</section>

<Card />

<section id="download" data-sound="home" class="wrap dl" aria-labelledby="dl-h">
  <h2 id="dl-h">Get it</h2>
  <Downloads release={data.release} />
  <p class="fine after">
    Installing it for the first time? <a href="/help#install">Install help for every device</a>.
  </p>
  <p class="news">
    <a href="/roadmap">What's being built</a>
    <a href="/changelog">{data.release ? `What's new in ${data.release.version}` : "What's new"}{#if shipped}, {shipped}{/if}</a>
  </p>
</section>

<style>
  /* What to do about the title. The intro sets the title itself (intro/lens/lens.css). */
  .do {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    /* The chat goes on beside it, behind the phone. */
    width: fit-content;
    margin-top: 22px;
  }
  .do .line {
    display: none;
  }
  .big {
    align-self: flex-start;
    min-height: 60px;
    padding-inline: 32px;
    font-size: 1.18rem;
  }
  .un {
    margin-top: 12px;
    max-width: 44ch;
    font-size: 0.95rem;
    color: var(--site-ink-2);
  }
  @media (max-width: 899px), (max-aspect-ratio: 1/1) {
    .do {
      margin-top: 20px;
    }
    .do .line {
      display: block;
      margin-bottom: 14px;
      max-width: 34ch;
      font-size: clamp(1.08rem, 1.5vw, 1.4rem);
      line-height: 1.4;
      color: var(--site-ink-2);
    }
  }

  .band {
    background: var(--maroon-lit, #7a1128);
  }
  .band ul {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px 32px;
    margin-block: 0;
    padding: clamp(26px, 4vw, 44px) 0;
    list-style: none;
    font-family: var(--site-display);
    font-size: clamp(1.4rem, 2.9vw, 2.35rem);
    font-weight: 800;
    letter-spacing: -0.03em;
    color: #fff6dc;
  }

  section h2 {
    font-size: clamp(2rem, 4.6vw, 3.4rem);
    letter-spacing: -0.035em;
  }
  .lede {
    margin-top: 16px;
    max-width: 46ch;
    font-size: 1.2rem;
    line-height: 1.55;
    color: var(--site-ink-2);
  }
  .memory,
  .maker,
  .data {
    margin-top: clamp(88px, 14vh, 150px);
  }
  .more {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    font-family: var(--site-display);
    font-weight: 600;
  }

  .memory {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
    align-items: center;
    gap: clamp(40px, 6vw, 88px);
  }
  .memory .big {
    margin-top: 28px;
  }

  .maker {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
    align-items: start;
    gap: clamp(40px, 6vw, 88px);
  }
  .maker h2 {
    max-width: 9ch;
  }
  .maker .lede {
    margin-top: 6px;
    max-width: 54ch;
  }
  .dl {
    margin-top: clamp(56px, 9vh, 96px);
  }
  .maker .more {
    margin-top: 12px;
  }

  .data h2,
  .dl h2 {
    margin-bottom: 40px;
  }
  dl {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 40px 56px;
    margin: 0;
  }
  dl > div {
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr);
    align-content: start;
    gap: 0 18px;
  }
  dl dt,
  dl dd {
    grid-column: 2;
  }
  .tile {
    grid-row: 1 / span 2;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    background: var(--obsidian);
    color: var(--site-ink);
    clip-path: polygon(0 3px, 3px 3px, 3px 0, calc(100% - 3px) 0, calc(100% - 3px) 3px, 100% 3px, 100% calc(100% - 3px), calc(100% - 3px) calc(100% - 3px), calc(100% - 3px) 100%, 3px 100%, 3px calc(100% - 3px), 0 calc(100% - 3px));
  }
  dt {
    padding-top: 4px;
    margin-bottom: 8px;
    font-family: var(--site-display);
    font-weight: 700;
    font-size: 1.25rem;
  }
  dd {
    margin: 0;
    max-width: 46ch;
    color: var(--site-ink-2);
    line-height: 1.6;
  }
  .data .fine,
  .after {
    margin-top: 32px;
  }

  .news {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 28px;
    margin-top: 8px;
  }
  .news a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }

  @media (max-width: 820px) {
    .band ul {
      display: grid;
      gap: 2px;
    }
    .memory,
    .maker {
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
    }
    .big {
      align-self: stretch;
      width: 100%;
    }
    /* The chat and the phone get what this saves. */
    .get {
      min-height: 54px;
    }
    .un {
      margin-top: 9px;
      font-size: 0.88rem;
    }
    .do {
      width: auto;
    }
    dl {
      grid-template-columns: 1fr;
    }
  }

  /* A phone held sideways: beside the phone, so that they can stay as the page scrolls. */
  @media (max-width: 899px) and (max-height: 480px) {
    .do {
      width: fit-content;
    }
    .do .big {
      width: auto;
    }
  }
</style>
