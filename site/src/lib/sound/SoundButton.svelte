<script lang="ts">
  // The page's one sound button, in the site's bar (077 C21). Its bars move while the sound is on.
  import { onMount } from "svelte";
  import { settle, sound, toggle } from "./sound.svelte";

  onMount(() => {
    document.addEventListener("visibilitychange", settle);
    return () => {
      document.removeEventListener("visibilitychange", settle);
      // Off the page that has it, it is off.
      void toggle(false);
    };
  });
</script>

<button aria-label="Sound" title={sound.on ? "Turn the sound off" : "Turn the sound on"} aria-pressed={sound.on} onclick={() => toggle()}>
  <svg width="24" height="20" viewBox="0 0 12 10" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">
    <path d="M5 0h1v10h-1v-1h-1v-1h-1v-1h-2v-4h2v-1h1v-1h1z" />
    {#if sound.on}
      <path class="near" d="M8 3h1v4h-1z" />
      <path class="far" d="M9 1h1v1h1v6h-1v1h-1v-1h1v-6h-1z" />
    {:else}
      <path d="M8 3h1v1h-1zM11 3h1v1h-1zM9 4h2v2h-2zM8 6h1v1h-1zM11 6h1v1h-1z" />
    {/if}
  </svg>
</button>

<style>
  button {
    display: grid;
    width: 44px;
    height: 44px;
    place-items: center;
    padding: 0;
    border: 0;
    background: none;
    color: rgba(244, 236, 216, 0.8);
    cursor: pointer;
    transition: color var(--t-quick) var(--ease);
  }
  button:hover {
    color: var(--site-ink);
  }
  button[aria-pressed="true"] {
    color: var(--gold);
  }
  @media (prefers-reduced-motion: no-preference) {
    .near,
    .far {
      animation: hum 1.54s steps(2, jump-none) infinite alternate;
    }
    .far {
      animation-delay: 0.385s;
    }
    @keyframes hum {
      from {
        opacity: 1;
      }
      to {
        opacity: 0.35;
      }
    }
  }
</style>
