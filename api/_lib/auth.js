const crypto = require('crypto');
const { cmd } = require('./redis');
const TTL = 8 * 3600; // seconds

// Domyślne hasło administratora (przechowywane tylko jako hash scrypt, nie jawnym tekstem).
// Kolejność: hasło ustawione w panelu (Ustawienia) > zmienna ADMIN_PASSWORD > hash wbudowany poniżej.
const DEFAULT_HASH = '1717acf76fef83549ffabf248f8a128a5c44cea9033422156af4ee5d450ef491';
const SALT = 'mtz-admin-v1';
const digest = s => crypto.createHash('sha256').update(String(s)).digest();
const sessKey = t => 'session:' + crypto.createHash('sha256').update(t).digest('hex');
const PW_KEY = 'admin:pw'; // "sól:hash" (scrypt), ustawiane z panelu

async function passwordOk(p) {
  if (typeof p !== 'string' || !p || p.length > 200) return false;
  const custom = await cmd('GET', PW_KEY);
  if (custom) {
    const [s, h] = String(custom).split(':');
    const calc = crypto.scryptSync(p, Buffer.from(s, 'hex'), 32), real = Buffer.from(h, 'hex');
    return real.length === calc.length && crypto.timingSafeEqual(calc, real);
  }
  if (process.env.ADMIN_PASSWORD) return crypto.timingSafeEqual(digest(p), digest(process.env.ADMIN_PASSWORD));
  return crypto.timingSafeEqual(crypto.scryptSync(p, SALT, 32), Buffer.from(DEFAULT_HASH, 'hex'));
}
async function changePassword(next) {
  const salt = crypto.randomBytes(16);
  await cmd('SET', PW_KEY, salt.toString('hex') + ':' + crypto.scryptSync(next, salt, 32).toString('hex'));
}
// Sessions live in Redis (random token in an HttpOnly cookie), so no signing secret has to exist in the repo.
async function createSession() {
  const token = crypto.randomBytes(32).toString('hex');
  await cmd('SET', sessKey(token), '1', 'EX', TTL);
  return `mtz_admin=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${TTL}`;
}
const tokenOf = req => (/(?:^|;\s*)mtz_admin=([a-f0-9]{64})/.exec(req.headers.cookie || '') || [])[1];
async function isAdmin(req) {
  const t = tokenOf(req);
  return Boolean(t) && (await cmd('GET', sessKey(t))) === '1';
}
async function endSession(req) { const t = tokenOf(req); if (t) await cmd('DEL', sessKey(t)); }
const clearCookie = () => 'mtz_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';
module.exports = { passwordOk, changePassword, createSession, endSession, clearCookie, isAdmin };
