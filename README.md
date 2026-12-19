# MTZ shop

Statyczny sklep (`index.html`) + funkcje Vercel (`api/`) + panel administratora `/admin`.

## Wdrożenie (GitHub → Vercel)
1. Wrzuć folder do repozytorium GitHub i zaimportuj je w Vercel (Framework: *Other*, bez komendy build).
2. W Vercel: **Storage / Marketplace → Upstash for Redis** → podłącz do projektu (ustawia `KV_REST_API_*` automatycznie).
3. W **Settings → Environment Variables** dodaj zmienne z `.env.example` (EmailJS; `ADMIN_PASSWORD` opcjonalnie). Zrób redeploy.
4. EmailJS: w szablonie użyj `{{email}}`, `{{order_id}}`, `{{status}}`, `{{message}}`; „To Email” = `{{email}}`, „From Name” = MTZ. W *Account → Security* włącz „Allow EmailJS API for non-browser applications”.

## Panel administratora (`/admin`)
Wszystkim zarządzasz z przeglądarki, bez edycji kodu:

| Zakładka | Co robi |
|---|---|
| **Dashboard** | liczba zamówień (wszystkie / nowe), użytkownicy, aktywne produkty i promocje, łączna wartość zamówień, ostatnie zamówienia i rejestracje (dane z bazy) |
| **Zamówienia** | wyszukiwarka, filtr statusu, zmiana statusu + e-mail do klienta, usuwanie |
| **Użytkownicy** | lista i wyszukiwarka kont, podgląd, data rejestracji, historia zamówień, edycja (imię, telefon, notatka), blokada/odblokowanie, usuwanie (zamówienia zostają) |
| **Produkty** | dodawanie, edycja, usuwanie, nazwa, opis, cena, zdjęcia (upload z komputera), kategorie, rozmiary, dostępność, oznaczenie „nowość”, kolejność |
| **Promocje** | produkt, cena promocyjna lub rabat %, data i godzina startu i końca, włącznik |
| **Zarządzanie stroną** | baner, tekst nagłówka, komunikat, informacja o akcji promocyjnej, widoczność sekcji, stopka |
| **Ustawienia** | status integracji, zmiana hasła admina, pobranie kopii danych (JSON) |

### Promocje
- Czas podajesz w czasie polskim (Europe/Warsaw). Promocja **włącza się i kończy sama** o podanej godzinie; minuta zakończenia jest wliczona (23:59 = do 23:59:59).
- Przed startem promocja jest niewidoczna dla klientów. Po końcu cena wraca do standardowej bez żadnej ręcznej akcji.
- Cenę liczy **serwer** (`api/_lib/pricing.js`) i to ona trafia do zamówienia. Klient nie może jej zmienić w przeglądarce. Jeśli cena zmieni się w trakcie składania zamówienia, klient dostaje komunikat i nowe podsumowanie.
- Sklep pokazuje „PROMOCJA −X%”, przekreśloną starą cenę, cenę promocyjną i **najniższą cenę z 30 dni przed obniżką** (liczoną z historii zmian ceny i wcześniejszych promocji produktu). Jeżeli cena promocyjna nie jest niższa od tej ceny, sklep nie pokazuje rabatu procentowego (panel ostrzega o tym przy zapisie).

### Gdzie są dane (Upstash Redis)
`products`, `categories`, `promos`, `site`, `pimg:<id>:<f|b>` (zdjęcia), `users` (zbiór e-maili), `user:<email>`, `order:<id>`, `orders`, `admin:pw` (hasło ustawione w panelu). Przy pierwszym uruchomieniu produkty są wczytywane z `api/_lib/catalog.js` (7 produktów startowych), a dalej żyją w bazie.

### Bezpieczeństwo
- Każde żądanie panelu (`/api/admin-api`, zamówienia, statusy) sprawdza sesję administratora po stronie serwera.
- Konto zablokowane: nie zaloguje się, istniejące sesje są unieważniane, nie złoży zamówienia. Konto usunięte traci sesje.
- Logowanie admina ma limit prób (10 / 15 min). Zdjęcia są weryfikowane po zawartości (WebP/JPEG/PNG), nie po nazwie.
- Hasło admina: hasło ustawione w panelu > zmienna `ADMIN_PASSWORD` > domyślne wbudowane. Zapomniane hasło z panelu resetujesz, usuwając klucz `admin:pw` w Upstash.

## Jak to działa (zamówienia i e-maile)
- Nowe zamówienie (`POST /api/orders`) zapisuje się ze statusem „Oczekuje na płatność” i wysyła pierwszy e-mail. Ceny liczy serwer na podstawie produktów i promocji z bazy.
- Teksty wiadomości o statusach: `api/_lib/statuses.js`.
- Dane kart i kody BLIK nigdy nie trafiają na serwer (płatność nadal jest symulowana).
- Gdy `/api/catalog` nie odpowiada, sklep pokazuje produkty wbudowane w `index.html` (zapas).
