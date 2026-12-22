// api/staff/list-staff.js
// GET — admin only. Lists every staff/admin account so the dashboard can
// show who exists and offer a deactivate/reactivate toggle per account.

const { getKv } = require("../../lib/kv");
const { requireAdmin } = require("../../lib/requireAdmin");
const { publicStaffAccount } = require("../../lib/staffAccount");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const admin = await requireAdmin(req, res);
  if (!admin) return;

  const kv = await getKv();
  const usernames = await kv.lrange("staffindex:usernames", 0, -1);
  const unique = [...new Set(usernames || [])];

  const accounts = [];
  for (const username of unique) {
    const account = await kv.get(`staff:${username}`);
    if (account) accounts.push(publicStaffAccount(account));
  }

  return res.status(200).json({ ok: true, staff: accounts });
};
