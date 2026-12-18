const crypto = require('crypto');
const { cmd, configured } = require('./_lib/redis');
const { isAdmin } = require('./_lib/auth');
const { userOf } = require('./_lib/user');
const { sendStatusMail } = require('./_lib/mail');
const { PRODUCTS, SIZES, SHIPPING, PAYMENTS } = require('./_lib/catalog');
const { STATUSES } = require('./_lib/statuses');

const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newId = () => 'MTZ-' + Array.from(crypto.randomBytes(6), b => ALPHA[b % ALPHA.length]).join('');

function validate(b) {
  const e = [];
  const c = b?.customer || {};
  const customer = { name: str(c.name, 100), email: str(c.email, 150).toLowerCase(), phone: str(c.phone, 30) };
  if (customer.name.split(/\s+/).filter(Boolean).length < 2) e.push('imię i nazwisko');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(customer.email)) e.push('e-mail');
  if (!/^\+\d{1,3}[\d\s]{6,18}$/.test(customer.phone)) e.push('telefon');

  const items = [];
  if (!Array.isArray(b?.items) || !b.items.length || b.items.length > 30) e.push('koszyk');
  else for (const it of b.items) {
    const p = PRODUCTS[it?.id];
    if (!p || !SIZES.includes(it.size)) { e.push('produkt'); break; }
    items.push({ id: it.id, name: p.name, size: it.size, price: p.price });
  }

  const ship = SHIPPING[b?.ship];
  let delivery = null;
  if (!ship) e.push('dostawa');
  else if (b.ship === 'locker') {
    const l = b.locker || {};
    delivery = { type: 'locker', id: str(l.id, 12).toUpperCase(), city: str(l.city, 60), addr: str(l.addr, 160) };
    if (!/^[A-Z0-9]{4,12}$/.test(delivery.id)) e.push('paczkomat');
  } else {
    const a = b.address || {};
    delivery = { type: 'courier', street: str(a.street, 120), zip: str(a.zip, 6), city: str(a.city, 60) };
    if (delivery.street.length < 4 || !/^\d\d-\d{3}$/.test(delivery.zip) || delivery.city.length < 2) e.push('adres');
  }
  if (!PAYMENTS[b?.pay]) e.push('płatność');
  return { e, customer, items, ship, delivery, pay: b?.pay };
}

module.exports = async (req, res) => {
  if (!configured()) return res.status(503).json({ error: 'Baza zamówień nie jest skonfigurowana (Upstash Redis).' });
  try {
    if (req.method === 'GET') {
      if (!(await isAdmin(req))) return res.status(401).json({ error: 'Brak dostępu' });
      const ids = await cmd('LRANGE', 'orders', 0, 199);
      const rows = ids.length ? await cmd('MGET', ...ids.map(i => 'order:' + i)) : [];
      return res.status(200).json({ orders: rows.filter(Boolean).map(r => JSON.parse(r)) });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (!String(req.headers['content-type'] || '').includes('application/json')) return res.status(415).json({ error: 'Expected JSON' });

    const account = await userOf(req);
    if (!account) return res.status(401).json({ error: 'Aby złożyć zamówienie, zaloguj się lub załóż konto.' });
    const body = req.body || {};
    body.customer = { ...(body.customer || {}), email: account };   // potwierdzenia idą na zweryfikowany e-mail konta
    const v = validate(body);
    if (v.e.length) return res.status(400).json({ error: 'Niepoprawne dane: ' + v.e.join(', ') });
    const itemsTotal = v.items.reduce((a, i) => a + i.price, 0);
    const status = STATUSES[0];
    const order = {
      id: null, createdAt: new Date().toISOString(), account, status, customer: v.customer, items: v.items,
      shipping: { method: v.ship.name, price: v.ship.price }, delivery: v.delivery, payment: PAYMENTS[v.pay],
      total: itemsTotal + v.ship.price, history: [],
    };
    for (let i = 0; i < 5 && !order.id; i++) {
      const id = newId(); order.id = id;
      if (await cmd('SET', 'order:' + id, JSON.stringify(order), 'NX') !== 'OK') order.id = null;
    }
    if (!order.id) throw new Error('id');
    const mail = await sendStatusMail(order, status);
    order.history.push({ status, at: order.createdAt, mail });
    await cmd('SET', 'order:' + order.id, JSON.stringify(order));
    await cmd('LPUSH', 'orders', order.id);
    return res.status(201).json({ id: order.id, total: order.total, status, mail: { ok: mail.ok } });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Błąd serwera' });
  }
};
