// Faux backend pour les tests : sert /api/v1/public/events/:slug (rendu serveur) et enregistre les appels.
import http from 'node:http';
const PORT = 4010;
const svg = (w, h, c) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${c}"/><text x="20" y="40" fill="#fff" font-size="28">${w}x${h}</text></svg>`;
const base = (o = {}) => ({
  slug: 'leadership-impact', title: 'Leadership & Impact', category: 'CONFERENCE', accentColor: '#1553b8',
  description: 'Une journée pour inspirer, agir et transformer.\nConférences, ateliers pratiques.',
  status: 'PUBLISHED', salesStatus: 'OPEN', startsAt: '2026-11-28T07:00:00Z', endsAt: '2026-11-28T16:00:00Z',
  venueName: 'Centre des Congrès de Comé', city: 'Comé',
  posters: [
    { url: `http://127.0.0.1:${PORT}/img/p1.svg`, isCover: true },
    { url: `http://127.0.0.1:${PORT}/img/land.svg`, isCover: false },
    { url: `http://127.0.0.1:${PORT}/img/p3.svg`, isCover: false }
  ],
  programme: [{ time: '08:00', label: 'Accueil et installation' }, { time: '10:30', label: 'Conférence : oser diriger' }],
  organizers: [{ name: 'JCI Comé Excellence', description: 'organisation de jeunes citoyens actifs' }],
  categories: [
    { id: 'c1', name: 'Standard', priceXof: 3000, conditions: 'Accès à la conférence et aux ateliers', availability: 'AVAILABLE', remaining: 10, maxPerOrder: 5 },
    { id: 'c2', name: 'VIP', priceXof: 10000, conditions: 'Places réservées', availability: 'AVAILABLE', remaining: 4, maxPerOrder: 5 },
    { id: 'c3', name: 'Étudiant', priceXof: 1500, conditions: 'Justificatif demandé à l’entrée', availability: 'SOLD_OUT', remaining: 0, maxPerOrder: 5 }
  ],
  maxPerOrder: 5, contactEmail: 'contact@exemple.bj', contactPhone: '+229 01 97 00 00 00',
  practicalInfo: 'Ouverture des portes à 07h30.', ticketTerms: 'Billet personnel.', refundPolicy: 'Remboursement si annulation.',
  infoSources: { practicalInfo: 'event', ticketTerms: 'default', refundPolicy: 'default' },
  faq: [{ question: 'Infos pratiques', answer: 'Ouverture des portes à 07h30.' }, { question: 'Conditions d’utilisation du billet', answer: 'Billet personnel.' }, { question: 'Annulation et remboursement', answer: 'Remboursement si annulation.' }, { question: 'Combien de temps mes places sont-elles réservées ?', answer: '15 minutes.' }, { question: 'Puis-je acheter plusieurs billets ?', answer: 'Oui, 5 au maximum.' }],
  og: { title: 'Leadership & Impact · JCI Comé Excellence', description: 'Samedi 28 novembre 2026 à Comé', imageUrl: `http://127.0.0.1:${PORT}/img/og.jpg`, imageWidth: 1200, imageHeight: 630, imageType: 'image/jpeg' },
  ...o
});
const FIX = {
  open: base(),
  soon: base({ slug: 'soon', salesStatus: 'NOT_OPEN' }),
  ended: base({ slug: 'ended', salesStatus: 'CLOSED', status: 'CLOSED' }),
  cancelled: base({ slug: 'cancelled', status: 'CANCELLED', salesStatus: 'CLOSED' }),
  soldout: base({ slug: 'soldout', categories: base().categories.map((c) => ({ ...c, availability: 'SOLD_OUT', remaining: 0 })) }),
  minimal: base({ slug: 'minimal', accentColor: null, posters: [], faq: [], contactPhone: null, programme: [], organizers: [], description: '', og: { title: 'Minimal', description: 'd', imageUrl: null, imageWidth: null, imageHeight: null, imageType: null } }),
  fresh: base({ slug: 'fresh' }),
  xss: base({ slug: 'xss', title: '<img src=x onerror=alert(1)>', description: '<script>window.__xss=1</script>', accentColor: 'red;background:url(x)' })
};
export const calls = [];
const orders = new Map();
let freshHits = 0;
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'Retry-After' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (u.pathname === '/__calls') { res.writeHead(200, { ...cors, 'content-type': 'application/json' }); return res.end(JSON.stringify(calls)); }
  if (u.pathname === '/__reset') { calls.length = 0; proofSent.clear(); res.writeHead(204, cors); return res.end(); }
  if (u.pathname.startsWith('/files/')) { res.writeHead(200, { ...cors, 'content-type': u.pathname.endsWith('.pdf') ? 'application/pdf' : 'image/svg+xml' }); return res.end(svg(10, 10, '#000')); }
  if (u.pathname === '/img/og.jpg') { res.writeHead(200, { ...cors, 'content-type': 'image/jpeg' }); return res.end(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64')); }
  const img = u.pathname.match(/^\/img\/(.+)\.svg$/);
  if (img) { const d = { p1: [400, 500, '#16103f'], p3: [400, 500, '#1553b8'], land: [800, 450, '#17703f'] }[img[1]]; res.writeHead(200, { ...cors, 'content-type': 'image/svg+xml' }); return res.end(svg(...d)); }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => handle(req, res, u, cors, Buffer.concat(chunks).toString()));
}).listen(PORT, () => console.log('mock api on', PORT));

