// Ustawienia strony głównej edytowane z panelu (banery, komunikaty, widoczność sekcji).
// Domyślne wartości odtwarzają dokładnie obecny wygląd sklepu.
const DEFAULT_SITE = {
  banner: { enabled: false, text: '', link: '', style: 'red' },
  hero: { tag: 'Drop 001 · Stage Zero', text: '' },
  announcement: { enabled: false, title: '', text: '' },
  action: { enabled: false, title: '', text: '', link: '' },
  sections: { hero: true, advisor: true, support: true },
  footer: 'MTZ © 2026 · prowizoryczny sklep: płatności nie są jeszcze podłączone',
};

const LINK_RE = /^(https:\/\/[^\s"'<>]{1,280}|[#/][A-Za-z0-9_\-/#?=&.%]{0,280})$/;
const STYLES = ['red', 'light', 'dark'];
const txt = (v, n, d) => (typeof v === 'string' ? v.trim().slice(0, n) : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const link = (v, d) => (typeof v === 'string' ? (v.trim() === '' ? '' : LINK_RE.test(v.trim()) ? v.trim() : d) : d);

// Zwraca pełny, bezpieczny obiekt ustawień: nieznane pola są pomijane, błędne zastępowane domyślnymi.
function sanitize(inp, base = DEFAULT_SITE) {
  const i = inp && typeof inp === 'object' ? inp : {};
  const g = k => (i[k] && typeof i[k] === 'object' ? i[k] : {});
  const b = g('banner'), h = g('hero'), a = g('announcement'), ac = g('action'), s = g('sections');
  return {
    banner: { enabled: bool(b.enabled, base.banner.enabled), text: txt(b.text, 200, base.banner.text), link: link(b.link, base.banner.link), style: STYLES.includes(b.style) ? b.style : base.banner.style },
    hero: { tag: txt(h.tag, 80, base.hero.tag), text: txt(h.text, 300, base.hero.text) },
    announcement: { enabled: bool(a.enabled, base.announcement.enabled), title: txt(a.title, 80, base.announcement.title), text: txt(a.text, 600, base.announcement.text) },
    action: { enabled: bool(ac.enabled, base.action.enabled), title: txt(ac.title, 80, base.action.title), text: txt(ac.text, 600, base.action.text), link: link(ac.link, base.action.link) },
    sections: { hero: bool(s.hero, base.sections.hero), advisor: bool(s.advisor, base.sections.advisor), support: bool(s.support, base.sections.support) },
    footer: txt(i.footer, 200, base.footer),
  };
}
module.exports = { DEFAULT_SITE, sanitize };
