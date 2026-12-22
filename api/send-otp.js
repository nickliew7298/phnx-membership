// api/send-otp.js
// POST { phone: "+6738888888" }
// Generates a 6-digit code, stores it in KV for 5 minutes, and sends it to
// the customer over WhatsApp.

const { getKv } = require("../lib/kv");
const { sendWhatsAppText } = require("../lib/whatsapp");

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/[^\d+]/g, "");
  if (!digits.startsWith("+")) return null;
  if (digits.length < 8 || digits.length > 16) return null;
  return digits;
}

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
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
  const code = generateOtp();

  await kv.set(`otp:${phone}`, { code, expiresAt: Date.now() + OTP_TTL_MS, attempts: 0 });

  try {
    await sendWhatsAppText(phone, `Your PHNX verification code is ${code}. It expires in 5 minutes.`);
  } catch (err) {
    console.error("[send-otp] WhatsApp send failed:", err.message);
    return res.status(502).json({ error: "Could not send the code over WhatsApp. Please try again shortly." });
  }

  return res.status(200).json({ ok: true, message: "Code sent" });
};
