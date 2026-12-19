const { passwordOk, createSession, endSession, clearCookie } = require('./_lib/auth');
const { configured, cmd } = require('./_lib/redis');
const { bump, ipOf } = require('./_lib/user');
const wait = ms => new Promise(r => setTimeout(r, ms));

module.exports = async (req, res) => {
  try {
    if (req.method === 'DELETE') { await endSession(req).catch(() => {}); res.setHeader('Set-Cookie', clearCookie()); return res.status(200).json({ ok: true }); }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (!configured()) return res.status(503).json({ error: 'Baza danych (Upstash Redis) nie jest podłączona.' });
    const ip = ipOf(req);
    if (Number(await cmd('GET', 'rl:admin:' + ip)) >= 10) return res.status(429).json({ error: 'Za dużo nieudanych prób. Spróbuj za 15 minut.' });
    await wait(500); // slows down password guessing
    if (!(await passwordOk(req.body?.password))) { await bump('rl:admin:' + ip, 900); return res.status(401).json({ error: 'Złe hasło' }); }
    await cmd('DEL', 'rl:admin:' + ip);
    res.setHeader('Set-Cookie', await createSession());
    return res.status(200).json({ ok: true });
  } catch (e) { console.error(e); return res.status(500).json({ error: 'Błąd serwera' }); }
};
