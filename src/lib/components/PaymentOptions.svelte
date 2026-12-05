<script lang="ts">
  import type { Schemas } from '$lib/api/client';
  import { formatFcfa } from '$lib/format';
  import CopyButton from './CopyButton.svelte';

  /** Une carte par réseau : où déposer (numéro de l'organisation) et combien envoyer (prix + frais de retrait). */
  let { options }: { options: Schemas['PaymentOption'][] } = $props();
</script>

<div class="opts">
  {#each options as o (o.network)}
    <article class="opt" aria-label={o.label}>
      <h3>{o.label}</h3>
      <div class="row">
        <div><small>Numéro</small><b class="v">{o.number}</b></div>
        <CopyButton value={o.number} label="Copier" what="le numéro {o.label}" />
      </div>
      <div class="row">
        <div><small>Nom du titulaire</small><span class="v">{o.accountName}</span></div>
      </div>
      <div class="row amt">
        <div>
          <small>Montant à envoyer</small>
          <b class="a">{formatFcfa(o.amountToSendXof)}</b>
          {#if o.feeXof > 0}<span class="fee">dont {formatFcfa(o.feeXof)} de frais de retrait</span>{/if}
        </div>
        <CopyButton value={String(o.amountToSendXof)} label="Copier" what="le montant à envoyer par {o.label}" />
      </div>
    </article>
  {/each}
</div>

<style>
  .opts { display: grid; gap: 14px; }
  .opt { border: 1px solid var(--line); border-radius: 16px; padding: 16px; display: grid; gap: 12px; background: var(--bg); }
  h3 { margin: 0; font-size: 17px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .row > div { min-width: 0; }
  small { display: block; color: var(--mut); font-size: 13px; }
  .v { display: block; font-size: 17px; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
  .amt { border-top: 1px dashed var(--line); padding-top: 12px; }
  .a { display: block; font-size: 26px; letter-spacing: -0.02em; line-height: 1.2; }
  .fee { display: block; color: var(--mut); font-size: 13.5px; margin-top: 2px; }
</style>