// --- Dépôt Mobile Money (contrat 0.14.0) ---
export const OPTIONS = [
  { network: 'MTN', label: 'MTN MoMo', number: '+2290197000000', accountName: 'JCI Comé Excellence', priceXof: 6000, feeXof: 225, amountToSendXof: 6225 },
  { network: 'MOOV', label: 'Moov Money', number: '+2290196000000', accountName: 'JCI Comé Excellence', priceXof: 6000, feeXof: 0, amountToSendXof: 6000 }
];
const proofSent = new Set();
const manualStatus = (ref, base) => {
  const m = { ...base, paymentMode: 'MANUAL' };
  const mp = (o) => ({ options: [], proof: null, rejectionReason: null, ...o });
  const proof = { submittedAt: '2026-12-04T09:30:00.000Z', network: 'MTN', amountToSendXof: 6225, hasScreenshot: true, hasText: false };
  const long = new Date(Date.now() + 119 * 60000 + 30000).toISOString();
  if (ref === 'CMD-M-PEND') return proofSent.has(ref) ? { ...m, status: 'AWAITING_VERIFICATION', manualPayment: mp({ proof }) } : { ...m, status: 'PENDING_PAYMENT', reservedUntil: long, manualPayment: mp({ options: OPTIONS }) };
  if (ref === 'CMD-M-REJ') return { ...m, status: 'PENDING_PAYMENT', reservedUntil: long, manualPayment: mp({ options: OPTIONS, rejectionReason: 'Aucun dépôt reçu de ce numéro' }) };
  if (ref === 'CMD-M-AWAIT') return { ...m, status: 'AWAITING_VERIFICATION', reservedUntil: null, manualPayment: mp({ proof }) };
  if (ref === 'CMD-M-EXP') return proofSent.has(ref) ? { ...m, status: 'AWAITING_VERIFICATION', reservedUntil: null, manualPayment: mp({ proof }) } : { ...m, status: 'EXPIRED', reservedUntil: null, manualPayment: mp() };
  if (ref === 'CMD-M-CANCEL') return { ...m, status: 'CANCELLED', reservedUntil: null, message: 'Votre commande a été annulée par l’organisation.', manualPayment: mp() };
  if (ref === 'CMD-M-PAID') return { ...m, status: 'PAID', reservedUntil: null, manualPayment: mp(), tickets: tk(true) };
  return null;
};
export const proofCalls = [];
const seen = new Map();
const tk = (ready) => [1, 2].map((i) => ({ number: 'JCI-2026-00012' + i, holderName: i === 1 ? 'Koffi Ahoussou' : 'Afi Dossou', category: 'Standard', filesReady: ready,
  pdfUrl: ready ? `http://127.0.0.1:${PORT}/files/t${i}.pdf?sig=abc` : null, imageUrl: ready ? `http://127.0.0.1:${PORT}/files/t${i}.png?sig=abc` : null }));
