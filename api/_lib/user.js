const crypto = require('crypto');
const { cmd } = require('./redis');

const SESSION_TTL = 30 * 24 * 3600;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
const normEmail = e => String(e || '').trim().toLowerCase().slice(0, 150);
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function hashPassword(p) {
  const salt = crypto.randomBytes(16);
  return salt.toString('hex') + ':' + crypto.scryptSync(p, salt, 32).toString('hex');
}
function verifyPassword(p, stored) {
  const [s, h] = (stored || '00:00').split(':');
  const calc = crypto.scryptSync(p, Buffer.from(s, 'hex'), 32), real = Buffer.from(h, 'hex');
  return Boolean(stored) && real.length === calc.length && crypto.timingSafeEqual(calc, real);
}
const sessKey = t => 'usess:' + sha(t);
const sessList = email => 'usl:' + email; // lista sesji konta: pozwala je unieważnić przy blokadzie/usunięciu
async function createSession(email) {
  const t = crypto.randomBytes(32).toString('hex');
  await cmd('SET', sessKey(t), email, 'EX', SESSION_TTL);
  await cmd('SADD', sessList(email), sessKey(t));
  await cmd('EXPIRE', sessList(email), SESSION_TTL);
  return `mtz_user=${t}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL}`;
}
async function killSessions(email) {
  const keys = await cmd('SMEMBERS', sessList(email));
  if (keys.length) await cmd('DEL', ...keys);
  await cmd('DEL', sessList(email));
}
const tokenOf = req => (/(?:^|;\s*)mtz_user=([a-f0-9]{64})/.exec(req.headers.cookie || '') || [])[1];

// Sesja + aktualny stan konta. Konto usunięte = brak sesji; konto zablokowane = { blocked: true }.
async function sessionUser(req) {
  const t = tokenOf(req);
  if (!t) return null;
  const email = await cmd('GET', sessKey(t));
  if (!email) return null;
  const raw = await cmd('GET', 'user:' + email);
  if (!raw) { await cmd('DEL', sessKey(t)); return null; }
  let u; try { u = JSON.parse(raw); } catch { return null; }
  return { email, blocked: Boolean(u.blocked) };
}
// Zwraca e-mail tylko dla istniejącego i niezablokowanego konta.
async function userOf(req) { const s = await sessionUser(req); return s && !s.blocked ? s.email : null; }
async function endSession(req) { const t = tokenOf(req); if (t) await cmd('DEL', sessKey(t)); }
const clearCookie = () => 'mtz_user=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';

// simple fixed-window counter; returns the new count
async function bump(key, ttl) { const n = await cmd('INCR', key); if (n === 1) await cmd('EXPIRE', key, ttl); return n; }
const ipOf = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
module.exports = { normEmail, EMAIL_RE, sha, hashPassword, verifyPassword, createSession, killSessions, sessionUser, userOf, endSession, clearCookie, bump, ipOf };
