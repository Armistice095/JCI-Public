// Paiement par dépôt Mobile Money (contrat 0.14.0) : création de commande, suivi, formulaire de preuve.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const B = process.env.BASE ?? 'http://localhost:5180', A = 'http://127.0.0.1:4010', OUT = process.argv[2] ?? '/tmp/shots';
fs.mkdirSync(OUT, { recursive: true });
const ok = (m) => console.log('✓', m);
const calls = async () => (await fetch(A + '/__calls')).json();
const proofPosts = async () => (await calls()).filter((c) => c.method === 'POST' && c.path.endsWith('/payment-proof'));
const gets = async (ref) => (await calls()).filter((c) => c.method === 'GET' && c.path.endsWith('/public/orders/' + ref)).length;
const TOKEN = 'm'.repeat(32);
const nb = (s) => s.replace(/[\u00a0\u202f]/g, ' '); // espaces insécables → espaces

const browser = await chromium.launch();
const errs = [];
const newCtx = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: `
    window.turnstile = { _cb: null, render(el, o) { this._cb = o.callback; setTimeout(() => o.callback('TOK-' + Math.random()), 50); return 'w1'; }, reset() { setTimeout(() => this._cb('TOK-' + Math.random()), 50); }, remove() {} };` }));
  await ctx.route('https://checkout.fedapay.test/**', (r) => r.fulfill({ contentType: 'text/html', body: '<h1 id="fed">FedaPay</h1>' }));
  return ctx;
};
const page = async (ctx) => {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
  return p;
};
const track = (ref, extra = '') => `${B}/commande/${ref}?token=${TOKEN}${extra}`;
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
await fetch(A + '/__reset');

// ───────── A1 : création de commande en mode MANUAL ─────────
{
  const ctx = await newCtx(); const p = await page(ctx);
  const seed = (last) => p.addInitScript((l) => sessionStorage.setItem('jci:checkout:leadership-impact', JSON.stringify({
    qty: { c1: 2 }, cats: [{ id: 'c1', name: 'Standard', priceXof: 3000 }], meIdx: 0,
    buyer: { firstName: 'Koffi', lastName: l, phone: '+22997000000', email: 'k@exemple.bj' },
    holders: [{ firstName: 'Koffi', lastName: l }, { firstName: 'Afi', lastName: 'Dossou' }]
  })), last);
  const pay = async () => { await p.goto(B + '/evenements/leadership-impact/recap'); await p.locator('.chk input').check(); await p.getByRole('button', { name: /^Continuer/ }).click(); };

  await seed('Manual'); await pay();
  await p.waitForURL(`**/commande/CMD-M-PEND?token=${TOKEN}`);
  assert.equal((await calls()).filter((c) => c.path.endsWith('/orders') && c.method === 'POST').length, 1);
  assert.ok(!p.url().includes('fedapay'), 'pas de redirection vers FedaPay');
  ok('MANUAL : pas de redirection, envoi vers /commande/{reference}?token=…');
  await p.waitForSelector('h1:has-text("Envoyez le montant exact")');
  assert.ok(p.url().includes('token='), 'le jeton reste dans l’adresse de suivi');
  ok('le jeton reste dans l’adresse de suivi (retour d’onglet / rechargement possibles)');
  assert.equal(await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]).includes('mmmmmmmm')), false); ok('jeton absent de localStorage et sessionStorage');
  await p.reload(); await p.waitForSelector('h1:has-text("Envoyez le montant exact")'); ok('rechargement : la commande se rouvre (jeton dans l’adresse)');

  await seed('NoNetwork'); await pay(); await p.waitForSelector('.ban');
  assert.equal(await p.locator('.ban').innerText(), 'Le paiement n’est pas disponible pour ce montant. Contactez l’organisation.'); ok('503 PAYMENT_PROVIDER_ERROR : message demandé');
  await seed('Provider'); await pay(); await p.waitForSelector('.ban');
  assert.match(await p.locator('.ban').innerText(), /momentanément indisponible/); ok('502 inchangé');
  await ctx.close();
}

