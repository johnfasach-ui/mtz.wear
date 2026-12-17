const { passwordOk, createSession, endSession, clearCookie } = require('./_lib/auth');
const { configured } = require('./_lib/redis');
const wait = ms => new Promise(r => setTimeout(r, ms));

module.exports = async (req, res) => {
  try {
    if (req.method === 'DELETE') { await endSession(req).catch(() => {}); res.setHeader('Set-Cookie', clearCookie()); return res.status(200).json({ ok: true }); }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (!configured()) return res.status(503).json({ error: 'Baza danych (Upstash Redis) nie jest podłączona.' });
    await wait(500); // slows down password guessing
    if (!passwordOk(req.body?.password)) return res.status(401).json({ error: 'Złe hasło' });
    res.setHeader('Set-Cookie', await createSession());
    return res.status(200).json({ ok: true });
  } catch (e) { console.error(e); return res.status(500).json({ error: 'Błąd serwera' }); }
};
