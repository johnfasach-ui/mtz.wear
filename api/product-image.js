// Serwuje zdjęcia produktów wgrane z panelu (przechowywane w Redis jako data URL po kompresji w przeglądarce).
const { cmd, configured } = require('./_lib/redis');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!configured()) return res.status(503).json({ error: 'Baza danych nie jest skonfigurowana.' });
  const q = req.query || {};
  const id = String(Array.isArray(q.id) ? q.id[0] : q.id || ''), side = String(Array.isArray(q.s) ? q.s[0] : q.s || '');
  if (!/^[a-z][a-z0-9]{1,23}$/.test(id) || !['f', 'b'].includes(side)) return res.status(400).json({ error: 'Niepoprawne parametry' });
  try {
    const raw = await cmd('GET', `pimg:${id}:${side}`);
    const m = raw && /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(raw);
    if (!m) return res.status(404).json({ error: 'Brak zdjęcia' });
    res.statusCode = 200;
    res.setHeader('Content-Type', m[1]);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // adres zawiera numer wersji (?v=), więc zdjęcie można trzymać w cache bez końca; po zmianie zdjęcia zmienia się adres
    res.setHeader('Cache-Control', q.v ? 'public, max-age=31536000, immutable' : 'public, max-age=300');
    return res.end(Buffer.from(m[2], 'base64'));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Błąd serwera' });
  }
};
