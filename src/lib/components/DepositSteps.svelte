<script lang="ts">
  import Icon from './Icon.svelte';
  /** Les trois temps du paiement par dépôt. `done` = étapes terminées ; la suivante est « en cours » sauf si `waiting` (attente de l'équipe). */
  let { done, waiting = false }: { done: 0 | 1 | 2; waiting?: boolean } = $props();
  const labels = ['Envoyer', 'Preuve', 'Billets'];
</script>

<ol class="steps" aria-label="Progression du paiement">
  {#each labels as l, i}
    {@const k = i + 1}
    {#if i > 0}<li class="ln" class:on={k <= done} aria-hidden="true"></li>{/if}
    <li class="st" class:done={k <= done} class:now={k === done + 1 && !(waiting && k === 3)} aria-current={k === done + 1 && !(waiting && k === 3) ? 'step' : undefined}>
      <span class="dot">{#if k <= done}<Icon name="chk" />{:else}{k}{/if}</span>{l}
    </li>
  {/each}
</ol>

<style>
  .steps { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; gap: 0; }
  .st { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: var(--mut); white-space: nowrap; }
  .st.now, .st.done { color: var(--ink); }
  .dot { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; border: 1.5px solid var(--line); font-size: 12px; box-sizing: border-box; flex: none; }
  .dot :global(svg) { width: 14px; height: 14px; stroke-width: 3; }
  .now .dot { background: var(--acc); border-color: var(--acc); color: #fff; }
  .done .dot { background: var(--ok); border-color: var(--ok); color: #fff; }
  .ln { flex: 1; height: 2px; background: var(--line); margin: 0 8px; min-width: 12px; }
  .ln.on { background: var(--ok); }
</style>
