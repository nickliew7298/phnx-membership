// api/staff/set-staff-active.js
// POST { username, active: true|false } — admin only. This is "remove"
// and "restore": deactivating blocks that account from logging in without
// deleting its history, and can always be reversed.

const { getKv } = require("../kv");
const { requireAdmin } = require("../requireAdmin");
const { publicStaffAccount } = require("../staffAccount");
const { logActivity } = require("../activityLog");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const admin = await requireAdmin(req, res);
  if (!admin) return;

  const username = String((req.body && req.body.username) || "").trim().toLowerCase();
  const active = !!(req.body && req.body.active);

  if (!username) return res.status(400).json({ error: "Username is required." });
  if (username === admin.username) {
    return res.status(400).json({ error: "You can't deactivate your own admin account." });
  }

  const kv = await getKv();
  const accountKey = `staff:${username}`;
  const account = await kv.get(accountKey);
  if (!account) return res.status(404).json({ error: "No staff account found with that username." });
  if (account.role === "admin") {
    return res.status(400).json({ error: "Admin accounts can't be deactivated here." });
  }

  account.active = active;
  if (active) {
    // Give a reactivated account a clean slate rather than an old lockout.
    account.pinAttempts = 0;
    account.pinLockedUntil = null;
  }
  await kv.set(accountKey, account);
  await logActivity({
    type: active ? "staff_reactivated" : "staff_deactivated",
    username,
    by: admin.username,
  });

  return res.status(200).json({ ok: true, account: publicStaffAccount(account) });
};
