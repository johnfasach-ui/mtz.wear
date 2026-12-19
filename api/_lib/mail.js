const { MESSAGES } = require('./statuses');

// Template variables expected in EmailJS: {{email}} {{order_id}} {{status}} {{message}}
// (set the template's "To Email" to {{email}} and "From Name" to MTZ in the EmailJS dashboard)
async function sendStatusMail(order, status) {
  const env = process.env;
  const missing = ['EMAILJS_SERVICE_ID', 'EMAILJS_TEMPLATE_ID', 'EMAILJS_PUBLIC_KEY', 'EMAILJS_PRIVATE_KEY'].filter(k => !env[k]);
  if (missing.length) return { ok: false, error: 'Brak konfiguracji EmailJS: ' + missing.join(', ') };
  try {
    const r = await fetch(env.EMAILJS_API_URL || 'https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: env.EMAILJS_SERVICE_ID,
        template_id: env.EMAILJS_TEMPLATE_ID,
        user_id: env.EMAILJS_PUBLIC_KEY,
        accessToken: env.EMAILJS_PRIVATE_KEY,
        template_params: { email: order.customer.email, order_id: order.id, status, message: MESSAGES[status] },
      }),
    });
    if (!r.ok) return { ok: false, error: `EmailJS ${r.status}: ${(await r.text()).slice(0, 200)}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'EmailJS: ' + e.message };
  }
}
module.exports = { sendStatusMail };
