const crypto = require('crypto');
const { cmd } = require('./redis');
const TTL = 8 * 3600; // seconds

// Domyślne hasło administratora (przechowywane tylko jako hash scrypt, nie jawnym tekstem).
// Zmienna środowiskowa ADMIN_PASSWORD, jeśli jest ustawiona, ma pierwszeństwo.
const DEFAULT_HASH = '82865d9506f0ffde653981d87ad4c63dcb1fd48abb46898e30f1b94ecdcaf8fb';
const SALT = 'mtz-admin-v1';
const digest = s => crypto.createHash('sha256').update(String(s)).digest();
const sessKey = t => 'session:' + crypto.createHash('sha256').update(t).digest('hex');

function passwordOk(p) {
  if (typeof p !== 'string' || !p || p.length > 200) return false;
  if (process.env.ADMIN_PASSWORD) return crypto.timingSafeEqual(digest(p), digest(process.env.ADMIN_PASSWORD));
  return crypto.timingSafeEqual(crypto.scryptSync(p, SALT, 32), Buffer.from(DEFAULT_HASH, 'hex'));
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
module.exports = { passwordOk, createSession, endSession, clearCookie, isAdmin };