// ───────── A2 : page de suivi, PENDING_PAYMENT ─────────
const ctx = await newCtx(); let p = await page(ctx);
await fetch(A + '/__reset');
await p.goto(track('CMD-M-PEND')); await p.waitForSelector('h1:has-text("Envoyez le montant exact")');
assert.equal(await p.locator('h1').innerText(), 'Envoyez le montant exact par Mobile Money');
assert.match(await p.locator('ol.steps').innerText(), /Envoyer[\s\S]*Preuve[\s\S]*Billets/); ok('étapes Envoyer / Preuve / Billets + titre');
assert.match(await p.locator('.sum').innerText(), /Leadership & Impact[\s\S]*CMD-M-PEND/); ok('résumé : événement + référence');
const cards = p.locator('article.opt'); assert.equal(await cards.count(), 1);
assert.deepEqual(await p.locator('.seg button').allInnerTexts(), ['MTN', 'Moov']);
const mtn = nb(await cards.nth(0).innerText());
assert.match(mtn, /MTN MoMo/); assert.match(mtn, /\+2290197000000/); assert.match(mtn, /JCI Comé Excellence/); assert.match(mtn, /6 225 FCFA/); assert.match(mtn, /dont 225 FCFA de frais de retrait/);
await p.getByRole('button', { name: 'Moov', exact: true }).click();
assert.doesNotMatch(nb(await cards.nth(0).innerText()), /frais de retrait/); // frais = 0 : pas de ligne « dont 0 FCFA »
assert.match(nb(await cards.nth(0).innerText()), /6 000 FCFA/); assert.match(nb(await cards.nth(0).innerText()), /\+2290196000000/);
await p.getByRole('button', { name: 'MTN', exact: true }).click();
ok('un réseau à la fois : sélecteur MTN/Moov, carte (label, numéro, titulaire, montant en gras, frais de retrait)');
assert.equal(await p.locator('article.opt .a').first().evaluate((e) => getComputedStyle(e).fontWeight), '700'); ok('montant à envoyer en gras');
await cards.nth(0).getByRole('button', { name: /Copier le numéro/ }).click();
assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '+2290197000000'); ok('« Copier » le numéro');
await cards.nth(0).getByRole('button', { name: /Copier le montant/ }).click();
assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '6225'); ok('« Copier » le montant (chiffres seuls)');
assert.match(await cards.nth(0).innerText(), /Copié/); ok('retour visuel « Copié ✓ »');
const rsv = nb(await p.locator('.rsv').innerText());
assert.match(rsv, /Places réservées jusqu’à \d{2}h\d{2}/); assert.match(rsv, /1:59:\d{2}/); ok('« Places réservées jusqu’à HH:mm » + compte à rebours (h:mm:ss)');
const dk = await p.locator('.paydock').boundingBox(); assert.ok(dk.y + dk.height <= 844 + 1, 'barre fixe visible sans défiler'); ok('barre fixe (délai + « J’ai effectué le dépôt ») visible en bas de l’écran');
assert.equal(await p.getByRole('button', { name: 'J’ai effectué le dépôt' }).count(), 1);
assert.ok(await overflow(p), 'pas de défilement horizontal sur mobile'); ok('mobile 390 px : pas de débordement horizontal');
await p.screenshot({ path: `${OUT}/20-manuel-instructions.png`, fullPage: true });

// bureau : la barre (délai + bouton) reste visible aussi
{ const d = await ctx.newPage(); await d.setViewportSize({ width: 1360, height: 900 }); await d.goto(track('CMD-M-PEND')); await d.waitForSelector('.paydock');
  const bb = await d.locator('.paydock').boundingBox(); assert.ok(bb && bb.y + bb.height <= 900 + 1 && bb.height > 40, 'barre visible en bureau');
  assert.equal(await d.getByRole('button', { name: 'J’ai effectué le dépôt' }).isVisible(), true); ok('bureau 1360 px : barre « J’ai effectué le dépôt » visible'); await d.close(); }
