// Promocje: wybór produktu, cena promocyjna lub % rabatu, data i godzina startu/końca (czas polski), włącznik.
// Serwer sam decyduje, czy promocja trwa (pricing.js), więc nie trzeba jej ręcznie włączać ani wyłączać o danej godzinie.
const crypto = require('crypto');
const S = require('../store');
const P = require('../pricing');

const bad = (res, code, error) => res.status(code).json({ error, ok: false });

function view(pr, products, promos, now) {
  const p = products.find(x => x.id === pr.productId);
  const base = p ? p.price : null;
  const price = p ? P.promoPrice(pr, base) : null;
  const start = Date.parse(pr.start);
  const low = p ? P.lowestBefore(p, promos, start, pr.id) : null;
  const ref = low == null ? base : Math.min(low, base);
  return {
    id: pr.id, productId: pr.productId, productName: p ? p.name : '(produkt usunięty)', type: pr.type,
    price: pr.type === 'price' ? pr.price : null, percent: pr.type === 'percent' ? pr.percent : null,
    start: pr.start, end: pr.end, startLocal: P.utcToWarsaw(pr.start), endLocal: P.utcToWarsaw(pr.end),
    enabled: Boolean(pr.enabled), status: P.promoStatus(pr, now), basePrice: base, resultPrice: price,
    lowest30: ref, reduction: ref != null && price != null && ref > price,
    percentVsRef: ref && price != null && ref > price ? Math.max(1, Math.round((1 - price / ref) * 100)) : 0,
  };
}

module.exports = async (req, res) => {
  const [products, promos] = await Promise.all([S.getProducts(), S.getPromos()]);
  const now = Date.now();

  if (req.method === 'GET') {
    const rows = promos.map(pr => view(pr, products, promos, now))
      .sort((a, b) => String(b.start).localeCompare(String(a.start)));
    return res.status(200).json({ promos: rows, now });
  }

  const b = req.body || {};
  const act = b.action;

  if (act === 'save') {
    const inp = b.promo || {};
    const p = products.find(x => x.id === inp.productId);
    if (!p) return bad(res, 400, 'Wybierz produkt z listy.');
    const type = inp.type === 'percent' ? 'percent' : 'price';
    const start = P.warsawToUtc(inp.start), end = P.warsawToUtc(inp.end);
    if (!start || !end) return bad(res, 400, 'Podaj poprawną datę i godzinę rozpoczęcia oraz zakończenia.');
    if (Date.parse(end) <= Date.parse(start)) return bad(res, 400, 'Zakończenie musi być później niż rozpoczęcie.');
    if (Date.parse(end) + 60e3 <= now) return bad(res, 400, 'Data zakończenia jest już w przeszłości.');
    let price = null, percent = null;
    if (type === 'price') {
      price = Number(inp.price);
      if (!Number.isInteger(price) || price < 1) return bad(res, 400, 'Podaj poprawną cenę promocyjną.');
      if (price >= p.price) return bad(res, 400, 'Cena promocyjna musi być niższa od ceny standardowej.');
    } else {
      percent = Number(inp.percent);
      if (!Number.isInteger(percent) || percent < 1 || percent > 99) return bad(res, 400, 'Rabat musi być liczbą całkowitą od 1 do 99%.');
    }
    const enabled = inp.enabled !== false;
    let pr = inp.id ? promos.find(x => x.id === inp.id) : null;
    if (inp.id && !pr) return bad(res, 404, 'Nie ma takiej promocji.');
    if (!pr) { pr = { id: 'pr' + crypto.randomBytes(5).toString('hex'), createdAt: P.nowIso() }; promos.push(pr); }
    Object.assign(pr, { productId: p.id, type, price, percent, start, end, enabled });
    delete pr.stoppedAt;
    await S.savePromos(promos);
    const v = view(pr, products, promos, now);
    const warnings = [];
    if (!v.reduction) warnings.push(`Cena promocyjna nie jest niższa od najniższej ceny z ostatnich 30 dni przed obniżką (${(v.lowest30 / 100).toFixed(2).replace('.', ',')} zł), więc strona pokaże promocję bez przekreślonej ceny i bez procentu rabatu.`);
    const overlap = promos.some(o => o.id !== pr.id && o.productId === p.id && o.enabled && Date.parse(o.start) < Date.parse(end) && Date.parse(start) < Date.parse(o.end));
    if (overlap) warnings.push('Dla tego produktu istnieje inna włączona promocja w nakładającym się terminie. Klient dostanie korzystniejszą z nich.');
    return res.status(200).json({ ok: true, promo: v, warnings });
  }

  if (act === 'toggle') {
    const pr = promos.find(x => x.id === b.id);
    if (!pr) return bad(res, 404, 'Nie ma takiej promocji.');
    const on = Boolean(b.enabled);
    if (!on && pr.enabled && P.promoStatus(pr, now) === 'active') pr.stoppedAt = P.nowIso(); // zapamiętujemy moment przerwania (potrzebne do historii cen)
    if (on) delete pr.stoppedAt;
    pr.enabled = on;
    await S.savePromos(promos);
    return res.status(200).json({ ok: true, promo: view(pr, products, promos, now) });
  }

  if (act === 'delete') {
    if (!promos.some(x => x.id === b.id)) return bad(res, 404, 'Nie ma takiej promocji.');
    await S.savePromos(promos.filter(x => x.id !== b.id));
    return res.status(200).json({ ok: true });
  }

  return bad(res, 400, 'Nieznana akcja');
};
