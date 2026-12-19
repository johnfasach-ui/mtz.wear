// Kopia zapasowa danych sklepu do pobrania (JSON): produkty, kategorie, promocje, ustawienia strony, konta (bez haseł) i zamówienia.
// Zdjęcia produktów nie są dołączane (są duże), ale zostają w bazie.
const S = require('../store');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const [products, categories, promos, site, users, orders] = await Promise.all([
    S.getProducts(), S.getCategories(), S.getPromos(), S.getSite(), S.loadUsers(), S.loadOrders(10000),
  ]);
  const dump = {
    exportedAt: new Date().toISOString(), products, categories, promos, site,
    users: users.map(({ pass, ...u }) => u), // hasła (hashe) celowo pomijamy
    orders,
  };
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="mtz-kopia-${dump.exportedAt.slice(0, 10)}.json"`);
  return res.end(JSON.stringify(dump, null, 2));
};
