// api/staff/create-staff.js
// POST { username, pin, name, branch } — admin only. Creates a new
// branch-scoped staff account.

const { getKv } = require("../kv");
const { hashPin } = require("../pin");
const { newStaffAccount, publicStaffAccount } = require("../staffAccount");
const { requireAdmin } = require("../requireAdmin");
const { isValidBranch, BRANCHES } = require("../branches");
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

  const { username, pin, name, branch } = req.body || {};
  const cleanUsername = String(username || "").trim().toLowerCase();
  const cleanPin = String(pin || "").trim();

  if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUsername)) {
    return res.status(400).json({ error: "Username must be 3-32 characters: letters, numbers, _ . -" });
  }
  if (!/^\d{4,6}$/.test(cleanPin)) {
    return res.status(400).json({ error: "PIN must be 4 to 6 digits." });
  }
  if (!isValidBranch(branch)) {
    return res.status(400).json({
      error: `Branch must be one of: ${BRANCHES.map((b) => b.id).join(", ")}`,
    });
  }

  const kv = await getKv();
  const accountKey = `staff:${cleanUsername}`;
  const existing = await kv.get(accountKey);
  if (existing) return res.status(409).json({ error: "That username is already taken." });

  const account = newStaffAccount({
    username: cleanUsername,
    pinHash: hashPin(cleanPin),
    role: "staff",
    branch,
    name: name || "",
  });

  await kv.set(accountKey, account);
  await kv.rpush("staffindex:usernames", cleanUsername);
  await logActivity({ type: "staff_created", username: cleanUsername, branch, by: admin.username });

  return res.status(200).json({ ok: true, account: publicStaffAccount(account) });
};
