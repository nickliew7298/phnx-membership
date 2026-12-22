// api/staff/login.js
// POST { username, pin }
// Staff/admin login — separate from the customer login entirely (own
// cookie, own KV records). Locks out for 15 minutes after 5 wrong tries,
// same protection pattern as the customer PIN login.

const { getKv } = require("../../lib/kv");
const { verifyPin } = require("../../lib/pin");
const { createStaffSession, setStaffSessionCookie } = require("../../lib/staffSession");
const { publicStaffAccount } = require("../../lib/staffAccount");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const username = String((req.body && req.body.username) || "").trim().toLowerCase();
  const pin = String((req.body && req.body.pin) || "").trim();
  if (!username || !pin) return res.status(400).json({ error: "Username and PIN are both required." });

  const kv = await getKv();
  const accountKey = `staff:${username}`;
  const account = await kv.get(accountKey);

  if (!account) {
    return res.status(400).json({ error: "That username doesn't match any staff account." });
  }

  if (account.active === false) {
    return res.status(403).json({ error: "This account has been deactivated. Please check with the admin." });
  }

  if (account.pinLockedUntil && Date.now() < account.pinLockedUntil) {
    const minsLeft = Math.ceil((account.pinLockedUntil - Date.now()) / 60000);
    return res.status(429).json({ error: `Too many incorrect attempts. Please try again in ${minsLeft} minute(s).` });
  }

  if (!verifyPin(pin, account.pinHash)) {
    account.pinAttempts = (account.pinAttempts || 0) + 1;
    if (account.pinAttempts >= MAX_ATTEMPTS) {
      account.pinLockedUntil = Date.now() + LOCKOUT_MS;
      account.pinAttempts = 0;
    }
    await kv.set(accountKey, account);
    return res.status(400).json({ error: "That PIN doesn't match. Please try again." });
  }

  account.pinAttempts = 0;
  account.pinLockedUntil = null;
  await kv.set(accountKey, account);

  const token = await createStaffSession(username);
  setStaffSessionCookie(res, token);

  return res.status(200).json({ ok: true, account: publicStaffAccount(account) });
};
