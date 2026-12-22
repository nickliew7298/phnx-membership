// api/send-otp.js
// POST { phone: "+6738888888" }
// Always sends a fresh code, regardless of PIN status — this is also the
// endpoint the "forgot PIN / use WhatsApp code instead" link calls.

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

  try {
    await sendOtpFor(phone);
  } catch (err) {
    console.error("[send-otp] WhatsApp send failed:", err.message);
    return res.status(502).json({ error: "Could not send the code over WhatsApp. Please try again shortly." });
  }

  return res.status(200).json({ ok: true, message: "Code sent" });
};
