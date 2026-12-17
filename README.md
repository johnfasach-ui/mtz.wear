# MTZ shop

Statyczny sklep (`index.html`) + funkcje Vercel (`api/`) + panel `/admin`.

## Wdrożenie (GitHub → Vercel)
1. Wrzuć folder do repozytorium GitHub i zaimportuj je w Vercel (Framework: *Other*, bez komendy build).
2. W Vercel: **Storage / Marketplace → Upstash for Redis** → podłącz do projektu (ustawia `KV_REST_API_*` automatycznie).
3. W **Settings → Environment Variables** dodaj zmienne z `.env.example` (EmailJS; `ADMIN_PASSWORD` opcjonalnie). Zrób redeploy.
4. EmailJS: w szablonie użyj `{{email}}`, `{{order_id}}`, `{{status}}`, `{{message}}`; „To Email” = `{{email}}`, „From Name” = MTZ. W *Account → Security* włącz „Allow EmailJS API for non-browser applications”.

## Jak to działa
- Nowe zamówienie (`POST /api/orders`) zapisuje się ze statusem „Oczekuje na płatność” i wysyła pierwszy e-mail. Ceny liczy serwer na podstawie `api/_lib/catalog.js`, więc przy zmianie cen zmień je też tam.
- Panel `/admin`: logowanie hasłem (domyślne wbudowane jako hash; zmienna ADMIN_PASSWORD je nadpisuje), lista zamówień, zmiana statusu + e-mail do klienta (można odznaczyć wysyłkę). Teksty wiadomości: `api/_lib/statuses.js`.
- Dane kart i kody BLIK nigdy nie trafiają na serwer (płatność nadal jest symulowana).
