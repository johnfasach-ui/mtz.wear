// Ustawienia: status integracji i zmiana hasła administratora (bez ujawniania jakichkolwiek sekretów).
const { cmd } = require('../redis');
const { passwordOk, changePassword } = require('../auth');
const { bump, ipOf } = require('../user');
const { TZ, nowIso } = require('../pricing');

const missing = keys => keys.filter(k => !process.env[k]);

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    const mail = missing(['EMAILJS_SERVICE_ID', 'EMAILJS_TEMPLATE_ID', 'EMAILJS_PUBLIC_KEY', 'EMAILJS_PRIVATE_KEY']);
    const otp = missing(['EMAILJS_SERVICE_ID', 'EMAILJS_REGISTER_TEMPLATE_ID', 'EMAILJS_PUBLIC_KEY', 'EMAILJS_PRIVATE_KEY']);
    return res.status(200).json({
      redis: true, timezone: TZ, serverTime: nowIso(),
      orderMail: { ok: !mail.length, missing: mail },
      registerMail: { ok: !otp.length, missing: otp },
      passwordSource: (await cmd('GET', 'admin:pw')) ? 'panel' : process.env.ADMIN_PASSWORD ? 'zmienna ADMIN_PASSWORD' : 'domyślne (wbudowane w kod)',
    });
  }
  const b = req.body || {};
  if (b.action === 'password') {
    const ip = ipOf(req);
    if ((await bump('rl:admpw:' + ip, 900)) > 5) return res.status(429).json({ error: 'Za dużo prób. Spróbuj za 15 minut.' });
    if (!(await passwordOk(b.current))) return res.status(403).json({ error: 'Obecne hasło jest niepoprawne.' });
    const next = String(b.next || '');
    if (next.length < 10 || next.length > 200) return res.status(400).json({ error: 'Nowe hasło musi mieć od 10 do 200 znaków.' });
    await changePassword(next);
    return res.status(200).json({ ok: true });
  }
  return res.status(400).json({ error: 'Nieznana akcja' });
};
