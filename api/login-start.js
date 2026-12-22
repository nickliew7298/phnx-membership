// api/login-start.js
// POST { phone }
// Decides which login path to use: if this number already has a PIN set,
// tell the front end to show the fast PIN field. Otherwise (brand new
// customer, or an existing one who hasn't set a PIN yet) send a WhatsApp
// code the same way send-otp always has.

const { getKv } = require("../lib/kv");
const { sendOtpFor } = require("../lib/otp");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/[^\d+]/g, "");
  if (!digits.startsWith("+")) return null;
  if (digits.length < 8 || digits.length > 16) return null;
  return digits;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const phone = normalizePhone(req.body && req.body.phone);
  if (!phone) {
    return res.status(400).json({
      error: "Please provide a valid phone number in international format, e.g. +6738888888",
    });
  }

  const kv = await getKv();
  const account = await kv.get(`account:${phone}`);

  if (account && account.pinHash) {
    return res.status(200).json({ ok: true, mode: "pin" });
  }

  try {
    await sendOtpFor(phone);
  } catch (err) {
    console.error("[login-start] WhatsApp send failed:", err.message);
    return res.status(502).json({ error: "Could not send the code over WhatsApp. Please try again shortly." });
  }

  return res.status(200).json({ ok: true, mode: "otp" });
};
