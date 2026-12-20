const crypto = require('crypto');
const { cmd, configured } = require('./_lib/redis');
const U = require('./_lib/user');
const { sendCode } = require('./_lib/otpmail');
const S = require('./_lib/store');
const { STATUSES } = require('./_lib/statuses');

const OTP_TTL = 600, MAX_TRIES = 5;
const wait = ms => new Promise(r => setTimeout(r, ms));
const codeHash = (email, code, salt) => U.sha(`${email}:${code}:${salt}`);

async function issueCode(email, pending) {
  if (await cmd('SET', 'otpcool:' + email, '1', 'EX', 60, 'NX') !== 'OK') return { status: 429, error: 'Odczekaj minutę przed ponownym wysłaniem kodu.' };
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0'), salt = crypto.randomBytes(8).toString('hex');
  const sent = await sendCode(email, code);
  if (!sent.ok) {
    await cmd('DEL', 'otpcool:' + email);
    console.error(sent.error);
    return sent.config ? { status: 503, error: 'Wysyłka e-maili nie jest skonfigurowana.' } : { status: 502, error: 'Nie udało się wysłać kodu. Spróbuj za chwilę.' };
  }
  await cmd('SET', 'pending:' + email, JSON.stringify({ pass: pending.pass, salt, hash: codeHash(email, code, salt), tries: 0 }), 'EX', OTP_TTL);
  return null;
}

module.exports = async (req, res) => {
  if (!configured()) return res.status(503).json({ error: 'Baza danych nie jest skonfigurowana.' });
  try {
    if (req.method === 'GET') {
      const email = await U.userOf(req);
      if (!email) return res.status(200).json({ user: null });
      if (!String((req.query || {}).full || '')) return res.status(200).json({ user: { email } });
      // Pełny widok "Moje konto": dane konta + zamówienia złożone na ten e-mail (bez danych wewnętrznych, np. błędów wysyłki maili).
      const acc = S.parse(await cmd('GET', 'user:' + email)) || {};
      const mine = (await S.loadOrders())
        .filter(o => String(o.account || '').toLowerCase() === email || String(o.customer?.email || '').toLowerCase() === email)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map(o => ({
          id: o.id, createdAt: o.createdAt, status: o.status, total: o.total, items: o.items || [],
          shipping: o.shipping, delivery: o.delivery, payment: o.payment, customer: { name: o.customer?.name, phone: o.customer?.phone },
          history: (o.history || []).map(h => ({ status: h.status, at: h.at })),
        }));
      return res.status(200).json({ user: { email, name: acc.name || mine[0]?.customer?.name || '', phone: acc.phone || mine[0]?.customer?.phone || '', createdAt: acc.createdAt || null }, orders: mine, statuses: STATUSES });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (!String(req.headers['content-type'] || '').includes('application/json')) return res.status(415).json({ error: 'Expected JSON' });
    const b = req.body || {}, email = U.normEmail(b.email), ip = U.ipOf(req);
    const fail = (status, error) => res.status(status).json({ error });

    if (b.action === 'logout') { await U.endSession(req); res.setHeader('Set-Cookie', U.clearCookie()); return res.status(200).json({ ok: true }); }
    if (!U.EMAIL_RE.test(email)) return fail(400, 'Podaj poprawny adres e-mail.');

    if (b.action === 'register') {
      const pw = String(b.password || '');
      if (pw.length < 8 || pw.length > 100) return fail(400, 'Hasło musi mieć od 8 do 100 znaków.');
      if (await U.bump('rl:reg:' + ip, 3600) > 20 || await U.bump('rl:reg:' + email, 3600) > 6) return fail(429, 'Za dużo prób. Spróbuj później.');
      if (await cmd('GET', 'user:' + email)) return fail(409, 'Konto z tym adresem już istnieje. Zaloguj się.');
      const err = await issueCode(email, { pass: U.hashPassword(pw) });
      return err ? fail(err.status, err.error) : res.status(200).json({ ok: true, step: 'code' });
    }

    if (b.action === 'resend') {
      const raw = await cmd('GET', 'pending:' + email);
      if (!raw) return fail(404, 'Rejestracja wygasła. Zacznij od nowa.');
      if (await U.bump('rl:reg:' + email, 3600) > 6) return fail(429, 'Za dużo prób. Spróbuj później.');
      const err = await issueCode(email, JSON.parse(raw));
      return err ? fail(err.status, err.error) : res.status(200).json({ ok: true });
    }

    if (b.action === 'verify') {
      const raw = await cmd('GET', 'pending:' + email);
      if (!raw) return fail(404, 'Kod wygasł. Zacznij rejestrację od nowa.');
      const p = JSON.parse(raw), code = String(b.code || '').replace(/\D/g, '');
      const ok = code.length === 6 && crypto.timingSafeEqual(Buffer.from(codeHash(email, code, p.salt)), Buffer.from(p.hash));
      if (!ok) {
        p.tries++;
        if (p.tries >= MAX_TRIES) { await cmd('DEL', 'pending:' + email); return fail(429, 'Zbyt wiele błędnych kodów. Zacznij rejestrację od nowa.'); }
        await cmd('SET', 'pending:' + email, JSON.stringify(p), 'EX', OTP_TTL);
        return fail(400, `Zły kod. Pozostało prób: ${MAX_TRIES - p.tries}.`);
      }
      const created = await cmd('SET', 'user:' + email, JSON.stringify({ email, pass: p.pass, createdAt: new Date().toISOString() }), 'NX');
      await cmd('DEL', 'pending:' + email);
      if (created === 'OK') await cmd('SADD', 'users', email); // lista kont widoczna w panelu admina
      if (created !== 'OK') return fail(409, 'Konto z tym adresem już istnieje. Zaloguj się.');
      res.setHeader('Set-Cookie', await U.createSession(email));
      return res.status(200).json({ ok: true, user: { email } });
    }

    if (b.action === 'login') {
      if (Number(await cmd('GET', 'rl:login:' + email)) >= 8 || Number(await cmd('GET', 'rl:loginip:' + ip)) >= 40) return fail(429, 'Za dużo nieudanych prób. Spróbuj za 15 minut.');
      const raw = await cmd('GET', 'user:' + email);
      const account = raw ? JSON.parse(raw) : null;
      const ok = U.verifyPassword(String(b.password || '').slice(0, 100), account ? account.pass : null);
      if (!ok) { await U.bump('rl:login:' + email, 900); await U.bump('rl:loginip:' + ip, 900); await wait(300); return fail(401, 'Zły e-mail lub hasło.'); }
      await cmd('DEL', 'rl:login:' + email);
      if (account.blocked) return fail(403, 'To konto zostało zablokowane. Skontaktuj się z obsługą sklepu.');
      res.setHeader('Set-Cookie', await U.createSession(email));
      return res.status(200).json({ ok: true, user: { email } });
    }
    return fail(400, 'Nieznana akcja');
  } catch (e) { console.error(e); return res.status(500).json({ error: 'Błąd serwera' }); }
};
