// Zarządzanie kontami klientów. Wszystkie akcje wymagają sesji admina (sprawdza admin-api.js).
// Usunięcie konta kasuje dane konta, ale ZAMÓWIENIA ZOSTAJĄ w systemie.
const { cmd } = require('../redis');
const U = require('../user');
const S = require('../store');
const { nowIso } = require('../pricing');

const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const bad = (res, code, error) => res.status(code).json({ error });
const publicUser = (u, extra = {}) => ({
  email: u.email, createdAt: u.createdAt || null, name: u.name || '', phone: u.phone || '', note: u.note || '',
  blocked: Boolean(u.blocked), blockedAt: u.blockedAt || null, blockReason: u.blockReason || '', ...extra,
});
const ordersOf = (orders, email) => orders.filter(o => String(o.account || '').toLowerCase() === email || String(o.customer?.email || '').toLowerCase() === email);

async function getUser(email) {
  const raw = await cmd('GET', 'user:' + email);
  return raw ? S.parse(raw) : null;
}

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    const q = String(Array.isArray(req.query?.q) ? req.query.q[0] : req.query?.q || '').trim().toLowerCase();
    const one = req.query?.email ? U.normEmail(Array.isArray(req.query.email) ? req.query.email[0] : req.query.email) : '';
    const orders = await S.loadOrders();
    if (one) {
      const u = await getUser(one);
      if (!u) return bad(res, 404, 'Nie ma takiego konta');
      const mine = ordersOf(orders, one).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return res.status(200).json({ user: publicUser(u, { ordersCount: mine.length, ordersTotal: mine.reduce((a, o) => a + (o.total || 0), 0) }), orders: mine });
    }
    const users = await S.loadUsers();
    const rows = users.map(u => {
      const mine = ordersOf(orders, u.email);
      return publicUser(u, { ordersCount: mine.length, ordersTotal: mine.reduce((a, o) => a + (o.total || 0), 0) });
    }).filter(u => !q || [u.email, u.name, u.phone].some(x => String(x).toLowerCase().includes(q)))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return res.status(200).json({ users: rows });
  }

  const b = req.body || {};
  const email = U.normEmail(b.email);
  if (!U.EMAIL_RE.test(email)) return bad(res, 400, 'Niepoprawny e-mail');
  const u = await getUser(email);
  if (!u) return bad(res, 404, 'Nie ma takiego konta');
  const save = async user => {
    // XX = zapis tylko, jeśli konto nadal istnieje (nie "wskrzesimy" konta usuniętego w międzyczasie)
    if ((await cmd('SET', 'user:' + email, JSON.stringify(user), 'XX')) !== 'OK') throw new Error('Konto zniknęło w trakcie zapisu');
  };

  if (b.action === 'update') {
    // edytowalne są tylko wybrane pola; hasło i e-mail pozostają nietknięte
    u.name = str(b.name, 100); u.phone = str(b.phone, 30); u.note = str(b.note, 500);
    await save(u);
    return res.status(200).json({ user: publicUser(u) });
  }
  if (b.action === 'block') {
    u.blocked = true; u.blockedAt = nowIso(); u.blockReason = str(b.reason, 200);
    await save(u);
    await U.killSessions(email); // wylogowuje klienta na wszystkich urządzeniach
    return res.status(200).json({ user: publicUser(u) });
  }
  if (b.action === 'unblock') {
    delete u.blocked; delete u.blockedAt; delete u.blockReason;
    await save(u);
    return res.status(200).json({ user: publicUser(u) });
  }
  if (b.action === 'delete') {
    await U.killSessions(email);
    await cmd('DEL', 'user:' + email, 'pending:' + email, 'otpcool:' + email, 'rl:login:' + email, 'rl:reg:' + email);
    await cmd('SREM', 'users', email);
    return res.status(200).json({ ok: true, note: 'Konto usunięte. Zamówienia klienta pozostały w systemie.' });
  }
  return bad(res, 400, 'Nieznana akcja');
};