function orderStatus(ref, token) {
  const n = (seen.set(ref, (seen.get(ref) ?? 0) + 1), seen.get(ref));
  const base = { reference: ref, eventTitle: 'Leadership & Impact', amountXof: 6000, reservedUntil: new Date(Date.now() + 14 * 60000 + 30000).toISOString(), paymentMode: 'FEDAPAY', manualPayment: null, message: null, tickets: [] };
  if (ref.startsWith('CMD-M')) return manualStatus(ref, base);
  if (ref === 'CMD-PAID') return n < 2 ? { ...base, status: 'PENDING_PAYMENT' } : n < 3 ? { ...base, status: 'PAYMENT_IN_PROGRESS' } : n < 4 ? { ...base, status: 'PAID', reservedUntil: null, tickets: tk(false) } : { ...base, status: 'PAID', reservedUntil: null, tickets: tk(true) };
  if (ref === 'CMD-CANCEL') return { ...base, status: 'PENDING_PAYMENT' };
  if (ref === 'CMD-FAIL') return { ...base, status: 'FAILED', message: 'Le paiement a été refusé. Aucun billet n’a été émis.' };
  if (ref === 'CMD-EXP') return { ...base, status: 'EXPIRED', reservedUntil: null, message: 'Le délai de paiement est dépassé.' };
  if (ref === 'CMD-REFUND') return { ...base, status: 'REFUND_REQUIRED', reservedUntil: null, message: 'Votre paiement a bien été reçu mais les places ne sont plus disponibles. L’organisation vous rembourse.' };
  if (ref === 'CMD-WEIRD') return { ...base, status: 'REFUNDED', reservedUntil: null, message: 'Votre commande a été remboursée.' };
  return null;
}
function handle(req, res, u, cors, raw) {
  const multipart = (req.headers['content-type'] ?? '').startsWith('multipart/form-data');
  const body = raw && !multipart ? JSON.parse(raw) : null;
  calls.push({ method: req.method, path: u.pathname, xff: req.headers['x-forwarded-for'] ?? null, key: req.headers['idempotency-key'] ?? null, body, ...(multipart && { multipart: { type: req.headers['content-type'], size: raw.length, fields: [...raw.matchAll(/name="([a-zA-Z]+)"(?:; filename="([^"]*)")?\r\n(?:Content-Type: ([^\r]+)\r\n)?\r\n([^\r]*)/g)].map((m) => ({ name: m[1], filename: m[2] ?? null, type: m[3] ?? null, value: m[2] ? null : m[4] })) } }) });
  const json = (st, o) => { res.writeHead(st, { ...cors, 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const om = u.pathname.match(/^\/api\/v1\/public\/events\/([^/]+)\/orders$/);
  if (om && req.method === 'POST') {
    const last = body.buyer.lastName;
    if (last === 'Quota') return json(409, { code: 'QUOTA_EXCEEDED', message: 'Il ne reste plus assez de places pour cette catégorie.' });
    if (last === 'Invalid') return json(422, { code: 'VALIDATION_ERROR', message: 'Certaines données sont invalides.', details: { fields: { 'tickets.0.firstName': 'Prénom invalide côté serveur.' } } });
    if (last === 'Provider') return json(502, { code: 'PAYMENT_PROVIDER_ERROR', message: 'Indisponible' });
    if (last === 'Captcha') return json(400, { code: 'CAPTCHA_FAILED', message: 'La vérification anti-robot a échoué.' });
    if (last === 'Rate') { res.writeHead(429, { ...cors, 'content-type': 'application/json', 'retry-after': '12' }); return res.end(JSON.stringify({ code: 'RATE_LIMITED', message: 'Trop de requêtes.' })); }
    if (last === 'NoNetwork') return json(503, { code: 'PAYMENT_PROVIDER_ERROR', message: 'Aucun réseau ne peut recevoir ce montant.' });
    if (last === 'Manual') return json(201, { reference: 'CMD-M-PEND', accessToken: 'm'.repeat(32), amountXof: 6000, reservedUntil: new Date(Date.now() + 7200000).toISOString(), checkoutUrl: null, paymentMode: 'MANUAL', paymentOptions: OPTIONS });
    const key = req.headers['idempotency-key'];
    if (!orders.has(key)) orders.set(key, 'CMD-' + String(orders.size + 1).padStart(4, '0'));
    const ref = orders.get(key);
    return json(201, { reference: ref, accessToken: 'a'.repeat(32), amountXof: 1, reservedUntil: new Date(Date.now() + 900000).toISOString(), checkoutUrl: 'https://checkout.fedapay.test/pay/' + ref, paymentMode: 'FEDAPAY', paymentOptions: [] });
  }
  const st = u.pathname.match(/^\/api\/v1\/public\/orders\/([^/]+)$/);
  if (st && req.method === 'GET') {
    const tok = u.searchParams.get('token'); const o = tok && tok.length >= 20 ? orderStatus(st[1], tok) : null;
    return o ? json(200, o) : json(404, { code: 'NOT_FOUND', message: 'Commande introuvable.' });
  }
  const pp = u.pathname.match(/^\/api\/v1\/public\/orders\/([^/]+)\/payment-proof$/);
  if (pp && req.method === 'POST') {
    if (!u.searchParams.get('token') || u.searchParams.get('token').length < 20) return json(404, { code: 'NOT_FOUND', message: 'Commande introuvable.' });
    const has = (n) => raw.includes(`name="${n}"`);
    const sms = (raw.match(/name="smsText"\r\n\r\n([^\r]*)/) ?? [])[1] ?? '';
    if (sms === 'DUP') return json(409, { code: 'DUPLICATE_REQUEST', message: 'Doublon (message serveur).' });
    if (sms === 'STATE') return json(409, { code: 'INVALID_STATE', message: 'État invalide (message serveur).' });
    if (sms === 'BIG') return json(413, { code: 'VALIDATION_ERROR', message: 'Trop lourd (serveur).' });
    if (sms === 'RATE') return json(429, { code: 'RATE_LIMITED', message: 'Trop de requêtes (serveur).' });
    if (sms === 'V422') return json(422, { code: 'VALIDATION_ERROR', message: 'Certaines données sont invalides.', details: { fields: { payerPhone: 'Numéro refusé par le serveur.', smsText: 'Texte refusé par le serveur.' } } });
    if (sms === 'SLOW') return setTimeout(() => { proofSent.add(pp[1]); json(200, { reference: pp[1], status: 'AWAITING_VERIFICATION', message: 'Preuve reçue.' }); }, 1500);
    if (!has('network') || !has('payerPhone') || (!has('proof') && !has('smsText'))) return json(422, { code: 'VALIDATION_ERROR', message: 'Invalide', details: { fields: { proof: 'Ajoutez une preuve.' } } });
    proofSent.add(pp[1]);
    return json(200, { reference: pp[1], status: 'AWAITING_VERIFICATION', message: 'Preuve reçue. Notre équipe vérifie votre dépôt.' });
  }
  const rt = u.pathname.match(/^\/api\/v1\/public\/orders\/([^/]+)\/retry-payment$/);
  if (rt && req.method === 'POST') return json(200, { reference: rt[1], accessToken: 'a'.repeat(32), amountXof: 6000, reservedUntil: new Date(Date.now() + 600000).toISOString(), checkoutUrl: 'https://checkout.fedapay.test/retry/' + rt[1] });
  if (u.pathname === '/api/v1/public/events' && req.method === 'GET') {
    const when = u.searchParams.get('when') ?? 'upcoming';
    const cards = Object.values(FIX).filter((f) => f.status === 'PUBLISHED').map((f) => ({
      slug: f.slug, title: f.title, category: f.category, accentColor: f.accentColor, startsAt: f.startsAt, endsAt: f.endsAt,
      venueName: f.venueName, city: f.city, coverUrl: f.posters[0]?.url ?? null, salesStatus: f.salesStatus,
      priceFromXof: Math.min(...f.categories.map((c) => c.priceXof)), soldOut: f.categories.every((c) => c.availability === 'SOLD_OUT'), updatedAt: '2026-11-01T10:00:00.000Z'
    }));
    if (when === 'empty') { res.writeHead(200, { ...cors, 'content-type': 'application/json' }); return res.end(JSON.stringify({ data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } })); }
    res.writeHead(200, { ...cors, 'content-type': 'application/json' });
    return res.end(JSON.stringify({ data: cards, meta: { page: 1, pageSize: 20, total: cards.length, totalPages: 1 } }));
  }
  const m = u.pathname.match(/^\/api\/v1\/public\/events\/([^/]+)(\/views)?$/);
  if (m) {
    if (m[2]) { res.writeHead(204, cors); return res.end(); }
    let ev = Object.values(FIX).find((f) => f.slug === m[1]);
    if (m[1] === 'fresh' && ++freshHits >= 2) ev = base({ slug: 'fresh', categories: base().categories.map((c) => c.id === 'c1' ? { ...c, remaining: 2 } : c) });
    if (m[1] === 'boom') { res.writeHead(500, { ...cors, 'content-type': 'application/json' }); return res.end('{}'); }
    if (ev) { res.writeHead(200, { ...cors, 'content-type': 'application/json' }); return res.end(JSON.stringify(ev)); }
    res.writeHead(404, { ...cors, 'content-type': 'application/json' });
    return res.end(JSON.stringify({ code: 'NOT_FOUND', message: 'Introuvable' }));
  }
  res.writeHead(404, cors); res.end();
}
