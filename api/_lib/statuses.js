const STATUSES = ['Oczekuje na płatność', 'Opłacone', 'W realizacji', 'Wysłane', 'Dostarczone'];
const MESSAGES = {
  'Oczekuje na płatność': 'Dziękujemy za złożenie zamówienia w MTZ! Oczekujemy na Twoją płatność.',
  'Opłacone': 'Twoja płatność została zaksięgowana. Dziękujemy za zamówienie! Przygotowujemy je do realizacji.',
  'W realizacji': 'Twoje zamówienie jest obecnie przygotowywane. Damy Ci znać, gdy zostanie wysłane.',
  'Wysłane': 'Twoje zamówienie zostało wysłane! Dziękujemy za zakupy w MTZ.',
  'Dostarczone': 'Twoje zamówienie zostało dostarczone. Mamy nadzieję, że jesteś zadowolony z zakupów i do zobaczenia przy kolejnym dropie MTZ!',
};
module.exports = { STATUSES, MESSAGES };
