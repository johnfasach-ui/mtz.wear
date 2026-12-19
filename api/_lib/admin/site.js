// Zarządzanie stroną: baner, teksty, komunikat, aktualna akcja, widoczność sekcji, stopka.
const S = require('../store');
const { sanitize, DEFAULT_SITE } = require('../site');

module.exports = async (req, res) => {
  if (req.method === 'GET') return res.status(200).json({ site: await S.getSite(), defaults: DEFAULT_SITE });
  const b = req.body || {};
  if (b.action === 'reset') { await S.saveSite(DEFAULT_SITE); return res.status(200).json({ ok: true, site: DEFAULT_SITE }); }
  if (b.action !== 'save') return res.status(400).json({ error: 'Nieznana akcja' });
  const site = sanitize(b.site, DEFAULT_SITE);
  await S.saveSite(site);
  return res.status(200).json({ ok: true, site });
};
