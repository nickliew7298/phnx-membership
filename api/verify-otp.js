// api/verify-otp.js
// POST { phone: "+6738888888", code: "123456" }
// Checks the code against what send-otp/login-start stored. On a correct
// code, creates the account record if one doesn't exist yet, starts a
// stay-logged-in session (cookie), and tells the front end whether this
// account still needs to set a PIN.

const { getKv } = require("../lib/kv");
const { newAccount, publicAccount } = require("../lib/account");
const { createSession, setSessionCookie } = require("../lib/session");
const { addToAccountIndex } = require("../lib/accountIndex");
const { logActivity } = require("../lib/activityLog");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const MAX_ATTEMPTS = 5;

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
  const code = String((req.body && req.body.code) || "").trim();

  if (!phone || !code) {
    return res.status(400).json({ error: "Phone and code are both required" });
  }

  const kv = await getKv();
  const otpKey = `otp:${phone}`;
  const record = await kv.get(otpKey);

  if (!record) {
    return res.status(400).json({
      error: "No code was requested for this number, or it already expired. Please request a new one.",
    });
  }

  if (Date.now() > record.expiresAt) {
    await kv.del(otpKey);
    return res.status(400).json({ error: "This code has expired. Please request a new one." });
  }

  if (record.attempts >= MAX_ATTEMPTS) {
    await kv.del(otpKey);
    return res.status(429).json({ error: "Too many incorrect attempts. Please request a new code." });
  }

  if (record.code !== code) {
    record.attempts += 1;
    await kv.set(otpKey, record);
    return res.status(400).json({ error: "That code doesn't match. Please check and try again." });
  }

  // Correct code — consume it so it can't be reused, then log the customer in.
  await kv.del(otpKey);

  const accountKey = `account:${phone}`;
  let account = await kv.get(accountKey);
  let isNewAccount = false;

  if (!account) {
    account = newAccount(phone);
    await kv.set(accountKey, account);
    await addToAccountIndex(phone);
    await logActivity({ type: "new_account", phone });
    isNewAccount = true;
  }

  // A correct WhatsApp code proves phone ownership either way, so this is
  // also the moment we start a "stay logged in" session on this device.
  const token = await createSession(phone);
  setSessionCookie(res, token);

  return res.status(200).json({ ok: true, isNewAccount, account: publicAccount(account) });
};