// polling PENDING : 3 s
await p.clock.install(); await p.reload(); await p.waitForSelector('h1:has-text("Envoyez le montant exact")');
let n0 = await gets('CMD-M-PEND'); await p.clock.runFor(2000); await p.waitForTimeout(300); assert.equal(await gets('CMD-M-PEND'), n0);
await p.clock.runFor(1500); await p.waitForTimeout(400); assert.equal(await gets('CMD-M-PEND'), n0 + 1); ok('PENDING_PAYMENT : interrogation toutes les 3 s (pas plus vite)');

// ───────── A3 : formulaire de preuve ─────────
await p.close(); p = await page(ctx);
await fetch(A + '/__reset');
await p.goto(track('CMD-M-PEND')); await p.waitForSelector('h1:has-text("Envoyez le montant exact")');
await p.getByRole('button', { name: 'J’ai effectué le dépôt' }).click();
await p.waitForSelector('dialog[open] form.pf');
assert.equal(await p.locator('.netrow').innerText().then(nb), 'Réseau utilisé · MTN MoMo\nChanger'); ok('formulaire en panneau modal ; réseau repris de l’écran précédent');
const sms = async (t) => { if (!(await p.locator('details.sms').evaluate((d) => d.open))) await p.locator('details.sms summary').click(); await p.fill('#pf-sms', t); };
const send = p.getByRole('button', { name: /^Envoyer$/ });
assert.equal(await send.isDisabled(), true);
assert.equal(await p.locator('.need').innerText(), 'Ajoutez la capture d’écran du message de confirmation, ou collez son texte.'); ok('Envoyer désactivé + message tant qu’il n’y a ni capture ni texte');
await sms('Vous avez envoyé 6225 FCFA à JCI. ID 12345'); assert.equal(await send.isDisabled(), false); assert.equal(await p.locator('.need').count(), 0); ok('le texte seul suffit : bouton actif, message retiré');
await sms(''); assert.equal(await send.isDisabled(), true);
// validation : réseau + numéro payeur (obligatoires)
await sms('texte'); await send.click();
assert.match(await p.locator('form.pf').innerText(), /Champ obligatoire\./); assert.equal((await proofPosts()).length, 0); ok('numéro payeur obligatoire : erreur sous le champ, aucun envoi');
await p.fill('#pf-phone', 'abc'); await send.click(); assert.match(await p.locator('form.pf').innerText(), /Numéro de téléphone invalide\./); ok('numéro payeur invalide refusé');

