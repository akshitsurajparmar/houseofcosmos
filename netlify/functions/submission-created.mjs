// Runs automatically on every Netlify form submission (event name: submission-created).
// Its only job: put the enquiry into Brevo (list "HoC enquiries", id 3) with the details as contact attributes.
// Brevo does the rest: the instant reply email, the day 1, 3 and 7 follow-ups, and stopping them when someone replies.
// The team alert is Netlify's own form notification, which already exists, so it is not duplicated here.
// Needs one Netlify environment variable: BREVO_API_KEY. Without it the function does nothing, so it is safe to deploy first.
// A phone-only enquiry (no email) is stored under <digits>@phone.invalid so it still counts and can be exported for WhatsApp.

const LIST_ID = Number(process.env.BREVO_ENQUIRY_LIST_ID || 3);

export default async (req) => {
  const key = process.env.BREVO_API_KEY;
  if (!key) return new Response('BREVO_API_KEY not set, skipping', { status: 200 });

  const { payload } = await req.json();
  if (!payload || payload.form_name !== 'enquiry') return new Response('not the enquiry form', { status: 200 });
  const d = payload.data || {};
  if (d['bot-field']) return new Response('spam', { status: 200 });

  const digits = String(d.phone || '').replace(/\D/g, '').slice(-10);
  const email = (d.email || '').trim().toLowerCase() || (digits ? `${digits}@phone.invalid` : '');
  if (!email) return new Response('no contact detail', { status: 200 });

  const [first, ...rest] = String(d.name || '').trim().split(/\s+/);
  const res = await fetch('https://api.brevo.com/v3/contacts', {
    method: 'POST',
    headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      email,
      updateEnabled: true,
      listIds: [LIST_ID],
      attributes: {
        FIRSTNAME: first || '',
        LASTNAME: rest.join(' '),
        SMS: digits ? `91${digits}` : undefined,
        CONFIGURATION: d.configuration || '',
        PROJECT: d.project || '',
        ENQUIRY_PAGE: d.page || '',
        ENQUIRY_MESSAGE: d.message || '',
        HAS_EMAIL: d.email ? 'yes' : 'no',
      },
    }),
  });
  if (!res.ok) console.error('Brevo contact create failed', res.status, await res.text());
  return new Response('ok', { status: 200 });
};
