<script lang="ts">
  import { onMount } from "svelte";
  import PixelIcon, { type SpriteName } from "$app_lib/PixelIcon.svelte";
  import Lar from "$app_lib/lar/Lar.svelte";
  import Campus from "$lib/Campus.svelte";
  import Downloads from "$lib/Downloads.svelte";
  import Memory from "$lib/Memory.svelte";
  import Still from "$lib/hero/Still.svelte";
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
  const questions = [
    ["q-is-this-official", "Is this official?"],
    ["q-is-my-password-safe", "Is my password safe?"],
    ["q-why-isnt-it-on-the-app-store", "Why isn't it on the App Store?"],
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
</svelte:head>

<section class="hero" aria-labelledby="hero-h">
  <div class="wrap">
    <div class="copy">
      <h1 id="hero-h">Stop asking the group chat.</h1>
      <p class="line">Your classes, grades and deadlines from PUP SIS and eMabini, on your phone.</p>
      <a class="gold big" href={cta.href}>{cta.text}</a>
      <p class="un">Free, in beta, and unofficial. Not made by or affiliated with any school.</p>
    </div>
    <div class="phones">
      <div class="gate"><Still /></div>
      <div class="device back"><img src="/media/game.webp" alt="A card in the study game, with LAR cheering in Taglish" width="450" height="1000" /></div>
      <div class="device front"><img src="/media/due.webp" alt="Today: the campus, 18 minutes left in class, and three things due" width="450" height="1000" fetchpriority="high" /></div>
    </div>
  </div>
</section>

<section class="band" aria-label="What it costs you">
  <ul class="wrap">
    <li>Free.</li>
    <li>No account.</li>
    <li>No ads.</li>
    <li>Works with no signal.</li>
  </ul>
</section>

<section class="wrap rows" aria-labelledby="rows-h">
  <h2 id="rows-h">Everything SIS has, and the parts it never had</h2>

  <article>
    <div class="panel blue"><div class="device low"><img src="/media/schedule.webp" alt="Monday's classes, with 1h 30m free between two of them" loading="lazy" width="450" height="1000" /></div></div>
    <div class="text">
      <h3>See your free hours.</h3>
      <p>The time between classes shows up as time you can use.</p>
    </div>
  </article>

  <article>
    <div class="panel coral">
      <div class="chat">
        <p class="bubble"><b>Class rep</b>Guys, reminders:<br />COMP 20073 Problem Set 2 due Thursday<br />GEED 10053 PETA 1 due Nov 20</p>
        <ul class="due">
          <li><i aria-hidden="true"></i><span><b>Problem Set 2</b>Thu · COMP 20073</span></li>
          <li><i aria-hidden="true"></i><span><b>PETA 1</b>Fri · GEED 10053</span></li>
        </ul>
      </div>
    </div>
    <div class="text">
      <h3>Paste the chat. Get the deadlines.</h3>
      <p>Dates in a message become a list, next to what's due on eMabini.</p>
    </div>
  </article>

  <article>
    <div class="panel violet"><div class="device"><img src="/media/game.webp" alt="A Data Structures card: Big-O of merge sort" loading="lazy" width="450" height="1000" /></div></div>
    <div class="text">
      <h3>Study like it's a game.</h3>
      <p>Right answers in a row multiply your score. Cards come back just before you'd forget them.</p>
    </div>
  </article>

  <article>
    <div class="panel green"><div class="device small"><img src="/media/grades.webp" alt="Grades: a GPA of 1.28, its trend, and a target to set" loading="lazy" width="450" height="1000" /></div></div>
    <div class="text">
      <h3>Know the grade you need.</h3>
      <p>Set a target, and see what the rest of the term has to be.</p>
    </div>
  </article>

  <div class="again">
    <a class="gold big" href={cta.href}>{cta.text}</a>
    <a class="more" href="/features">Every feature<PixelIcon name="chev" size={12} /></a>
  </div>
</section>

<section class="wrap memory" aria-labelledby="m-h">
  <div>
    <h2 id="m-h">Two quick reviews. Still there a month later.</h2>
    <p class="lede">IntPortal asks you again on the day a card starts to fade, and leaves it alone until then.</p>
    <a class="gold big" href={cta.href}>{cta.text}</a>
  </div>
  <Memory />
</section>

<section class="wrap maker" aria-labelledby="w-h">
  <div class="lar"><Lar size={9} gesture="wave" label="LAR, the Lakbay-Aral Robot, waving" /></div>
  <div>
    <h2 id="w-h">Made by one student</h2>
    <p class="lede">
      Students check their schedule many times a day, often on weak data, while the portal itself is slow or down. So a student at PUP built an app
      that signs in once and keeps everything on the phone.
    </p>
    <a class="more" href="/about">Who makes it<PixelIcon name="chev" size={12} /></a>
  </div>
</section>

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

<section id="download" class="dl" aria-labelledby="dl-h">
  <Campus />
  <div class="wrap">
    <h2 id="dl-h">Get it</h2>
    <Downloads release={data.release} />
    <p class="fine after">Installing it for the first time? <a href="/help#install">Install help for every device</a>.</p>
  </div>
</section>

<section class="wrap ask" aria-labelledby="q-h">
  <h2 id="q-h">Questions?</h2>
  <ul>
    {#each questions as [id, q] (id)}<li><a href="/help#{id}">{q}<PixelIcon name="chev" size={12} /></a></li>{/each}
  </ul>
  <p>
    <a href="/help#questions">All questions</a>
    <a href="/roadmap">What's being built</a>
    <a href="/changelog">{data.release ? `What's new in ${data.release.version}` : "What's new"}{#if shipped}, {shipped}{/if}</a>
  </p>
</section>

<style>
  .hero {
    position: relative;
    margin-top: -64px;
    padding-top: 64px;
    overflow: hidden;
    background:
      radial-gradient(ellipse 55% 60% at 30% 55%, rgba(148, 28, 48, 0.34), transparent 70%),
      radial-gradient(rgba(245, 178, 39, 0.09) 1px, transparent 1.5px) 0 0 / 15px 15px,
      var(--void);
  }
  .hero .wrap {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: center;
    gap: clamp(32px, 5vw, 72px);
    min-height: min(760px, calc(100svh - 64px));
  }
  .copy {
    grid-column: 2;
  }
  h1 {
    font-size: clamp(2.9rem, 4.8vw, 4.3rem);
    font-weight: 800;
    letter-spacing: -0.045em;
    line-height: 0.98;
  }
  .line {
    margin: 20px 0 30px;
    max-width: 30ch;
    font-size: clamp(1.15rem, 1.7vw, 1.45rem);
    line-height: 1.4;
    color: var(--site-ink-2);
  }
  .big {
    min-height: 60px;
    padding-inline: 32px;
    font-size: 1.18rem;
  }
  .un {
    margin-top: 18px;
    max-width: 40ch;
    color: var(--site-ink-2);
  }

  /* A phone, drawn from its screen. */
  .device {
    aspect-ratio: 9 / 20;
    padding: 2.6%;
    border-radius: 13% / 6%;
    background: #050307;
    box-shadow: inset 0 0 0 1.5px rgba(244, 236, 216, 0.2);
  }
  .device img {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 11.5% / 5.1%;
    object-fit: cover;
  }
  .phones {
    grid-area: 1 / 1;
    position: relative;
    height: clamp(540px, 76svh, 700px);
    perspective: 1500px;
  }
  .gate {
    position: absolute;
    inset: 50% auto auto 50%;
    height: 112%;
    aspect-ratio: 12 / 16;
    translate: -50% -50%;
  }
  .phones .device {
    position: absolute;
    height: 84%;
    width: auto;
    transform: rotateY(var(--ry)) rotateX(7deg) rotateZ(var(--rz));
    /* The phone's edge, stacked one pixel at a time so it reads as thickness. */
    box-shadow:
      inset 0 0 0 1.5px rgba(244, 236, 216, 0.22),
      var(--e) 1px 0 #3a2446,
      calc(var(--e) * 3) 2px 0 #2a1a34,
      calc(var(--e) * 6) 3px 0 #1c1124,
      calc(var(--e) * 14) 40px 70px rgba(0, 0, 0, 0.65);
    animation: rise 700ms var(--ease) both;
  }
  .phones .back {
    --ry: 24deg;
    --rz: 5deg;
    --e: -1.5px;
    right: 2%;
    top: 3%;
    animation-delay: 90ms;
  }
  .phones .front {
    --ry: 20deg;
    --rz: -7deg;
    --e: -1.5px;
    left: 4%;
    bottom: 1%;
  }
  @keyframes rise {
    from {
      translate: 0 64px;
      opacity: 0;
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
  .rows,
  .memory,
  .maker,
  .data,
  .dl,
  .ask {
    margin-top: clamp(88px, 14vh, 150px);
  }
  .rows > h2 {
    max-width: 17ch;
    margin-bottom: clamp(36px, 6vw, 64px);
  }
  article {
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
    align-items: center;
    gap: clamp(32px, 6vw, 88px);
  }
  article + article {
    margin-top: clamp(40px, 6vw, 72px);
  }
  article:nth-of-type(even) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
  }
  article:nth-of-type(even) .panel {
    order: 1;
  }
  h3 {
    font-size: clamp(1.9rem, 3.6vw, 2.9rem);
    font-weight: 800;
    letter-spacing: -0.035em;
  }
  .text p {
    margin-top: 14px;
    max-width: 32ch;
    font-size: clamp(1.12rem, 1.5vw, 1.3rem);
    line-height: 1.5;
    color: var(--site-ink-2);
  }
  /* A subject's colour with the ground's dots in it, and the app's stepped corner. */
  .panel {
    --s: 6px;
    display: grid;
    grid-template-rows: 100%;
    justify-items: center;
    height: clamp(380px, 40vw, 520px);
    overflow: hidden;
    background: radial-gradient(rgba(23, 11, 26, 0.2) 1.5px, transparent 2px) 0 0 / 15px 15px var(--c);
    clip-path: polygon(0 calc(2 * var(--s)), var(--s) calc(2 * var(--s)), var(--s) var(--s), calc(2 * var(--s)) var(--s), calc(2 * var(--s)) 0, calc(100% - 2 * var(--s)) 0, calc(100% - 2 * var(--s)) var(--s), calc(100% - var(--s)) var(--s), calc(100% - var(--s)) calc(2 * var(--s)), 100% calc(2 * var(--s)), 100% calc(100% - 2 * var(--s)), calc(100% - var(--s)) calc(100% - 2 * var(--s)), calc(100% - var(--s)) calc(100% - var(--s)), calc(100% - 2 * var(--s)) calc(100% - var(--s)), calc(100% - 2 * var(--s)) 100%, calc(2 * var(--s)) 100%, calc(2 * var(--s)) calc(100% - var(--s)), var(--s) calc(100% - var(--s)), var(--s) calc(100% - 2 * var(--s)), 0 calc(100% - 2 * var(--s)));
  }
  .blue {
    --c: #7ea3e0;
  }
  .coral {
    --c: #e8866f;
  }
  .violet {
    --c: #b58ad0;
  }
  .green {
    --c: #5fbf9c;
  }
  .panel .device {
    width: min(350px, 74%);
    height: max-content;
    margin-top: 44px;
  }
  .panel .small {
    width: min(310px, 74%);
    margin-top: 32px;
  }
  /* Cut off by the panel's top edge instead: this screen's point is lower down. */
  .panel .low {
    align-self: end;
    margin: 0 0 44px;
  }
  .chat {
    align-self: center;
    width: min(400px, 86%);
    font-size: 1.06rem;
    line-height: 1.45;
  }
  .bubble {
    margin-right: 28px;
    padding: 14px 18px;
    border-radius: 20px 20px 20px 5px;
    background: #fff6dc;
    color: #1b1406;
  }
  .chat b {
    display: block;
    font-weight: 700;
  }
  .bubble b {
    font-size: 0.92rem;
    color: #7a1128;
  }
  .due {
    margin: 18px 0 0 28px;
    padding: 6px 18px;
    border-radius: 14px;
    background: #170b1a;
    list-style: none;
  }
  .due li {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 0;
    color: rgba(244, 236, 216, 0.78);
  }
  .due li + li {
    box-shadow: inset 0 1px 0 var(--site-line);
  }
  .due b {
    color: var(--site-ink);
    font-size: 1.14rem;
  }
  .due i {
    flex: none;
    width: 20px;
    height: 20px;
    border: 2px solid rgba(244, 236, 216, 0.5);
    border-radius: 4px;
  }
  .again {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 12px 28px;
    margin-top: clamp(48px, 7vw, 80px);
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
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: clamp(32px, 7vw, 96px);
  }
  .maker .lede {
    max-width: 54ch;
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
  .dl .wrap {
    padding-top: clamp(40px, 6vw, 72px);
  }

  .ask ul {
    margin: 18px 0 0;
    padding: 0;
    list-style: none;
  }
  .ask li a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 56px;
    box-shadow: inset 0 -1px 0 var(--site-line);
    font-size: 1.12rem;
    font-weight: 600;
    text-decoration: none;
  }
  .ask p {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 28px;
    margin-top: 18px;
  }
  .ask p a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }

  @media (max-width: 820px) {
    .hero .wrap {
      display: block;
      min-height: 0;
      padding-top: 36px;
    }
    h1 {
      font-size: min(12vw, 4.3rem);
    }
    .line {
      margin: 14px 0 22px;
    }
    .phones {
      height: 118vw;
      max-height: 620px;
      margin-top: 44px;
    }
    .phones .device {
      height: 100%;
    }
    .phones .front {
      left: 0;
      bottom: -16%;
    }
    .phones .back {
      right: 0;
      top: 4%;
    }
    .band ul {
      display: grid;
      gap: 2px;
    }
    article,
    article:nth-of-type(even),
    .memory,
    .maker {
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
    }
    article:nth-of-type(even) .panel {
      order: 0;
    }
    article + article {
      margin-top: 56px;
    }
    .panel {
      --s: 4px;
      height: 400px;
    }
    .panel .device {
      margin-top: 32px;
    }
    .big {
      width: 100%;
    }
    dl {
      grid-template-columns: 1fr;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .phones .device {
      animation: none;
    }
  }
</style>
