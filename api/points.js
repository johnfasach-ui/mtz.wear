// Proxy do publicznego API InPost (GET https://api-shipx-pl.easypack24.net/v1/points, bez tokenu).
// Używany przez sklep tylko wtedy, gdy przeglądarka nie może zapytać InPost bezpośrednio (np. blokada CORS).
// Przepuszcza wyłącznie ustalone parametry, a typ punktu jest na stałe parcel_locker.
const UPSTREAM = process.env.INPOST_POINTS_URL || 'https://api-shipx-pl.easypack24.net/v1/points';
const one = v => (Array.isArray(v) ? v[0] : v);

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const q = req.query || {};
  const p = new URLSearchParams({ type: 'parcel_locker' });
  const city = one(q.city), code = one(q.post_code), name = one(q.name), page = one(q.page) ?? '1', per = one(q.per_page) ?? '100';
  if (typeof city === 'string' && city.trim() && city.length <= 60) p.set('city', city.trim());
  else if (typeof code === 'string' && /^\d\d-\d{3}$/.test(code)) p.set('post_code', code);
  else if (typeof name === 'string' && /^[A-Za-z0-9]{4,12}$/.test(name)) p.set('name', name.toUpperCase());
  else return res.status(400).json({ error: 'Podaj city, post_code albo name' });
  if (!/^\d{1,4}$/.test(page) || !/^\d{1,3}$/.test(per) || +per < 1 || +per > 500) return res.status(400).json({ error: 'Niepoprawna paginacja' });
  p.set('page', page); p.set('per_page', per);
  try {
    const r = await fetch(UPSTREAM + '?' + p, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return res.status(502).json({ error: 'InPost HTTP ' + r.status });
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
    return res.status(200).json(await r.json());
  } catch (e) {
    return res.status(502).json({ error: 'Brak odpowiedzi z InPost' });
  }
};
