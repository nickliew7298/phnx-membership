// api/set-pin.js
// POST { pin: "1234" }  (requires an active session cookie — set right
// after a successful OTP login, so only the signed-in phone can set its own
// PIN; there is no phone field in the body on purpose).

const { getKv } = require("../lib/kv");
const { getSessionPhone } = require("../lib/session");
const { hashPin } = require("../lib/pin");
const { publicAccount } = require("../lib/account");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const session = await getSessionPhone(req);
  if (!session) {
    return res.status(401).json({ error: "Please sign in again before setting a PIN." });
  }

  const pin = String((req.body && req.body.pin) || "").trim();
  if (!/^\d{4,6}$/.test(pin)) {
    return res.status(400).json({ error: "PIN must be 4 to 6 digits." });
  }

  const kv = await getKv();
  const accountKey = `account:${session.phone}`;
  const account = await kv.get(accountKey);
  if (!account) return res.status(404).json({ error: "Account not found." });

  account.pinHash = hashPin(pin);
  account.pinAttempts = 0;
  account.pinLockedUntil = null;
  await kv.set(accountKey, account);

  return res.status(200).json({ ok: true, account: publicAccount(account) });
};
