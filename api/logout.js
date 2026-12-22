// api/logout.js
// POST — clears the stay-logged-in session, both the cookie and its KV
// record, so the next visit (on this or any device) needs to sign in again.

const { destroySession, clearSessionCookie } = require("../lib/session");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  await destroySession(req);
  clearSessionCookie(res);
  return res.status(200).json({ ok: true });
};
