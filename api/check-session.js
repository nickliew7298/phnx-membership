// api/check-session.js
// GET — reads the phnx_session cookie, if any. Called on page load so a
// returning customer on the same device skips straight to their account,
// no phone/PIN/OTP step at all ("stay logged in").

const { getKv } = require("../lib/kv");
const { getSessionPhone } = require("../lib/session");
const { publicAccount } = require("../lib/account");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const session = await getSessionPhone(req);
  if (!session) return res.status(401).json({ error: "Not signed in." });

  const kv = await getKv();
  const account = await kv.get(`account:${session.phone}`);
  if (!account) return res.status(401).json({ error: "Not signed in." });

  return res.status(200).json({ ok: true, account: publicAccount(account) });
};
