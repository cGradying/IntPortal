<script lang="ts">
  import "$app_lib/app.css";
  import "../site.css";
  import Nav from "$lib/Nav.svelte";
  import Footer from "$lib/Footer.svelte";
  import { REPO_URL, SITE_URL } from "$lib/releases";
  import { page } from "$app/state";
  import { afterNavigate, beforeNavigate, onNavigate } from "$app/navigation";
  // 060 C22: the two Latin body fonts, fetched with the page instead of after its CSS.
  import montserrat from "@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2?url";
  import sourceSans from "@fontsource-variable/source-sans-3/files/source-sans-3-latin-wght-normal.woff2?url";
  let { children } = $props();

  // 058 C7: offline, a link loads the whole page, so the service worker can
  // answer it from what it saved; an in-app move would need code it may not have.
  beforeNavigate((nav) => {
    if (navigator.onLine || nav.type !== "link" || !nav.to || nav.to.url.origin !== location.origin) return;
    nav.cancel();
    location.href = nav.to.url.href;
  });
  // An in-app move fetches only code, so ask for the page itself too and the
  // worker saves it, once. Skipped on Save-Data and on back and forward.
  afterNavigate((nav) => {
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (nav.type === "enter" || nav.type === "popstate" || !nav.to || saveData || !navigator.serviceWorker?.controller) return;
    const path = nav.to.url.pathname;
    caches.match(path).then((hit) => hit || fetch(path)).catch(() => {});
  });

  // Another page starts where it should, at its top or where the visitor left it. Only links within a page glide there:
  // going back, the home page would fly past from its top (080 C2).
  onNavigate((nav) => {
    if (nav.from?.url.pathname !== nav.to?.url.pathname) document.documentElement.style.scrollBehavior = "auto";
  });
  afterNavigate(() => {
    document.documentElement.style.scrollBehavior = "";
  });

  // 058 C9: cross-fade between pages where the browser can, never under Reduce
  // Motion, and not when it already animated a swipe-back itself.
  onNavigate((nav) => {
    const nv = (window as { navigation?: { hasUAVisualTransition?: boolean } }).navigation;
    if (!document.startViewTransition || nav.from?.url.pathname === nav.to?.url.pathname) return;
    if (nv?.hasUAVisualTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return new Promise((resolve) => {
      document.startViewTransition(async () => {
        resolve();
        await nav.complete;
      });
    });
  });
</script>

<svelte:head>
  <!-- One address per page for search engines, since intportal.pages.dev serves the same site. -->
  {#if !page.error}
    <link rel="canonical" href="{SITE_URL}{page.url.pathname}" />
    <meta property="og:url" content="{SITE_URL}{page.url.pathname}" />
    <meta property="og:site_name" content="IntPortal" />
    <meta property="og:type" content="website" />
  {/if}
  <link rel="preload" href={montserrat} as="font" type="font/woff2" crossorigin="anonymous" />
  <link rel="preload" href={sourceSans} as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

<a class="skip" href="#main">Skip to content</a>
<p class="beta"><span class="tag pixel">Beta</span> <span class="long">IntPortal is still being tested. Expect bugs, and check anything important against your school's own portal.</span><span class="short">Check anything important<i>{" "}yourself</i>.</span> <a href={`${REPO_URL}/issues`} rel="noopener">Report a problem</a></p>
<Nav />
<main id="main">{@render children()}</main>
<Footer />

<style>
  /* Every page says it's a beta, above the menu; it scrolls away with the page. */
  .beta {
    margin: 0;
    padding: 9px var(--site-gutter);
    text-align: center;
    font-size: 0.88rem;
    line-height: 1.4;
    color: var(--site-ink-2);
    background: rgba(245, 178, 39, 0.08);
    box-shadow: inset 0 -1px 0 rgba(245, 178, 39, 0.22);
  }
  .beta .tag {
    display: inline-block;
    margin-right: 6px;
    padding: 1px 7px;
    border-radius: 4px;
    background: var(--gold);
    color: #1b1406;
    font-size: 0.72rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    vertical-align: 1px;
  }
  .beta a {
    color: var(--gold);
    white-space: nowrap;
  }
  .short {
    display: none;
  }
  .short i {
    font-style: normal;
  }
  @media (max-width: 599px) {
    .beta {
      padding: 7px 12px;
      font-size: 0.82rem;
    }
    .long {
      display: none;
    }
    .short {
      display: inline;
    }
  }
  .skip {
    position: absolute;
    left: 12px;
    top: -60px;
    z-index: 20;
    padding: 10px 14px;
    border-radius: var(--radius);
    background: var(--gold);
    color: #1b1406;
    font-weight: 700;
  }
  .skip:focus {
    top: 12px;
  }
  /* One line on the narrowest phones too. */
  @media (max-width: 392px) {
    .short i {
      display: none;
    }
  }
</style>
