<script lang="ts">
  interface Props { value: string; label: string; what: string }
  /** `value` : texte copié ; `label` : texte du bouton (« Copier ») ; `what` : ce qui est copié, pour les lecteurs d'écran. */
  let { value, label = 'Copier', what }: Props = $props();
  let done = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      // Contexte non sécurisé ou navigateur ancien : repli par sélection d'un champ temporaire.
      const t = document.createElement('textarea');
      t.value = value;
      t.setAttribute('readonly', '');
      t.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(t);
      t.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      t.remove();
    }
    if (!ok) return;
    done = true;
    clearTimeout(timer);
    timer = setTimeout(() => (done = false), 2000);
  }
</script>

<button type="button" class="cp" class:ok={done} onclick={copy} aria-label="{label} {what}">{done ? 'Copié ✓' : label}</button>
<span class="sr" role="status">{done ? `${what} copié` : ''}</span>

<style>
  .cp { min-height: 44px; min-width: 84px; padding: 0 14px; border-radius: 10px; border: 1.5px solid var(--line); background: var(--bg); color: var(--acc); font: 700 14.5px var(--font); cursor: pointer; flex: none; }
  .cp.ok { color: var(--ok); border-color: var(--ok); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
