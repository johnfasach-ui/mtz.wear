const { cmd, configured } = require('./_lib/redis');
const { isAdmin } = require('./_lib/auth');
const { sendStatusMail } = require('./_lib/mail');
const { STATUSES } = require('./_lib/statuses');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!configured()) return res.status(503).json({ error: 'Baza zamówień nie jest skonfigurowana.' });
  if (!(await isAdmin(req))) return res.status(401).json({ error: 'Brak dostępu' });
  const { id, status, notify = true } = req.body || {};
  if (typeof id !== 'string' || !/^MTZ-[A-Z0-9]{6}$/.test(id) || !STATUSES.includes(status)) return res.status(400).json({ error: 'Niepoprawne dane' });
  try {
    const raw = await cmd('GET', 'order:' + id);
    if (!raw) return res.status(404).json({ error: 'Nie ma takiego zamówienia' });
    const order = JSON.parse(raw);
    order.status = status;
    const mail = notify ? await sendStatusMail(order, status) : { ok: false, skipped: true };
    order.history.push({ status, at: new Date().toISOString(), mail });
    await cmd('SET', 'order:' + id, JSON.stringify(order));
    return res.status(200).json({ order, mail });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Błąd serwera' });
  }
};
