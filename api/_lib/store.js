// Dostęp do danych w Redis: produkty, kategorie, promocje, ustawienia strony, użytkownicy, zamówienia.
const { cmd } = require('./redis');
const C = require('./catalog');
const { nowIso } = require('./pricing');
const { DEFAULT_SITE, sanitize } = require('./site');

const parse = raw => { if (!raw) return null; try { return JSON.parse(raw); } catch { return null; } };

async function mget(keys) {
  const out = [];
  for (let i = 0; i < keys.length; i += 200) out.push(...(await cmd('MGET', ...keys.slice(i, i + 200))));
  return out;
}

// Pierwsze użycie: produkty startowe trafiają do bazy (SET NX, więc bezpiecznie przy równoległych żądaniach).
async function getProducts() {
  let list = parse(await cmd('GET', 'products'));
  if (!Array.isArray(list)) {
    const at = nowIso();
    list = C.SEED.map(p => ({ ...p, available: true, isNew: false, hist: [{ at, price: p.price }] }));
    if ((await cmd('SET', 'products', JSON.stringify(list), 'NX')) !== 'OK') list = parse(await cmd('GET', 'products')) || list;
  }
  return list;
}
const saveProducts = list => cmd('SET', 'products', JSON.stringify(list));

async function getCategories() {
  let list = parse(await cmd('GET', 'categories'));
  if (!Array.isArray(list)) {
    list = C.CATEGORIES.map(c => ({ ...c }));
    if ((await cmd('SET', 'categories', JSON.stringify(list), 'NX')) !== 'OK') list = parse(await cmd('GET', 'categories')) || list;
  }
  return list;
}
const saveCategories = list => cmd('SET', 'categories', JSON.stringify(list));

async function getPromos() { const l = parse(await cmd('GET', 'promos')); return Array.isArray(l) ? l : []; }
const savePromos = list => cmd('SET', 'promos', JSON.stringify(list));

async function getSite() { return sanitize(parse(await cmd('GET', 'site')), DEFAULT_SITE); }
const saveSite = s => cmd('SET', 'site', JSON.stringify(s));

async function loadOrders(max = 2000) {
  const ids = await cmd('LRANGE', 'orders', 0, max - 1);
  if (!ids.length) return [];
  return (await mget(ids.map(i => 'order:' + i))).map(parse).filter(Boolean);
}

// Konta założone przed wprowadzeniem panelu nie są w zbiorze "users", więc jednorazowo je dopisujemy (SCAN).
async function syncUsers() {
  if ((await cmd('GET', 'users:synced')) === '1') return;
  let cursor = '0';
  do {
    const r = await cmd('SCAN', cursor, 'MATCH', 'user:*', 'COUNT', 500);
    cursor = String(r[0]);
    if (r[1].length) await cmd('SADD', 'users', ...r[1].map(k => k.slice(5)));
  } while (cursor !== '0');
  await cmd('SET', 'users:synced', '1');
}
async function loadUsers() {
  await syncUsers();
  const emails = await cmd('SMEMBERS', 'users');
  if (!emails.length) return [];
  return (await mget(emails.map(e => 'user:' + e))).map(parse).filter(Boolean);
}

module.exports = { parse, mget, getProducts, saveProducts, getCategories, saveCategories, getPromos, savePromos, getSite, saveSite, loadOrders, syncUsers, loadUsers };
