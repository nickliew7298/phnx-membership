// api/staff/logout.js
const { destroyStaffSession, clearStaffSessionCookie } = require("../../lib/staffSession");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  await destroyStaffSession(req);
  clearStaffSessionCookie(res);
  return res.status(200).json({ ok: true });
};
