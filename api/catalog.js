// Publiczny katalog sklepu: produkty z aktualnymi cenami (z uwzględnieniem trwających promocji),
// kategorie i ustawienia strony. Planowane i zakończone promocje nie są tu w ogóle widoczne.
const { configured } = require('./_lib/redis');
const { getProducts, getCategories, getPromos, getSite } = require('./_lib/store');
const { effective, nextBoundary } = require('./_lib/pricing');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!configured()) return res.status(503).json({ error: 'Baza danych nie jest skonfigurowana.' });
  try {
    const [products, categories, promos, site] = await Promise.all([getProducts(), getCategories(), getPromos(), getSite()]);
    const now = Date.now();
    const img = (p, s) => (p[s === 'f' ? 'fv' : 'bv'] ? `/api/product-image?id=${encodeURIComponent(p.id)}&s=${s}&v=${p[s === 'f' ? 'fv' : 'bv']}` : null);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      now,
      next: nextBoundary(promos, now),
      categories,
      site,
      products: products.map(p => {
        const eff = effective(p, promos, now);
        return {
          id: p.id, name: p.name, desc: p.desc, cat: p.cat, ar: p.ar, sizes: p.sizes,
          available: p.available !== false, isNew: Boolean(p.isNew),
          price: eff.price, base: eff.base, promo: eff.promo, f: img(p, 'f'), b: img(p, 'b'),
        };
      }),
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Błąd serwera' });
  }
};
