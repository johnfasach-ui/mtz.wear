// Wysyła kod rejestracyjny osobnym szablonem EmailJS (zmienne: {{email}}, {{code}}).
// Template ID bierzemy z EMAILJS_REGISTER_TEMPLATE_ID. Service ID i klucze są wspólne z powiadomieniami o zamówieniach.
async function sendCode(email, code) {
  const env = process.env;
  const missing = ['EMAILJS_SERVICE_ID', 'EMAILJS_REGISTER_TEMPLATE_ID', 'EMAILJS_PUBLIC_KEY', 'EMAILJS_PRIVATE_KEY'].filter(k => !env[k]);
  if (missing.length) return { ok: false, config: true, error: 'Brak konfiguracji EmailJS: ' + missing.join(', ') };
  try {
    const r = await fetch(env.EMAILJS_API_URL || 'https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: env.EMAILJS_SERVICE_ID,
        template_id: env.EMAILJS_REGISTER_TEMPLATE_ID,
        user_id: env.EMAILJS_PUBLIC_KEY,
        accessToken: env.EMAILJS_PRIVATE_KEY,
        template_params: { email, code },
      }),
    });
    if (!r.ok) return { ok: false, error: `EmailJS ${r.status}: ${(await r.text()).slice(0, 200)}` };
    return { ok: true };
  } catch (e) { return { ok: false, error: 'EmailJS: ' + e.message }; }
}
module.exports = { sendCode };
