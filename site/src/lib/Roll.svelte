<script lang="ts">
  // A number whose digits roll to the next one. Digits are matched from the right, so units stay put.
  let { text }: { text: string } = $props();
  const chars = $derived([...text]);
</script>

<span class="sr">{text}</span><span class="roll" aria-hidden="true"
  >{#each chars as c, i (chars.length - i)}{#if c >= "0" && c <= "9"}<span class="d"><i class="room">0</i><span style:--n={c}>{#each { length: 10 } as _, n (n)}<i>{n}</i>{/each}</span></span>{:else}<span>{c}</span>{/if}{/each}</span>

<style>
  .roll {
    display: inline-block;
    white-space: pre;
    font-variant-numeric: tabular-nums;
  }
  .d {
    position: relative;
    display: inline-block;
    clip-path: inset(0 -0.05em);
  }
  .d span {
    position: absolute;
    inset: 0 0 auto;
    translate: 0 calc(var(--n) * -10%);
    transition: translate 420ms cubic-bezier(0.16, 1, 0.3, 1);
  }
  .room {
    visibility: hidden;
  }
  i {
    display: block;
    font-style: normal;
  }
  @media (prefers-reduced-motion: reduce) {
    .d span {
      transition: none;
    }
  }
</style>
