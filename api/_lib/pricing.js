// Jedyne źródło prawdy o cenach i promocjach. Używane przez /api/catalog (to, co widzi klient)
// oraz /api/orders (to, co faktycznie zostaje naliczone), więc oba zawsze się zgadzają.
// Czas liczony jest po stronie serwera (Date.now()), dlatego promocje startują i kończą się same.
const DAY = 864e5;
const GRACE = 60e3; // minuta zakończenia jest wliczona (koniec "23:59" = do 23:59:59)
const TZ = 'Europe/Warsaw';

const nowIso = () => new Date(Date.now()).toISOString();

// ---------- strefa czasowa Europe/Warsaw ----------
function tzOffsetMs(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}
// "2026-12-20T12:00" (czas polski) -> ISO UTC; null, gdy format jest zły
function warsawToUtc(s) {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(String(s || ''));
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess - tzOffsetMs(guess);
  t = guess - tzOffsetMs(t);
  const back = utcToWarsaw(new Date(t).toISOString());
  return back === s ? new Date(t).toISOString() : null; // odrzuca np. 31 lutego i nieistniejące godziny przy zmianie czasu
}
function utcToWarsaw(iso) {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// ---------- promocje ----------
const promoEnd = pr => {
  let e = Date.parse(pr.end) + GRACE;
  if (pr.stoppedAt) e = Math.min(e, Date.parse(pr.stoppedAt)); // wyłączona w trakcie trwania
  return e;
};
const promoPrice = (pr, base) => (pr.type === 'percent' ? Math.round(base * (100 - pr.percent) / 100) : pr.price);

function baseAt(product, t) {
  const h = product.hist || [];
  let price = null;
  for (const e of h) if (Date.parse(e.at) <= t) price = e.price;
  return price == null ? (h[0] ? h[0].price : product.price) : price;
}

// Najniższa cena z 30 dni przed wprowadzeniem obniżki (art. 4 ustawy o informowaniu o cenach towarów i usług).
// Bierze pod uwagę zarówno historię ceny podstawowej, jak i wcześniejsze promocje tego produktu.
function lowestBefore(product, promos, start, selfId) {
  const winStart = start - 30 * DAY;
  const cand = [baseAt(product, winStart)];
  for (const e of product.hist || []) {
    const t = Date.parse(e.at);
    if (t > winStart && t < start) cand.push(e.price);
  }
  for (const pr of promos) {
    if (pr.productId !== product.id || pr.id === selfId || !pr.enabled) continue;
    const s = Date.parse(pr.start), e = promoEnd(pr);
    if (s < start && e > winStart) {
      const price = promoPrice(pr, baseAt(product, s));
      if (price > 0) cand.push(price);
    }
  }
  return Math.min(...cand);
}

function effective(product, promos, now = Date.now()) {
  const base = product.price;
  let best = null;
  for (const pr of promos || []) {
    if (pr.productId !== product.id || !pr.enabled) continue;
    if (!(now >= Date.parse(pr.start) && now < promoEnd(pr))) continue;
    const price = promoPrice(pr, base);
    if (!(price > 0 && price < base)) continue; // promocja nieskuteczna (np. po późniejszej zmianie ceny bazowej)
    if (!best || price < best.price) best = { pr, price };
  }
  if (!best) return { price: base, base, promo: null };
  const low = lowestBefore(product, promos, Date.parse(best.pr.start), best.pr.id);
  const ref = Math.min(low, base);
  const reduction = ref > best.price;
  return {
    price: best.price, base,
    promo: {
      id: best.pr.id, ref, reduction,
      percent: reduction ? Math.max(1, Math.round((1 - best.price / ref) * 100)) : 0,
      endsAt: promoEnd(best.pr),
    },
  };
}

function promoStatus(pr, now = Date.now()) {
  if (!pr.enabled || pr.stoppedAt) return 'disabled';
  if (now < Date.parse(pr.start)) return 'scheduled';
  if (now < promoEnd(pr)) return 'active';
  return 'ended';
}

// najbliższa przyszła zmiana (start/koniec) włączonych promocji; klient odświeża cenę dokładnie wtedy
function nextBoundary(promos, now = Date.now()) {
  let n = null;
  for (const pr of promos || []) {
    if (!pr.enabled || pr.stoppedAt) continue;
    for (const t of [Date.parse(pr.start), promoEnd(pr)]) if (t > now && (n === null || t < n)) n = t;
  }
  return n;
}

module.exports = { TZ, nowIso, warsawToUtc, utcToWarsaw, promoEnd, promoPrice, baseAt, lowestBefore, effective, promoStatus, nextBoundary };