// grosse capture : 3200×2000 PNG bruité (≈ plusieurs Mo) → < 2 Mo, ≤ 1600 px, JPEG
const big = await p.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 3200; c.height = 2000; const x = c.getContext('2d');
  const d = x.createImageData(3200, 2000); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = Math.random() * 255; d.data[i + 1] = Math.random() * 255; d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  const b = await new Promise((r) => c.toBlob(r, 'image/png')); const buf = new Uint8Array(await b.arrayBuffer());
  let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(s);
});
const png = Buffer.from(big, 'base64'); assert.ok(png.length > 2 * 1024 * 1024, 'PNG de départ > 2 Mo : ' + png.length);
await sms(''); await p.fill('#pf-phone', '+22997123456');
await p.locator('input[type=file]').setInputFiles({ name: 'capture.png', mimeType: 'image/png', buffer: png });
await p.waitForSelector('.prev img'); assert.equal(await p.locator('.prev img').evaluate((i) => i.complete && i.naturalWidth > 0), true);
assert.ok(await p.locator('.prev img').getAttribute('src').then((s) => s.startsWith('blob:'))); ok('aperçu de la capture choisie');
assert.equal(await p.getByRole('button', { name: 'Retirer la capture' }).count(), 1);
await p.getByRole('button', { name: 'Retirer la capture' }).click(); assert.equal(await p.locator('.prev').count(), 0); assert.equal(await send.isDisabled(), true); ok('« Retirer » : aperçu supprimé, Envoyer de nouveau désactivé');
await p.locator('input[type=file]').setInputFiles({ name: 'capture.png', mimeType: 'image/png', buffer: png }); await p.waitForSelector('.prev img');
// type refusé : PDF
await p.getByRole('button', { name: 'Retirer la capture' }).click();
await p.locator('input[type=file]').setInputFiles({ name: 'releve.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
assert.match(await p.locator('form.pf').innerText(), /pas de PDF/); assert.equal(await p.locator('.prev').count(), 0); ok('PDF refusé côté navigateur');
await p.locator('input[type=file]').setInputFiles({ name: 'faux.png', mimeType: 'image/png', buffer: Buffer.from('pas une image') });
await p.waitForFunction(() => /ne peut pas être lue/.test(document.querySelector('form.pf')?.innerText ?? '')); ok('fichier illisible : message clair');
await p.locator('input[type=file]').setInputFiles({ name: 'capture.png', mimeType: 'image/png', buffer: png }); await p.waitForSelector('.prev img');
await p.screenshot({ path: `${OUT}/21-manuel-formulaire.png`, fullPage: true });
let upload = null; p.on('request', (r) => { if (r.url().includes('/payment-proof')) upload = r.postDataBuffer(); });
await send.click(); await p.waitForSelector('h1:has-text("Vérification en cours")');
const posts = await proofPosts(); assert.equal(posts.length, 1);
const f = posts[0].multipart.fields; const names = f.map((x) => x.name).sort();
assert.deepEqual(names, ['network', 'payerPhone', 'proof']); assert.equal(f.find((x) => x.name === 'network').value, 'MTN'); assert.equal(f.find((x) => x.name === 'payerPhone').value, '+22997123456');
assert.ok(!names.includes('amountToSendXof') && !names.includes('amount') && !names.includes('smsText')); ok('multipart : network, payerPhone, proof ; jamais de montant ; smsText absent s’il est vide');
assert.equal(f.find((x) => x.name === 'proof').filename, 'preuve.jpg'); assert.equal(f.find((x) => x.name === 'proof').type, 'image/jpeg');
assert.ok(posts[0].multipart.size < 2 * 1024 * 1024, 'envoi < 2 Mo : ' + posts[0].multipart.size);
assert.ok(posts[0].multipart.type.includes('boundary='), 'Content-Type multipart avec boundary posé par le navigateur');
// dimensions du JPEG réellement envoyé
const body = upload; const start = body.indexOf(Buffer.from([0xff, 0xd8, 0xff])); let w = 0, h = 0;
for (let i = start + 2; i < body.length;) { if (body[i] !== 0xff) { i++; continue; } const m = body[i + 1]; if (m >= 0xc0 && m <= 0xc3) { h = body.readUInt16BE(i + 5); w = body.readUInt16BE(i + 7); break; } i += 2 + body.readUInt16BE(i + 2); }
assert.ok(w > 0 && w <= 1600, 'largeur ≤ 1600 : ' + w); ok(`capture envoyée : JPEG ${w}×${h}, ${(posts[0].multipart.size / 1048576).toFixed(2)} Mo (de ${(png.length / 1048576).toFixed(1)} Mo en PNG)`);

// AWAITING_VERIFICATION
const aw = nb(await p.locator('main').innerText());
assert.match(aw, /Preuve reçue\. Notre équipe vérifie votre dépôt, vous recevrez vos billets par e-mail\./);
assert.match(aw, /Réseau\s*MTN/); assert.match(aw, /Montant\s*6 225 FCFA/); assert.match(aw, /Preuve envoyée\s*\d+ \S+ 2026, \d{2}h\d{2}/);
assert.equal(await p.getByRole('button', { name: 'Renvoyer une preuve' }).count(), 1); assert.equal(await p.locator('.rsv, .cd').count(), 0); ok('AWAITING_VERIFICATION : message, récapitulatif (réseau, montant, date), « Renvoyer une preuve », pas de compte à rebours');
await p.screenshot({ path: `${OUT}/22-manuel-verification.png`, fullPage: true });
await p.getByRole('button', { name: 'Renvoyer une preuve' }).click(); await p.waitForSelector('form.pf'); ok('« Renvoyer une preuve » rouvre le même formulaire');

// polling AWAITING : 30 s
await p.close(); p = await page(ctx);
await p.clock.install(); await p.goto(track('CMD-M-AWAIT')); await p.waitForSelector('h1:has-text("Vérification en cours")');
await fetch(A + '/__reset'); n0 = 0;
await p.clock.runFor(10_000); await p.waitForTimeout(300); assert.equal(await gets('CMD-M-AWAIT'), 0);
await p.clock.runFor(25_000); await p.waitForTimeout(400); assert.equal(await gets('CMD-M-AWAIT'), 1); ok('AWAITING_VERIFICATION : interrogation toutes les 30 s, pas toutes les 3 s');
await p.close();

// ───────── Erreurs du formulaire ─────────
p = await page(ctx); await fetch(A + '/__reset');
await p.goto(track('CMD-M-PEND')); await p.waitForSelector('h1:has-text("Envoyez le montant exact")');
await p.getByRole('button', { name: 'J’ai effectué le dépôt' }).click(); await p.waitForSelector('dialog[open] form.pf');
await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('dialog[open]')); ok('Échap ferme le panneau');
await p.getByRole('button', { name: 'J’ai effectué le dépôt' }).click(); await p.getByRole('button', { name: 'Changer' }).click(); await p.getByRole('radio', { name: /Moov/ }).check(); await p.fill('#pf-phone', '+22997123456');
const tryText = async (t) => { await sms(t); await p.getByRole('button', { name: /^Envoyer$/ }).click(); await p.waitForFunction(() => !document.querySelector('form.pf button[type=submit]')?.getAttribute('aria-busy')); };
const text = () => p.locator('form.pf').innerText();
await tryText('DUP'); assert.match(await text(), /Ce message de confirmation a déjà été utilisé pour une autre commande\. Si c’est une erreur, contactez l’organisation\./); ok('409 DUPLICATE_REQUEST');
await tryText('STATE'); assert.match(await text(), /Cette commande n’accepte plus de preuve\. Contactez l’organisation\./); ok('409 INVALID_STATE');
await tryText('BIG'); assert.match(await text(), /Image trop lourde, choisissez une image plus petite\./); ok('413');
await tryText('RATE'); assert.match(await text(), /Trop de tentatives, réessayez dans quelques minutes\./); ok('429');
await tryText('V422'); assert.match(await text(), /Numéro refusé par le serveur\./); assert.match(await text(), /Texte refusé par le serveur\./); ok('422 : erreurs affichées sous chaque champ');
await p.route('**/payment-proof**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'NOT_FOUND', message: 'x' }) }));
await tryText('ok'); await p.waitForSelector('h1:has-text("Commande introuvable")'); ok('404 : « Commande introuvable »');
await p.unroute('**/payment-proof**'); await p.close();

// double clic : un seul envoi
p = await page(ctx); await fetch(A + '/__reset');
await p.goto(track('CMD-M-PEND')); await p.waitForSelector('h1:has-text("Envoyez le montant exact")');
await p.getByRole('button', { name: 'J’ai effectué le dépôt' }).click(); await p.fill('#pf-phone', '+22997123456'); await p.locator('details.sms summary').click(); await p.fill('#pf-sms', 'SLOW');
const b = p.getByRole('button', { name: /^Envoyer$/ }); await b.click(); await b.click({ force: true, timeout: 500 }).catch(() => {});
assert.equal(await p.locator('form.pf button[type=submit]').isDisabled(), true); await p.waitForSelector('h1:has-text("Vérification en cours")');
assert.equal((await proofPosts()).length, 1); ok('double clic : bouton désactivé pendant la requête, un seul POST');
await p.close();

// ───────── Autres états ─────────
p = await page(ctx);
await p.goto(track('CMD-M-REJ')); await p.waitForSelector('.ban');
assert.equal(await p.locator('.ban').innerText(), 'Votre dépôt n’a pas pu être vérifié : Aucun dépôt reçu de ce numéro');
assert.equal(await p.locator('article.opt').count(), 1); assert.equal(await p.getByRole('button', { name: 'J’ai effectué le dépôt' }).count(), 1); ok('PENDING_PAYMENT + rejectionReason : bandeau + même écran pour renvoyer une preuve');
await p.screenshot({ path: `${OUT}/23-manuel-rejet.png`, fullPage: true });

await p.goto(track('CMD-M-EXP')); await p.waitForSelector('h1:has-text("Le délai est dépassé.")');
assert.match(await p.locator('main').innerText(), /Si vous avez déjà payé, envoyez votre preuve : nous traiterons votre cas\./);
assert.equal(await p.getByRole('button', { name: 'Recommencer ma commande' }).count(), 0); ok('EXPIRED : message + invitation à envoyer sa preuve (pas de « Recommencer » sans mémoire de l’événement)');
await p.getByRole('button', { name: 'Envoyer ma preuve' }).click(); await p.waitForSelector('dialog[open] form.pf');
assert.equal(await p.locator('.np').count(), 3);
await p.fill('#pf-phone', '+22997123456'); await p.locator('details.sms summary').click(); await p.fill('#pf-sms', 'ID 999'); await p.getByRole('button', { name: /^Envoyer$/ }).click();
assert.match(await p.locator('form.pf').innerText(), /Choisissez le réseau utilisé pour le dépôt\./); ok('sans réseau préchoisi : choix obligatoire'); ok('EXPIRED : formulaire utilisable, trois réseaux proposés (options vides)');
await p.getByRole('radio', { name: /Celtiis/ }).check();
await p.getByRole('button', { name: /^Envoyer$/ }).click(); await p.waitForSelector('h1:has-text("Vérification en cours")'); ok('EXPIRED + preuve envoyée → AWAITING_VERIFICATION');
await p.close();

p = await page(ctx);
await p.addInitScript(() => sessionStorage.setItem('jci:order:CMD-M-EXP', JSON.stringify({ slug: 'leadership-impact', email: 'k@exemple.bj' })));
await fetch(A + '/__reset');
await p.goto(track('CMD-M-EXP')); await p.waitForSelector('h1:has-text("Le délai est dépassé.")');
assert.equal(await p.getByRole('button', { name: 'Recommencer ma commande' }).count(), 1); ok('EXPIRED avec mémoire de l’événement : « Recommencer ma commande »');
await p.screenshot({ path: `${OUT}/24-manuel-expire.png`, fullPage: true });
await p.close(); p = await page(ctx);
await p.goto(track('CMD-M-CANCEL')); await p.waitForSelector('h1:has-text("Commande annulée")');
assert.match(await p.locator('main').innerText(), /Votre commande a été annulée par l’organisation\./); ok('CANCELLED : message de l’API tel quel');
await p.goto(track('CMD-M-PAID')); await p.waitForSelector('h1:has-text("Paiement confirmé")'); ok('PAID : billets (écran existant)');
await p.close();

// FedaPay : toujours retiré de la barre d'adresse
p = await page(ctx); await p.goto(track('CMD-FAIL', '&status=declined&id=1')); await p.waitForSelector('h1');
await p.waitForFunction(() => !location.search); ok('FEDAPAY : jeton et ?status=&id= toujours retirés de la barre d’adresse');

assert.deepEqual(errs, [], 'erreurs console : ' + errs.join(' | '));
ok('aucune erreur console inattendue'); console.log('TOUT OK (manuel)');
await browser.close();
