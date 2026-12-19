// Dashboard: wszystkie liczby pochodzą z prawdziwych danych (zamówienia, konta, produkty, promocje).
const S = require('../store');
const P = require('../pricing');
const { STATUSES } = require('../statuses');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const [orders, users, products, promos] = await Promise.all([S.loadOrders(), S.loadUsers(), S.getProducts(), S.getPromos()]);
  const now = Date.now();
  const byDate = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt));
  const week = now - 7 * 864e5;
  const stat = s => promos.filter(pr => P.promoStatus(pr, now) === s).length;
  return res.status(200).json({
    orders: {
      total: orders.length,
      fresh: orders.filter(o => o.status === STATUSES[0]).length, // "nowe" = czekają na płatność / obsługę
      last7: orders.filter(o => Date.parse(o.createdAt) >= week).length,
      value: orders.reduce((a, o) => a + (o.total || 0), 0),
    },
    users: { total: users.length, blocked: users.filter(u => u.blocked).length, last7: users.filter(u => Date.parse(u.createdAt) >= week).length },
    products: { total: products.length, active: products.filter(p => p.available !== false).length },
    promos: { active: stat('active'), scheduled: stat('scheduled'), total: promos.length },
    recentOrders: orders.sort(byDate).slice(0, 6).map(o => ({ id: o.id, createdAt: o.createdAt, status: o.status, total: o.total, name: o.customer?.name || '', email: o.customer?.email || '' })),
    recentUsers: users.sort(byDate).slice(0, 6).map(u => ({ email: u.email, createdAt: u.createdAt || null, blocked: Boolean(u.blocked) })),
  });
};
