// Jeden punkt wejścia dla całego panelu administratora: /api/admin-api?r=users|products|promos|site|dashboard|settings|export
// KAŻDE żądanie sprawdza sesję administratora po stronie serwera (isAdmin), niezależnie od tego, co pokazuje interfejs.
const { configured } = require('./_lib/redis');
const { isAdmin } = require('./_lib/auth');

const routes = {
  users: require('./_lib/admin/users'),
  products: require('./_lib/admin/products'),
  promos: require('./_lib/admin/promos'),
  site: require('./_lib/admin/site'),
  dashboard: require('./_lib/admin/dashboard'),
  settings: require('./_lib/admin/settings'),
  export: require('./_lib/admin/export'),
};

module.exports = async (req, res) => {
  try {
    if (!configured()) return res.status(503).json({ error: 'Baza danych (Upstash Redis) nie jest podłączona.' });
    if (!(await isAdmin(req))) return res.status(401).json({ error: 'Brak dostępu' });
    const r = String((Array.isArray(req.query?.r) ? req.query.r[0] : req.query?.r) || '');
    const handler = Object.prototype.hasOwnProperty.call(routes, r) ? routes[r] : null;
    if (!handler) return res.status(404).json({ error: 'Nieznany zasób' });
    if (req.method !== 'GET') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
      if (!String(req.headers['content-type'] || '').includes('application/json')) return res.status(415).json({ error: 'Expected JSON' });
    }
    return await handler(req, res);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Błąd serwera' });
  }
};
