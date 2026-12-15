// Runs automatically on every Netlify form submission (event name: submission-created).
// 1. Sends the buyer an instant, plain-language reply (only if they gave an email).
// 2. Sends the team an alert with every detail, so no enquiry sits unseen.
// Needs these Netlify environment variables (Site configuration > Environment variables):
//   BREVO_API_KEY    Brevo API key (transactional email)
//   HOC_SENDER_EMAIL an address on a Brevo-authenticated domain, e.g. contact@houseofcosmos.co
//   HOC_ALERT_EMAILS comma-separated team addresses that get the alert
// If BREVO_API_KEY is missing the function does nothing, so it is safe to deploy first.

const BREVO = 'https://api.brevo.com/v3/smtp/email';
const WHATSAPP = 'https://wa.me/919920279296?text=Hi%2C%20I%27m%20interested%20in%20Trividh';
const PHONE = '+91 99202 79296';
const RERA = 'P51700077697';

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const buyerHtml = (name) => `
<div style="font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#161F1A;max-width:560px">
  <p>Hi ${esc(name) || 'there'},</p>
  <p>Thank you for your interest in Trividh. We have your details, and someone from our team will call you shortly.</p>
  <p>While you wait, here is what Trividh is: a 35-storey tower in Naupada, Thane West, designed by architect Ar. Akshit Suraj Parmar. It reuses 90% of its grey and rainwater, and the facade carries nesting spaces for birds.</p>
  <p>If you would rather talk now, message us on WhatsApp and a real person will reply: <a href="${WHATSAPP}">chat on WhatsApp</a>, or call ${PHONE}.</p>
  <p>It helps to know which home type and budget you have in mind, so reply to this email with those two lines if you like. There is no obligation.</p>
  <p>Warm regards,<br>House of Cosmos<br>The next chapter of the Cosmos legacy, homes for 20,000+ families since 2000</p>
  <p style="font-size:12px;color:#7a7a7a">Trividh, MahaRERA ${RERA}. You received this because you asked us to contact you on houseofcosmos.co. Reply "stop" and we will not write again. *T&amp;C apply.</p>
</div>`;

const row = (k, v) => `<tr><td style="padding:4px 12px 4px 0;color:#7a7a7a">${k}</td><td>${esc(v) || '-'}</td></tr>`;

export default async (req) => {
  const key = process.env.BREVO_API_KEY;
  if (!key) return new Response('BREVO_API_KEY not set, skipping', { status: 200 });

  const { payload } = await req.json();
  if (!payload || payload.form_name !== 'enquiry') return new Response('not the enquiry form', { status: 200 });
  const d = payload.data || {};
  if (d['bot-field']) return new Response('spam', { status: 200 });

  const sender = { name: 'House of Cosmos', email: process.env.HOC_SENDER_EMAIL || 'contact@houseofcosmos.co' };
  const alertTo = (process.env.HOC_ALERT_EMAILS || '').split(',').map((e) => e.trim()).filter(Boolean).map((email) => ({ email }));
  const send = (body) => fetch(BREVO, { method: 'POST', headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) });

  const jobs = [];
  if (d.email) {
    jobs.push(send({
      sender, to: [{ email: d.email, name: d.name || undefined }],
      replyTo: { email: sender.email, name: 'House of Cosmos' },
      subject: 'We have your enquiry about Trividh',
      htmlContent: buyerHtml((d.name || '').split(' ')[0]),
      tags: ['enquiry-autoreply'],
    }));
  }
  if (alertTo.length) {
    jobs.push(send({
      sender, to: alertTo,
      subject: `New enquiry: ${d.name || 'unknown'}, ${d.phone || 'no phone'}, ${d.configuration || ''}`,
      htmlContent: `<table style="font-family:Helvetica,Arial,sans-serif;font-size:15px">${row('Name', d.name)}${row('Phone', d.phone)}${row('Email', d.email)}${row('Interested in', d.configuration)}${row('Project', d.project)}${row('Message', d.message)}${row('Page', d.page)}${row('Auto-reply sent', d.email ? 'yes' : 'no (no email given, call or WhatsApp them)')}</table><p>Call within the hour: ${esc(d.phone)}</p>`,
      tags: ['enquiry-alert'],
    }));
  }
  const results = await Promise.allSettled(jobs);
  results.forEach((r) => { if (r.status === 'rejected' || (r.value && !r.value.ok)) console.error('Brevo send failed', r.reason || r.value?.status); });
  return new Response('ok', { status: 200 });
};
