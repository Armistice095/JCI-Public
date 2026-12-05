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
    onsent: () => void;
    onnotfound: () => void;
    /** Un 409 INVALID_STATE : la commande a changé d'état, la page doit se rafraîchir. */
    onstale: () => void;
    onclose: () => void;
  }
  let { reference, token, options, onsent, onnotfound, onstale, onclose }: Props = $props();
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
  $effect(() => { if (!network && choices.length === 1) network = choices[0].network; });

  const hasProofOrText = $derived(!!proof || smsText.trim().length > 0);
  const canSend = $derived(hasProofOrText && !busy && !compressing);

  onMount(() => { root?.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  onDestroy(() => { if (previewUrl) URL.revokeObjectURL(previewUrl); });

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

<form bind:this={root} class="pf" onsubmit={submit} novalidate aria-labelledby="pf-t">
  <div class="top">
    <h2 id="pf-t">Envoyer ma preuve</h2>
    <button type="button" class="x" onclick={onclose} aria-label="Fermer le formulaire" disabled={busy}><Icon name="x" /></button>
  </div>
  <p class="lead">Ajoutez la capture d’écran du SMS de confirmation de votre dépôt, ou collez son texte.</p>

  {#if general}<div class="ban" role="alert">{general}</div>{/if}

  <fieldset class="net" class:bad={!!errors.network}>
    <legend>Réseau utilisé pour le dépôt *</legend>
    <div class="nets">
      {#each choices as c (c.network)}
        <label class="np"><input type="radio" name="network" value={c.network} bind:group={network} onchange={() => (errors = { ...errors, network: '' })} /><span>{c.label}</span></label>
      {/each}
    </div>
    {#if errors.network}<p class="err" role="alert">{errors.network}</p>{/if}
  </fieldset>

  <Field id="pf-phone" label="Numéro depuis lequel vous avez envoyé l’argent *" type="tel" inputmode="tel" autocomplete="tel" placeholder="+229 01 97 00 00 00" bind:value={payerPhone} error={errors.payerPhone} oninput={() => (errors = { ...errors, payerPhone: '' })} />

  <div class="blk">
    <span class="lb" id="pf-shot">Capture d’écran du message de confirmation</span>
    {#if previewUrl}
      <div class="prev">
        <img src={previewUrl} alt="Aperçu de la capture d’écran choisie" />
        <Button type="button" outline onclick={dropPreview} disabled={busy}>Retirer la capture</Button>
      </div>
    {:else}
      <label class="pick" class:dis={compressing}>
        <input type="file" accept={PROOF_TYPES.join(',')} onchange={pick} disabled={compressing || busy} aria-labelledby="pf-shot" />
        <Icon name="img" />{compressing ? 'Préparation de l’image…' : 'Choisir une capture d’écran'}
      </label>
    {/if}
    {#if errors.proof}<p class="err" role="alert">{errors.proof}</p>{/if}
  </div>

  <div class="blk">
    <label class="lb" for="pf-sms">Texte du SMS <span class="opt">(facultatif si vous avez ajouté la capture)</span></label>
    <textarea id="pf-sms" rows="4" maxlength="2000" bind:value={smsText} aria-invalid={errors.smsText ? 'true' : undefined} placeholder="Collez ici le message reçu après votre dépôt"></textarea>
    <p class="cnt" aria-hidden="true">{smsText.length} / 2000</p>
    {#if errors.smsText}<p class="err" role="alert">{errors.smsText}</p>{/if}
  </div>

  {#if !hasProofOrText}<p class="need" role="status">Ajoutez la capture d’écran du message de confirmation, ou collez son texte.</p>{/if}

  <Button type="submit" block loading={busy} disabled={!canSend}>{busy ? 'Envoi…' : 'Envoyer'}</Button>
</form>

<style>
  .pf { border: 1px solid var(--line); border-radius: 16px; padding: 18px; display: grid; gap: 4px; background: var(--bg); scroll-margin-top: 12px; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  h2 { margin: 0; font-size: 19px; }
  .x { width: 44px; height: 44px; border-radius: 10px; border: 1.5px solid var(--line); background: none; color: var(--ink); display: grid; place-items: center; cursor: pointer; margin: -6px -6px -6px 0; }
  .lead { margin: 4px 0 12px; color: var(--mut); font-size: 14.5px; }
  .ban { border: 1.5px solid var(--err); color: var(--err); border-radius: 10px; padding: 12px 14px; font-weight: 700; margin: 0 0 12px; }
  fieldset { border: 0; padding: 0; margin: 0 0 16px; min-width: 0; }
  legend { font-weight: 600; font-size: 14px; padding: 0; margin: 0 0 8px; }
  .nets { display: flex; flex-wrap: wrap; gap: 8px; }
  .np { position: relative; }
  .np input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
  .np span { display: inline-flex; align-items: center; min-height: 48px; padding: 0 18px; border: 1.5px solid var(--line); border-radius: 12px; font-weight: 700; background: var(--bg); }
  .np input:checked + span { border-color: var(--acc); background: color-mix(in srgb, var(--acc) 12%, transparent); color: var(--acc); }
  .np input:focus-visible + span { outline: 3px solid var(--acc); outline-offset: 2px; }
  .bad .np span { border-color: var(--err); }
  .blk { margin: 0 0 16px; }
  .lb { display: block; font-weight: 600; font-size: 14px; margin: 0 0 8px; }
  .opt { font-weight: 500; color: var(--mut); }
  .pick { position: relative; display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 56px; border: 1.5px dashed var(--mut); border-radius: 12px; font-weight: 700; color: var(--acc); cursor: pointer; padding: 0 14px; text-align: center; }
  .pick input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%; }
  .pick:focus-within { outline: 3px solid var(--acc); outline-offset: 2px; }
  .pick.dis { color: var(--mut); cursor: progress; }
  .prev { display: grid; gap: 10px; }
  .prev img { width: 100%; max-height: 280px; object-fit: contain; border-radius: 12px; border: 1px solid var(--line); background: var(--soft); }
  textarea { width: 100%; border: 1.5px solid var(--line); border-radius: 10px; padding: 12px 14px; font: 500 16px var(--font); background: var(--bg); color: var(--ink); resize: vertical; }
  textarea[aria-invalid='true'] { border-color: var(--err); }
  .cnt { margin: 4px 0 0; text-align: right; color: var(--mut); font-size: 12.5px; }
  .err { color: var(--err); font-size: 13px; font-weight: 600; margin: 6px 0 0; }
  .need { margin: 0 0 12px; color: var(--mut); font-size: 14px; text-align: center; }
</style>
