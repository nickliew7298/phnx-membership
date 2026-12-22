// api/login-pin.js
// POST { phone, pin }
// Fast returning-customer login once a PIN is set. Locks out after 5 wrong
// attempts for 15 minutes (a 4-digit PIN only has 10,000 combinations, so
// this matters more than it did for the one-time WhatsApp code).

const { getKv } = require("../lib/kv");
const { verifyPin } = require("../lib/pin");
const { createSession, setSessionCookie } = require("../lib/session");
const { publicAccount } = require("../lib/account");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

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
  const pin = String((req.body && req.body.pin) || "").trim();
  if (!phone || !pin) {
    return res.status(400).json({ error: "Phone and PIN are both required." });
  }

  const kv = await getKv();
  const accountKey = `account:${phone}`;
  const account = await kv.get(accountKey);

  if (!account || !account.pinHash) {
    return res.status(400).json({
      error: "No PIN is set up for this number yet. Please use the code sent via WhatsApp instead.",
    });
  }

  if (account.pinLockedUntil && Date.now() < account.pinLockedUntil) {
    const minsLeft = Math.ceil((account.pinLockedUntil - Date.now()) / 60000);
    return res.status(429).json({
      error: `Too many incorrect PIN attempts. Please try again in ${minsLeft} minute(s), or sign in with a WhatsApp code instead.`,
    });
  }

  if (!verifyPin(pin, account.pinHash)) {
    account.pinAttempts = (account.pinAttempts || 0) + 1;
    if (account.pinAttempts >= MAX_PIN_ATTEMPTS) {
      account.pinLockedUntil = Date.now() + LOCKOUT_MS;
      account.pinAttempts = 0;
    }
    await kv.set(accountKey, account);
    return res.status(400).json({ error: "That PIN doesn't match. Please try again." });
  }

  account.pinAttempts = 0;
  account.pinLockedUntil = null;
  await kv.set(accountKey, account);

  const token = await createSession(phone);
  setSessionCookie(res, token);

  return res.status(200).json({ ok: true, account: publicAccount(account) });
};
