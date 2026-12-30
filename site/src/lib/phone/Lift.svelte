<script lang="ts">
  // Spec 080 C8: one part of a screen on its way out of it, or back in. At rest it lies exactly where the app has
  // it, and hands.ts says how far off it is (--e): --up and --z are where to, in 1% of the screen's width (story/pieces.css).
  import type { Snippet } from "svelte";
  import { browser } from "$app/environment";
  import { part, type ScreenId } from "./screens";

  let { screen, id, style = "", on = [], children }: { screen: ScreenId; id: string; style?: string; /** What lies on this part and goes with it. */ on?: string[]; children?: Snippet } = $props();
  const p = $derived(part(screen, id));
</script>

<!-- Not in the page as it is sent: until it runs nothing is off the screen. -->
{#if browser}
  <div class="m lift rec" data-lift={id} style="left:{p.x}px;top:{p.y}px;width:{p.w}px;height:{p.h}px;{style}">
    <i class="shade"></i>
    {@html p.html}
    {#each on.map((n) => part(screen, n)) as o (o.id)}<div class="on" data-lift={o.id} style="left:{o.x - p.x}px;top:{o.y - p.y}px;width:{o.w}px;height:{o.h}px">{@html o.html}</div>{/each}
    {@render children?.()}
  </div>
{/if}
