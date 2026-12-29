<script lang="ts">
  // Spec 080 C7: one screen of the app as it is, in text and drawings, as wide as `--zoom` makes it. --y is how
  // far it is scrolled, in the app's px; its bars stay. A chapter takes parts out of it with hands.ts, and
  // Lift.svelte shows them at the same place.
  import { onMount } from "svelte";
  import { SCREENS, type Part, type ScreenId } from "./screens";

  let { id, alt, eager = false }: { id: ScreenId; alt: string; /** In the page itself, not only once it runs. */ eager?: boolean } = $props();
  let here = $state(false);
  onMount(() => void (here = true));
  const parts = $derived(SCREENS[id]);
  const fixed = (name: string) => parts.find((p) => p.id === name)!;
</script>

{#snippet one(p: Part)}
  <div class="part" class:spare={p.spare} data-part={p.id} style="left:{p.x}px;top:{p.y}px;width:{p.w}px;height:{p.h}px">{@html p.html}</div>
{/snippet}

<div class="rec screenful" role="img" aria-label={alt}>
  <!-- Its description says it all; the words in it are part of the picture. -->
  <div class="inside" aria-hidden="true">
  {#if eager || here}
    {@render one(fixed("ground"))}
    <div class="view"><div class="roll">{#each parts as p (p.id)}{#if !p.fixed}{@render one(p)}{/if}{/each}</div></div>
    {#each ["tabs", "fade", "now", "status", "home"] as name (name)}{@render one(fixed(name))}{/each}
  {/if}
  </div>
</div>

<style>
  .screenful {
    position: absolute;
    left: 0;
    top: 0;
    width: 390px;
    height: 892px;
    overflow: hidden;
    zoom: var(--zoom, 1);
    background: #0b0710;
    text-align: left;
    -webkit-font-smoothing: antialiased;
    user-select: none;
    -webkit-user-select: none;
  }
  .part {
    position: absolute;
    /* A chapter makes room on the page. */
    transform: translateY(calc(1px * var(--dy, 0)));
    opacity: var(--seen, 1);
    transition: --seen 160ms;
  }
  @property --seen {
    syntax: "<number>";
    inherits: false;
    initial-value: 1;
  }
  .inside {
    display: contents;
  }
  .screenful :global(b) {
    transition: opacity 160ms;
  }
  .spare {
    visibility: hidden;
  }
  /* The page ends behind the bar of the class that is on, so no slice of a row shows under it. */
  .view {
    position: absolute;
    inset: 0 0 125px;
    overflow: hidden;
  }
  .roll {
    position: absolute;
    inset: 0;
    transform: translateY(calc(-1px * var(--y, 0)));
  }
</style>
