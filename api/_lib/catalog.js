// Dane startowe sklepu (seed). Po pierwszym uruchomieniu produkty i kategorie żyją w bazie
// (klucze "products" i "categories") i są zarządzane z panelu /admin, bez edycji kodu.
// Serwer nigdy nie ufa cenom z przeglądarki: cena zamówienia jest liczona z bazy (patrz pricing.js).
const ALL6 = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const SIZES = [...ALL6, 'OS']; // OS = rozmiar uniwersalny

const SEED = [
  { id: 'hoodie', name: 'Bluza zip „Star”', price: 19999, cat: 'hoodie', ar: '796/1122', desc: 'Czarna bluza z kapturem na suwak, sprany efekt, haft MTZ na kapturze i duża ośmioramienna gwiazda na plecach.' },
  { id: 'hoodie2', name: 'Bluza zip „Nova”', price: 19999, cat: 'hoodie', ar: '720/964', desc: 'Sprana czerń, suwak z gwiazdą, mały haft MTZ na piersi i duża postrzępiona gwiazda na plecach.' },
  { id: 'tee', name: 'Koszulka „Star”', price: 7599, cat: 'tee', ar: '734/1122', desc: 'Ciężka koszulka oversize, sprana czerń, haft MTZ przy karku i postrzępiona gwiazda na plecach.' },
  { id: 'tee2', name: 'Koszulka „Cross”', price: 7599, cat: 'tee', ar: '720/900', desc: 'Sprana czerń, haft MTZ na przodzie i długi krzyż z gwiazdą wyhaftowany na plecach.' },
  { id: 'tee3', name: 'Koszulka „Compass”', price: 7599, cat: 'tee', ar: '720/900', desc: 'Duża haftowana gwiazda z przodu i mały haft MTZ, na plecach pionowy napis i mała gwiazda.' },
  { id: 'pants', name: 'Spodnie dresowe „Star”', price: 12099, cat: 'pants', ar: '720/899', desc: 'Luźne spodnie dresowe ze ściągaczami, sprana czerń, haft MTZ i gwiazdy na nogawkach, kieszeń z tyłu.' },
  { id: 'shorts', name: 'Szorty „Star”', price: 7599, cat: 'shorts', ar: '720/899', desc: 'Szorty dresowe w sprany czarny, gwiazdy na bokach, haft MTZ z przodu i na tylnej kieszeni.' },
].map(p => ({ ...p, sizes: [...ALL6] }));

const CATEGORIES = [
  { key: 'hoodie', name: 'Bluzy' },
  { key: 'tee', name: 'Koszulki' },
  { key: 'pants', name: 'Spodnie' },
  { key: 'shorts', name: 'Szorty' },
];

// Zgodność wsteczna ze starym formatem { id: {name, price} } (nieużywane przez nowy kod).
const PRODUCTS = Object.fromEntries(SEED.map(p => [p.id, { name: p.name, price: p.price }]));
const SHIPPING = { locker: { name: 'Paczkomat InPost 24/7', price: 1299 }, courier: { name: 'Kurier', price: 1699 } };
const PAYMENTS = { blik: 'BLIK', card: 'Karta', p24: 'Przelewy24' };
module.exports = { PRODUCTS, SEED, CATEGORIES, SIZES, SHIPPING, PAYMENTS };
