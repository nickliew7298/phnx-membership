// lib/whatsapp.js
// Sends a WhatsApp message via Meta's Cloud API. Until WHATSAPP_TOKEN and
// WHATSAPP_PHONE_NUMBER_ID are set (e.g. before the Meta test number is wired
// up, or while testing locally), this just logs what would have been sent so
// the rest of the flow can still be exercised end to end.
//
// Note on production: this sends free-form text, which Meta allows to a
// small set of registered test recipients during development without any
// approved template. Once this moves to a real, verified number, an OTP
// message like this needs to go through an approved WhatsApp "Authentication"
// template (a separate, usually quicker approval from the general renewal
// reminder template already in the queue) — plain text won't deliver.

async function sendWhatsAppText(toPhone, body) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    console.log(`[whatsapp:mock] to=${toPhone} body="${body}"`);
    return { mocked: true };
  }

  const res = await fetch(`https://graph.facebook.com/v19.0/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: toPhone.replace(/\D/g, ""),
      type: "text",
      text: { body },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`WhatsApp send failed (${res.status}): ${errText}`);
  }

  return res.json();
}

module.exports = { sendWhatsAppText };
