<script lang="ts">
  // The same wall as the phone sees it: every question already answered. Under it is the phone's own first screen, dark
  // until the answers land on it.
  import PixelIcon from "$app_lib/PixelIcon.svelte";
  import { CHAT } from "../chat";
  import { SLOTS } from "./wall";
</script>

<canvas class="dark"></canvas>
<div class="sheet">
  {#each SLOTS as { ask }, i (i)}
    {@const c = CHAT[ask]}
    <p class="a" style:background={c.colour}><PixelIcon name={c.icon} size={24} accent="#fff6dc" /><b>{c.a}</b><span>{c.more}</span></p>
  {/each}
</div>
