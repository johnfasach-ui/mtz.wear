// Source of truth for prices: the server never trusts prices sent by the browser.
// Keep in sync with PRODUCTS in index.html.
const PRODUCTS = {
  hoodie: { name: 'Bluza zip „Star”', price: 19999 },
  hoodie2: { name: 'Bluza zip „Nova”', price: 19999 },
  tee: { name: 'Koszulka „Star”', price: 7599 },
  tee2: { name: 'Koszulka „Cross”', price: 7599 },
  tee3: { name: 'Koszulka „Compass”', price: 7599 },
  pants: { name: 'Spodnie dresowe „Star”', price: 12099 },
  shorts: { name: 'Szorty „Star”', price: 7599 },
};
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const SHIPPING = { locker: { name: 'Paczkomat InPost 24/7', price: 1299 }, courier: { name: 'Kurier', price: 1699 } };
const PAYMENTS = { blik: 'BLIK', card: 'Karta', p24: 'Przelewy24' };
module.exports = { PRODUCTS, SIZES, SHIPPING, PAYMENTS };
