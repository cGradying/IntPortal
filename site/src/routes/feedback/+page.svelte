<script lang="ts">
  // Spec 074: feedback without a GitHub account. The app opens it as /feedback?v=0.7.0&on=ios.
  import { onMount, tick } from "svelte";
  import { REPO_URL, SITE_URL } from "$lib/releases";

  const KINDS = [
    { id: "problem", name: "Something's wrong", ask: "What happened?", hint: "What you tapped, and what you saw instead." },
    { id: "idea", name: "An idea", ask: "What would help?", hint: "What you're trying to do, more than how it should look." },
    { id: "praise", name: "I like this", ask: "What do you like?", hint: "So it stays." },
  ] as const;
  const PLATFORMS: Record<string, string> = { android: "Android", ios: "iPhone", mac: "Mac", windows: "Windows", linux: "Linux", web: "the web" };
  const MAX = 2000;

  let kind = $state<(typeof KINDS)[number]["id"]>("problem");
  let message = $state("");
  let contact = $state("");
  let website = $state("");
  let version = $state("");
  let platform = $state("");
  let sending = $state(false);
  let sent = $state(false);
  let problem = $state("");
  let done = $state<HTMLElement>();
  const now = $derived(KINDS.find((k) => k.id === kind)!);

  onMount(() => {
    const q = new URLSearchParams(location.search);
    const v = q.get("v") ?? "";
    if (/^\d{1,3}(\.\d{1,3}){2}$/.test(v)) version = v;
    const on = q.get("on") ?? "";
    if (Object.hasOwn(PLATFORMS, on)) platform = on;
  });

  async function send(e: SubmitEvent) {
    e.preventDefault();
    if (sending) return;
    problem = message.trim().length < 3 ? "empty" : "";
    if (problem) return;
    sending = true;
    try {
      const r = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, message, contact, website, version, platform }),
      });
      // A host without the endpoint may answer with a page, so read the answer, not only the status.
      if (r.ok && (await r.json()).ok === true) {
        sent = true;
        await tick();
        done?.focus();
      } else problem = r.status === 429 ? "busy" : "failed";
    } catch {
      problem = navigator.onLine ? "failed" : "offline";
    } finally {
      sending = false;
    }
  }

  function again() {
    message = "";
    sent = false;
  }
</script>

<svelte:head>
  <title>Send feedback · IntPortal</title>
  <!-- Not linked or listed until its database is connected (074 C8). -->
  <meta name="robots" content="noindex" />
  <meta name="description" content="Tell the person who makes IntPortal what's wrong, what's missing or what you like. No account needed." />
  <meta property="og:title" content="Send feedback · IntPortal" />
  <meta property="og:image" content="{SITE_URL}/og.png" />
</svelte:head>

