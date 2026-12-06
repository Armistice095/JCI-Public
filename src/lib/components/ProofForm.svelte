<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { env } from '$env/dynamic/public';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import Icon from './Icon.svelte';
  import { createApi, unwrap, ApiError, type Schemas } from '$lib/api/client';
  import { compressImage, ImageError, PROOF_TYPES } from '$lib/image';

  type Network = Schemas['MomoNetwork'];
  interface Props {
    reference: string;
    token: string;
    /** Réseaux proposés par la commande ; vide (commande expirée…) → les trois réseaux. */
    options: Schemas['PaymentOption'][];
    /** Réseau affiché sur l'écran précédent : repris ici (modifiable). */
    initialNetwork?: Network | '';
    onsent: () => void;
    onnotfound: () => void;
    /** Un 409 INVALID_STATE : la commande a changé d'état, la page doit se rafraîchir. */
    onstale: () => void;
    onclose: () => void;
  }
  let { reference, token, options, initialNetwork = '', onsent, onnotfound, onstale, onclose }: Props = $props();
  const api = createApi(env.PUBLIC_API_URL ?? '');

  const NAMES: Record<Network, string> = { MTN: 'MTN', MOOV: 'Moov', CELTIIS: 'Celtiis' };
  const choices = $derived(
    options.length
      ? options.map((o) => ({ network: o.network, label: o.label }))
      : (['MTN', 'MOOV', 'CELTIIS'] as Network[]).map((n) => ({ network: n, label: NAMES[n] }))
  );

  let network = $state<Network | ''>('');
  let payerPhone = $state('');
  let smsText = $state('');
  let proof = $state<Blob | null>(null);
  let previewUrl = $state<string | null>(null);
  let compressing = $state(false);
  let busy = $state(false);
  let errors = $state<Record<string, string>>({});
  let general = $state('');
  let root: HTMLFormElement | undefined = $state();

  // Un seul réseau possible : inutile de le faire choisir.
  $effect(() => {
    if (network) return;
    const first = choices.find((c) => c.network === initialNetwork)?.network ?? (choices.length === 1 ? choices[0].network : '');
    if (first) { network = first; prefilled = first === initialNetwork; }
  });
  /** Réseau repris de l'écran précédent : affiché en résumé (« Changer »). Sinon les boutons restent visibles. */
  let prefilled = $state(false);
  let editNet = $state(false);
  let smsOpen = $state(false);
  let dlg: HTMLDialogElement | undefined = $state();
  const netLabel = $derived(choices.find((c) => c.network === network)?.label ?? '');
  const sizeKo = $derived(proof ? Math.max(1, Math.round(proof.size / 1024)) : 0);

  const hasProofOrText = $derived(!!proof || smsText.trim().length > 0);
  const canSend = $derived(hasProofOrText && !busy && !compressing);

  onMount(() => {
    dlg?.showModal();
    document.documentElement.style.overflow = 'hidden'; // la page derrière ne défile pas
  });
  onDestroy(() => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    document.documentElement.style.overflow = '';
  });
  const closeSheet = () => { if (!busy) dlg?.close(); };

  function dropPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    proof = null;
  }

  async function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // permet de rechoisir le même fichier après l'avoir retiré
    if (!file) return;
    errors = { ...errors, proof: '' };
    compressing = true;
    try {
      const blob = await compressImage(file);
      dropPreview();
      proof = blob;
      previewUrl = URL.createObjectURL(blob);
    } catch (err) {
      errors = { ...errors, proof: err instanceof ImageError ? err.message : 'Cette image ne peut pas être lue. Choisissez-en une autre.' };
    } finally {
      compressing = false;
    }
  }

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!network) e.network = 'Choisissez le réseau utilisé pour le dépôt.';
    const phone = payerPhone.trim();
    if (!phone) e.payerPhone = 'Champ obligatoire.';
    else if (!/^[+0-9()\s.-]+$/.test(phone) || phone.replace(/\D/g, '').length < 8) e.payerPhone = 'Numéro de téléphone invalide.';
    return e;
  }

  const KNOWN = ['network', 'payerPhone', 'smsText', 'proof'];

  function fail(e: unknown) {
    if (!(e instanceof ApiError)) { general = 'Une erreur est survenue. Réessayez dans un instant.'; return; }
    if (e.status === 404) return onnotfound();
    if (e.status === 409 && e.code === 'DUPLICATE_REQUEST') {
      general = 'Ce message de confirmation a déjà été utilisé pour une autre commande. Si c’est une erreur, contactez l’organisation.';
    } else if (e.status === 409 && e.code === 'INVALID_STATE') {
      general = 'Cette commande n’accepte plus de preuve. Contactez l’organisation.';
      onstale();
    } else if (e.status === 413) {
      general = 'Image trop lourde, choisissez une image plus petite.';
    } else if (e.status === 429) {
      general = 'Trop de tentatives, réessayez dans quelques minutes.';
    } else if (e.status === 422) {
      const mine = Object.fromEntries(Object.entries(e.fields).filter(([k]) => KNOWN.includes(k)));
      const others = Object.entries(e.fields).filter(([k]) => !KNOWN.includes(k)).map(([, m]) => m);
      errors = mine;
      if (mine.smsText) smsOpen = true;
      general = others.length ? others.join(' ') : Object.keys(mine).length ? '' : e.message;
    } else {
      general = e.message;
    }
  }

  async function submit(ev: SubmitEvent) {
    ev.preventDefault();
    if (busy || compressing) return; // pas de double envoi
    general = '';
    errors = validate();
    if (Object.keys(errors).length) {
      queueMicrotask(() => root?.querySelector<HTMLElement>('[aria-invalid="true"], fieldset.bad input')?.focus());
      return;
    }
    if (!hasProofOrText) return;
    busy = true;
    try {
      // Le montant n'est jamais envoyé : le serveur le recalcule.
      const fd = new FormData();
      fd.append('network', network);
      fd.append('payerPhone', payerPhone.trim());
      if (smsText.trim()) fd.append('smsText', smsText.trim());
      if (proof) fd.append('proof', proof, 'preuve.jpg');
      await unwrap<Schemas['PaymentProofReceived']>(
        api.POST('/public/orders/{reference}/payment-proof', {
          params: { path: { reference }, query: { token } },
          body: { network: network as Network, payerPhone: payerPhone.trim() },
          bodySerializer: () => fd
        })
      );
      onsent();
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dlg} class="sheet" aria-labelledby="pf-t" onclose={onclose} oncancel={(e) => busy && e.preventDefault()} onclick={(e) => e.target === dlg && closeSheet()}>
<form bind:this={root} class="pf" onsubmit={submit} novalidate>
  <div class="grab" aria-hidden="true"></div>
  <div class="top">
    <h2 id="pf-t">Envoyer ma preuve</h2>
    <button type="button" class="x" onclick={closeSheet} aria-label="Fermer le formulaire" disabled={busy}><Icon name="x" /></button>
  </div>

  {#if general}<div class="ban" role="alert">{general}</div>{/if}

  {#if prefilled && !editNet}
    <div class="netrow"><span><span class="mt">Réseau utilisé</span> · <b>{netLabel}</b></span>{#if choices.length > 1}<button type="button" class="lk" onclick={() => (editNet = true)}>Changer</button>{/if}</div>
  {:else}
    <fieldset class="net" class:bad={!!errors.network}>
      <legend>Réseau utilisé pour le dépôt *</legend>
      <div class="nets">
        {#each choices as c (c.network)}
          <label class="np"><input type="radio" name="network" value={c.network} bind:group={network} onchange={() => (errors = { ...errors, network: '' })} /><span>{c.label}</span></label>
        {/each}
      </div>
      {#if errors.network}<p class="err" role="alert">{errors.network}</p>{/if}
    </fieldset>
  {/if}

  <Field id="pf-phone" label="Numéro depuis lequel vous avez payé *" type="tel" inputmode="tel" autocomplete="tel" placeholder="+229 01 97 00 00 00" bind:value={payerPhone} error={errors.payerPhone} oninput={() => (errors = { ...errors, payerPhone: '' })} />

  <div class="blk">
    <span class="lb" id="pf-shot">Capture d’écran du SMS de confirmation</span>
    {#if previewUrl}
      <div class="prev">
        <img src={previewUrl} alt="Aperçu de la capture d’écran choisie" />
        <div class="pt"><b>Capture prête</b><span class="mt">{sizeKo} Ko</span></div>
        <button type="button" class="rm" onclick={dropPreview} disabled={busy} aria-label="Retirer la capture">Retirer</button>
      </div>
    {:else}
      <label class="pick" class:dis={compressing}>
        <input type="file" accept={PROOF_TYPES.join(',')} onchange={pick} disabled={compressing || busy} aria-labelledby="pf-shot" />
        <Icon name="img" />{compressing ? 'Préparation de l’image…' : 'Choisir une capture d’écran'}
      </label>
    {/if}
    {#if errors.proof}<p class="err" role="alert">{errors.proof}</p>{/if}
  </div>

  <details class="sms" bind:open={smsOpen}>
    <summary>Ou collez le texte du SMS</summary>
    <textarea id="pf-sms" rows="4" maxlength="2000" bind:value={smsText} aria-label="Texte du SMS" aria-invalid={errors.smsText ? 'true' : undefined} placeholder="Collez ici le message reçu après votre dépôt"></textarea>
    <p class="cnt" aria-hidden="true">{smsText.length} / 2000</p>
    {#if errors.smsText}<p class="err" role="alert">{errors.smsText}</p>{/if}
  </details>

  <div class="foot">
    {#if !hasProofOrText}<p class="need" role="status">Ajoutez la capture d’écran du message de confirmation, ou collez son texte.</p>{/if}
    <Button type="submit" block loading={busy} disabled={!canSend}>{busy ? 'Envoi…' : 'Envoyer'}</Button>
  </div>
</form>
</dialog>

<style>
  .sheet { padding: 0; border: 0; background: var(--bg); color: var(--ink); width: 100%; max-width: 560px; max-height: 92dvh; margin: auto auto 0; border-radius: 24px 24px 0 0; overflow: hidden; }
  .sheet::backdrop { background: rgba(5, 4, 20, 0.6); }
  @media (min-width: 640px) { .sheet { margin: auto; border-radius: 24px; } }
  .pf { display: grid; gap: 14px; padding: 10px 20px 0; max-height: 92dvh; overflow-y: auto; overscroll-behavior: contain; align-content: start; }
  .grab { width: 40px; height: 4px; border-radius: 4px; background: var(--line); margin: 0 auto; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  h2 { margin: 0; font-size: 22px; letter-spacing: -0.02em; }
  .x { width: 44px; height: 44px; border-radius: 12px; border: 1.5px solid var(--line); background: none; color: var(--ink); display: grid; place-items: center; cursor: pointer; flex: none; }
  .mt { color: var(--mut); }
  .ban { border: 1.5px solid var(--err); color: var(--err); border-radius: 10px; padding: 12px 14px; font-weight: 700; }
  .netrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-radius: 14px; background: var(--soft); font-size: 14.5px; }
  .lk { min-height: 44px; padding: 0 4px; border: 0; background: none; color: var(--acc); font: 700 14px var(--font); cursor: pointer; }
  fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
  legend { font-weight: 600; font-size: 14px; padding: 0; margin: 0 0 8px; }
  .nets { display: flex; flex-wrap: wrap; gap: 8px; }
  .np { position: relative; }
  .np input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
  .np span { display: inline-flex; align-items: center; min-height: 48px; padding: 0 18px; border: 1.5px solid var(--line); border-radius: 12px; font-weight: 700; background: var(--bg); }
  .np input:checked + span { border-color: var(--acc); background: color-mix(in srgb, var(--acc) 12%, transparent); color: var(--acc); }
  .np input:focus-visible + span { outline: 3px solid var(--acc); outline-offset: 2px; }
  .bad .np span { border-color: var(--err); }
  .lb { display: block; font-weight: 600; font-size: 14px; margin: 0 0 8px; }
  .pick { position: relative; display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 84px; border: 1.5px dashed var(--mut); border-radius: 14px; font-weight: 700; color: var(--acc); cursor: pointer; padding: 0 14px; text-align: center; }
  .pick input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%; }
  .pick:focus-within { outline: 3px solid var(--acc); outline-offset: 2px; }
  .pick.dis { color: var(--mut); cursor: progress; }
  .prev { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 14px; border: 1.5px solid var(--ok); background: color-mix(in srgb, var(--ok) 10%, transparent); }
  .prev img { width: 64px; height: 84px; object-fit: cover; border-radius: 10px; border: 1px solid var(--line); flex: none; background: var(--soft); }
  .pt { flex: 1; min-width: 0; display: grid; font-size: 14px; }
  .pt b { color: var(--ok); }
  .rm { min-height: 44px; padding: 0 14px; border-radius: 12px; border: 1.5px solid var(--line); background: var(--bg); color: var(--ink); font: 700 14px var(--font); cursor: pointer; }
  .sms { border: 1.5px dashed var(--line); border-radius: 12px; padding: 0 14px; }
  .sms summary { min-height: 48px; display: flex; align-items: center; cursor: pointer; font-weight: 600; font-size: 14.5px; color: var(--mut); }
  .sms[open] { padding-bottom: 10px; }
  textarea { width: 100%; box-sizing: border-box; border: 1.5px solid var(--line); border-radius: 10px; padding: 12px 14px; font: 500 16px var(--font); background: var(--bg); color: var(--ink); resize: vertical; }
  textarea[aria-invalid='true'] { border-color: var(--err); }
  .cnt { margin: 4px 0 0; text-align: right; color: var(--mut); font-size: 12.5px; }
  .err { color: var(--err); font-size: 13px; font-weight: 600; margin: 6px 0 0; }
  .foot { position: sticky; bottom: 0; background: var(--bg); padding: 10px 0 calc(16px + env(safe-area-inset-bottom)); display: grid; gap: 8px; border-top: 1px solid var(--line); margin: 0 -20px; padding-left: 20px; padding-right: 20px; }
  .need { margin: 0; color: var(--mut); font-size: 13.5px; text-align: center; }
</style>
