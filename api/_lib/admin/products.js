// Zarządzanie produktami, kategoriami i zdjęciami. Zmiany są od razu widoczne w sklepie (przez /api/catalog).
const crypto = require('crypto');
const { cmd } = require('../redis');
const S = require('../store');
const { SIZES } = require('../catalog');
const { effective, nowIso } = require('../pricing');

const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const bad = (res, code, error) => res.status(code).json({ error, ok: false });
const MAX_IMG = 800000; // znaków data URL (po kompresji w przeglądarce zdjęcie ma ok. 100-300 KB)
const ID_RE = /^[a-z][a-z0-9]{1,23}$/;

function parseImage(data) {
  if (typeof data !== 'string' || data.length > MAX_IMG) return null;
  const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(data);
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  const ok = (m[1] === 'image/webp' && buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP')
    || (m[1] === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    || (m[1] === 'image/png' && buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG');
  return ok ? { mime: m[1], size: buf.length } : null; // sprawdzamy "magic bytes", więc nie da się wgrać SVG/HTML pod postacią zdjęcia
}
const slug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, '').slice(0, 14);
const newId = (name, list) => {
  for (;;) {
    const id = (/^[a-z]/.test(slug(name)) ? slug(name) : 'p' + slug(name)).slice(0, 14) + crypto.randomBytes(2).toString('hex');
    if (ID_RE.test(id) && !list.some(p => p.id === id)) return id;
  }
};

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    const [products, categories, promos] = await Promise.all([S.getProducts(), S.getCategories(), S.getPromos()]);
    const now = Date.now();
    return res.status(200).json({
      categories,
      products: products.map(p => {
        const eff = effective(p, promos, now);
        return { id: p.id, name: p.name, desc: p.desc, cat: p.cat, ar: p.ar, price: p.price, sizes: p.sizes, available: p.available !== false, isNew: Boolean(p.isNew),
          fv: p.fv || null, bv: p.bv || null, currentPrice: eff.price, onPromo: Boolean(eff.promo), priceChanges: (p.hist || []).length };
      }),
      sizes: SIZES,
    });
  }

  const b = req.body || {};
  const act = b.action;

  if (act === 'save') {
    const inp = b.product || {};
    const name = str(inp.name, 80);
    if (name.length < 2) return bad(res, 400, 'Podaj nazwę produktu (min. 2 znaki).');
    const price = Number(inp.price);
    if (!Number.isInteger(price) || price < 1 || price > 10000000) return bad(res, 400, 'Niepoprawna cena.');
    const cats = await S.getCategories();
    if (!cats.some(c => c.key === inp.cat)) return bad(res, 400, 'Wybierz kategorię.');
    const sizes = Array.isArray(inp.sizes) ? SIZES.filter(s => inp.sizes.includes(s)) : [];
    if (!sizes.length) return bad(res, 400, 'Zaznacz co najmniej jeden rozmiar.');
    const list = await S.getProducts();
    const fields = { name, desc: str(inp.desc, 600), cat: inp.cat, sizes, available: inp.available !== false, isNew: Boolean(inp.isNew) };
    let p;
    if (inp.id) {
      p = list.find(x => x.id === inp.id);
      if (!p) return bad(res, 404, 'Nie ma takiego produktu.');
      if (p.price !== price) { p.hist = [...(p.hist || []), { at: nowIso(), price }].slice(-200); p.price = price; } // historia cen: podstawa "najniższej ceny z 30 dni"
      Object.assign(p, fields);
    } else {
      p = { id: newId(name, list), ar: '720/900', price, ...fields, hist: [{ at: nowIso(), price }] };
      list.push(p);
    }
    await S.saveProducts(list);
    return res.status(200).json({ ok: true, id: p.id });
  }

  if (act === 'delete') {
    const list = await S.getProducts();
    if (!list.some(p => p.id === b.id)) return bad(res, 404, 'Nie ma takiego produktu.');
    await S.saveProducts(list.filter(p => p.id !== b.id));
    await S.savePromos((await S.getPromos()).filter(x => x.productId !== b.id));
    await cmd('DEL', `pimg:${b.id}:f`, `pimg:${b.id}:b`);
    return res.status(200).json({ ok: true });
  }

  if (act === 'move') {
    const list = await S.getProducts();
    const i = list.findIndex(p => p.id === b.id), j = i + (b.dir === -1 ? -1 : 1);
    if (i < 0) return bad(res, 404, 'Nie ma takiego produktu.');
    if (j >= 0 && j < list.length) { [list[i], list[j]] = [list[j], list[i]]; await S.saveProducts(list); }
    return res.status(200).json({ ok: true });
  }

  if (act === 'image' || act === 'imageDelete') {
    if (!['f', 'b'].includes(b.side)) return bad(res, 400, 'Niepoprawna strona zdjęcia.');
    const list = await S.getProducts();
    const p = list.find(x => x.id === b.id);
    if (!p) return bad(res, 404, 'Nie ma takiego produktu.');
    const vk = b.side === 'f' ? 'fv' : 'bv';
    if (act === 'imageDelete') { await cmd('DEL', `pimg:${p.id}:${b.side}`); p[vk] = null; }
    else {
      if (!parseImage(b.data)) return bad(res, 400, 'Zdjęcie musi być plikiem WebP, JPEG lub PNG o rozmiarze do ok. 600 KB.');
      await cmd('SET', `pimg:${p.id}:${b.side}`, b.data);
      p[vk] = Date.now();
      if (b.side === 'f' && /^\d{2,5}\/\d{2,5}$/.test(String(b.ar || ''))) p.ar = b.ar;
    }
    await S.saveProducts(list);
    return res.status(200).json({ ok: true, [vk]: p[vk] });
  }

  if (act === 'catSave') {
    const name = str(b.name, 40);
    if (name.length < 2) return bad(res, 400, 'Podaj nazwę kategorii.');
    const cats = await S.getCategories();
    if (b.key) {
      const c = cats.find(x => x.key === b.key);
      if (!c) return bad(res, 404, 'Nie ma takiej kategorii.');
      c.name = name;
    } else {
      let key = slug(name) || 'kat';
      if (!/^[a-z]/.test(key)) key = 'k' + key;
      key = key.slice(0, 12);
      while (cats.some(c => c.key === key)) key = key.slice(0, 10) + crypto.randomBytes(1).toString('hex');
      cats.push({ key, name });
    }
    await S.saveCategories(cats);
    return res.status(200).json({ ok: true, categories: cats });
  }

  if (act === 'catDelete') {
    const [cats, products] = await Promise.all([S.getCategories(), S.getProducts()]);
    if (!cats.some(c => c.key === b.key)) return bad(res, 404, 'Nie ma takiej kategorii.');
    const used = products.filter(p => p.cat === b.key).length;
    if (used) return bad(res, 409, `Nie można usunąć: w tej kategorii jest ${used} produkt(ów). Najpierw przenieś je do innej kategorii.`);
    const next = cats.filter(c => c.key !== b.key);
    await S.saveCategories(next);
    return res.status(200).json({ ok: true, categories: next });
  }

  return bad(res, 400, 'Nieznana akcja');
};