<div class="wrap">
  <header class="page-head">
    <h1>Send feedback</h1>
    <p class="lede">Something broken, something missing, something you like. It goes to the person who makes IntPortal, and you don't need an account.</p>
  </header>

  {#if sent}
    <div class="done" bind:this={done} tabindex="-1" role="status">
      <h2>Got it. Salamat!</h2>
      <p>{contact.trim() ? "There's a way to reply if it needs one." : "You didn't leave a way to reply, and that's fine."}</p>
      <button class="ghost" onclick={again}>Send another</button>
    </div>
  {:else}
    <form onsubmit={send}>
      <fieldset>
        <legend>What is it?</legend>
        <div class="kinds">
          {#each KINDS as k (k.id)}
            <label class:on={kind === k.id}><input type="radio" name="kind" value={k.id} bind:group={kind} />{k.name}</label>
          {/each}
        </div>
      </fieldset>

      <div class="field">
        <label for="message">{now.ask}</label>
        <p class="fine" id="message-hint">{now.hint} Leave out your password and student number.</p>
        <textarea id="message" bind:value={message} required minlength="3" maxlength={MAX} rows="7" aria-describedby="message-hint"></textarea>
        {#if message.length > MAX - 200}<p class="fine num" aria-live="polite">{MAX - message.length} characters left</p>{/if}
      </div>

      <div class="field">
        <label for="contact">Where to reply <span class="fine">optional</span></label>
        <p class="fine" id="contact-hint">An email or a username. Leave it empty to stay anonymous.</p>
        <input id="contact" type="text" bind:value={contact} maxlength="100" autocomplete="email" autocapitalize="none" spellcheck="false" aria-describedby="contact-hint" />
      </div>

      <!-- Only a bot fills this in. -->
      <div class="trap" aria-hidden="true"><label>Website <input type="text" bind:value={website} tabindex="-1" autocomplete="off" /></label></div>

      <div class="go">
        <button class="gold" type="submit" disabled={sending}>{sending ? "Sending…" : "Send"}</button>
        <p class="fine">
          {#if version || platform}Sent with it: IntPortal{version ? ` ${version}` : ""}{platform ? ` on ${PLATFORMS[platform]}` : ""}.{" "}{/if}Only what's on this page is kept, for a year at most.
        </p>
      </div>

      <div role="alert">
        {#if problem === "empty"}<p class="problem">Write a few words first.</p>
        {:else if problem === "offline"}<p class="problem">You're offline. Your words are still here, so send again when you're back.</p>
        {:else if problem === "busy"}<p class="problem">A lot of messages came in just now. Your words are still here. Try again in an hour.</p>
        {:else if problem}<p class="problem">It didn't send. Your words are still here. Try again, or <a href="{REPO_URL}/issues" rel="noopener">report it on GitHub</a>.</p>{/if}
      </div>
    </form>
  {/if}
  <noscript><p class="problem">This form needs JavaScript. You can <a href="{REPO_URL}/issues" rel="noopener">report it on GitHub</a> instead.</p></noscript>
</div>

<style>
  form,
  .done {
    max-width: 620px;
    margin-top: 40px;
  }
  form {
    display: grid;
    gap: 32px;
  }
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend,
  .field > label {
    display: block;
    padding: 0;
    font-family: var(--site-display);
    font-weight: 700;
    font-size: 1.06rem;
  }
  .field .fine {
    margin-top: 2px;
  }
  label .fine {
    margin-left: 4px;
    font-family: var(--site-body);
    font-weight: 400;
  }
  .kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 12px;
  }
  .kinds label {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    padding: 0 18px;
    border-radius: var(--radius);
    color: var(--site-ink-2);
    font-family: var(--site-display);
    font-weight: 600;
    cursor: pointer;
    box-shadow: inset 0 0 0 1px rgba(244, 236, 216, 0.34);
    transition: background var(--t-quick) var(--ease), color var(--t-quick) var(--ease);
  }
  .kinds label:hover {
    color: var(--site-ink);
    background: rgba(244, 236, 216, 0.06);
  }
  .kinds label.on {
    color: var(--gold);
    background: var(--gold-soft);
    box-shadow: inset 0 0 0 2px var(--gold);
  }
  .kinds label:focus-within:has(:focus-visible) {
    outline: 2px solid var(--gold);
    outline-offset: 3px;
  }
  .kinds input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  textarea,
  .field input {
    display: block;
    width: 100%;
    box-sizing: border-box;
    margin-top: 12px;
    padding: 13px 16px;
    border: 0;
    border-radius: var(--radius);
    background: var(--card);
    color: var(--site-ink);
    font: 400 1.06rem/1.5 var(--site-body);
    box-shadow: inset 0 0 0 1px rgba(244, 236, 216, 0.34);
  }
  textarea {
    min-height: 170px;
    resize: vertical;
  }
  .field input {
    height: 52px;
  }
  textarea:focus,
  .field input:focus {
    outline: none;
    box-shadow: inset 0 0 0 2px var(--gold);
  }
  .trap {
    position: absolute;
    left: -9999px;
  }
  .go {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px 20px;
  }
  .go .fine {
    flex: 1 1 260px;
  }
  .gold:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .problem {
    line-height: 1.5;
    color: var(--site-ink);
  }
  .done {
    display: grid;
    justify-items: start;
    gap: 12px;
    outline: none;
  }
  .done p {
    color: var(--site-ink-2);
  }
  .done .ghost {
    margin-top: 12px;
  }
</style>
