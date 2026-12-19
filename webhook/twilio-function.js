/* Paste into a Twilio Function (Console > Functions and Assets), path /send, visibility PUBLIC.
   Environment variables: WEBHOOK_SECRET (long random text), SMS_FROM (+15551234567),
   WHATSAPP_FROM (+15551234567, optional), WHATSAPP_TEMPLATE_SID (HX..., optional).
   Tick "Add my Twilio credentials" so context.getTwilioClient() works. */
const crypto = require('crypto');
const hash = s => crypto.createHash('sha256').update(String(s)).digest();

exports.handler = async function (context, event, callback) {
  const res = new Twilio.Response();
  res.appendHeader('Access-Control-Allow-Origin', '*');
  res.appendHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.appendHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.appendHeader('Content-Type', 'application/json');
  const reply = (code, body) => { res.setStatusCode(code); res.setBody(body); return callback(null, res); };

  if (event.request.method === 'OPTIONS') return reply(200, {});
  if (event.request.method !== 'POST') return reply(405, { error: 'POST only' });

  const auth = event.request.headers.authorization || '';
  if (!context.WEBHOOK_SECRET || !crypto.timingSafeEqual(hash(auth), hash('Bearer ' + context.WEBHOOK_SECRET)))
    return reply(401, { error: 'Webhook secret does not match' });

  const { channel, to, message, businessName, previewUrl } = event;
  if (!/^\+[1-9]\d{9,14}$/.test(to || '')) return reply(400, { error: 'Bad phone number' });
  if (!message || message.length > 1500) return reply(400, { error: 'Message is empty or too long' });

  try {
    const client = context.getTwilioClient();
    let msg;
    if (channel === 'whatsapp') {
      if (!context.WHATSAPP_FROM) return reply(400, { error: 'WHATSAPP_FROM is not set' });
      const base = { from: 'whatsapp:' + context.WHATSAPP_FROM, to: 'whatsapp:' + to };
      // WhatsApp only allows free text within 24h of the customer messaging you.
      // Outside that window it sends your approved template, NOT the text typed in the dashboard.
      msg = await client.messages.create(context.WHATSAPP_TEMPLATE_SID
        ? { ...base, contentSid: context.WHATSAPP_TEMPLATE_SID, contentVariables: JSON.stringify({ 1: businessName, 2: previewUrl }) }
        : { ...base, body: message });
    } else {
      msg = await client.messages.create({ from: context.SMS_FROM, to, body: message });
    }
    return reply(200, { ok: true, sid: msg.sid });
  } catch (e) {
    return reply(502, { error: e.message });
  }
};
