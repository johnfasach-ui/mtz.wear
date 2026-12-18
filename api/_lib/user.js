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
async function createSession(email) {
  const t = crypto.randomBytes(32).toString('hex');
  await cmd('SET', sessKey(t), email, 'EX', SESSION_TTL);
  return `mtz_user=${t}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL}`;
}
const tokenOf = req => (/(?:^|;\s*)mtz_user=([a-f0-9]{64})/.exec(req.headers.cookie || '') || [])[1];
async function userOf(req) { const t = tokenOf(req); return t ? await cmd('GET', sessKey(t)) : null; }
async function endSession(req) { const t = tokenOf(req); if (t) await cmd('DEL', sessKey(t)); }
const clearCookie = () => 'mtz_user=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';

// simple fixed-window counter; returns the new count
async function bump(key, ttl) { const n = await cmd('INCR', key); if (n === 1) await cmd('EXPIRE', key, ttl); return n; }
const ipOf = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
module.exports = { normEmail, EMAIL_RE, sha, hashPassword, verifyPassword, createSession, userOf, endSession, clearCookie, bump, ipOf };
