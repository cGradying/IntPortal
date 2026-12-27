<script lang="ts">
  // The group chat, on the stage.
  import { SLOTS } from "./wall";
</script>

<div class="wall">{#each SLOTS as { q }, i (i)}<p class="q"><span class="it">{q}</span></p>{/each}</div>
