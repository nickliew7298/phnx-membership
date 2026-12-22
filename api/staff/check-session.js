// api/staff/check-session.js
// GET — reads the phnx_staff_session cookie, same "stay logged in" idea
// as the customer side, scoped to the till device.

const { getKv } = require("../../lib/kv");
const { getStaffSession } = require("../../lib/staffSession");
const { publicStaffAccount } = require("../../lib/staffAccount");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const session = await getStaffSession(req);
  if (!session) return res.status(401).json({ error: "Not signed in." });

  const kv = await getKv();
  const account = await kv.get(`staff:${session.username}`);
  if (!account || account.active === false) return res.status(401).json({ error: "Not signed in." });

  return res.status(200).json({ ok: true, account: publicStaffAccount(account) });
};
