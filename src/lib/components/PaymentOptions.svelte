<script lang="ts">
  import type { Schemas } from '$lib/api/client';
  import { formatFcfa } from '$lib/format';
  import CopyButton from './CopyButton.svelte';

  /** Un réseau à la fois : sélecteur MTN / Moov / Celtiis, puis une seule carte (numéro, titulaire, montant à envoyer). */
  let { options, value = $bindable('') }: { options: Schemas['PaymentOption'][]; value?: string } = $props();
  const NAMES: Record<string, string> = { MTN: 'MTN', MOOV: 'Moov', CELTIIS: 'Celtiis' };
  const cur = $derived(options.find((o) => o.network === value) ?? options[0]);
</script>

{#if options.length > 1}
  <div class="seg" role="group" aria-label="Réseau Mobile Money">
    {#each options as o (o.network)}
      <button type="button" aria-pressed={o.network === cur?.network} onclick={() => (value = o.network)}>{NAMES[o.network] ?? o.label}</button>
    {/each}
  </div>
{/if}

{#if cur}
  <article class="opt" aria-label={cur.label} aria-live="polite">
    <h3>{cur.label}</h3>
    <div class="row">
      <div><small>Numéro</small><b class="v">{cur.number}</b></div>
      <CopyButton value={cur.number} label="Copier" what="le numéro {cur.label}" />
    </div>
    <div class="row"><div><small>Titulaire</small><span class="v t">{cur.accountName}</span></div></div>
    <div class="row amt">
      <div>
        <small>Montant à envoyer</small>
        <b class="a">{formatFcfa(cur.amountToSendXof)}</b>
        {#if cur.feeXof > 0}<span class="fee">dont {formatFcfa(cur.feeXof)} de frais de retrait</span>{/if}
      </div>
      <CopyButton value={String(cur.amountToSendXof)} label="Copier" what="le montant à envoyer par {cur.label}" />
    </div>
  </article>
{/if}

<style>
  .seg { display: flex; gap: 6px; padding: 4px; border-radius: 14px; background: var(--soft); }
  .seg button { flex: 1; min-height: 44px; border: 0; border-radius: 11px; background: transparent; color: var(--mut); font: 700 14.5px var(--font); cursor: pointer; }
  .seg button[aria-pressed='true'] { background: var(--ink); color: var(--bg); }
  .seg button:focus-visible { outline: 3px solid var(--acc); outline-offset: 2px; }
  .opt { border: 1px solid var(--line); border-radius: 18px; padding: 18px; display: grid; gap: 12px; background: var(--bg); }
  h3 { margin: 0; font-size: 15px; color: var(--mut); font-weight: 700; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .row > div { min-width: 0; }
  small { display: block; color: var(--mut); font-size: 13px; }
  .v { display: block; font-size: 20px; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
  .v.t { font-size: 15px; font-weight: 700; }
  .amt { border-top: 1px dashed var(--line); padding-top: 14px; }
  .a { display: block; font-size: 32px; letter-spacing: -0.02em; line-height: 1.15; }
  .fee { display: block; color: var(--mut); font-size: 13.5px; margin-top: 2px; }
</style>
