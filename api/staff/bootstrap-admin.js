// api/staff/bootstrap-admin.js
// POST { secret, username, pin, name }
// One-time setup: creates THE admin account (there should only ever be
// one). Gated by ADMIN_BOOTSTRAP_SECRET (an env var only you set in
// Vercel) and refuses outright once an admin already exists, so this
// can't be used to create a second one later.

const { getKv } = require("../../lib/kv");
const { hashPin } = require("../../lib/pin");
const { newStaffAccount, publicStaffAccount } = require("../../lib/staffAccount");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  if (!process.env.ADMIN_BOOTSTRAP_SECRET) {
    return res.status(503).json({
      error: "Admin setup isn't configured yet. Add an ADMIN_BOOTSTRAP_SECRET environment variable in Vercel first.",
    });
  }

  const { secret, username, pin, name } = req.body || {};
  if (secret !== process.env.ADMIN_BOOTSTRAP_SECRET) {
    return res.status(403).json({ error: "That setup code is incorrect." });
  }

  const kv = await getKv();
  const alreadyHasAdmin = await kv.get("staff:_hasAdmin");
  if (alreadyHasAdmin) {
    return res.status(409).json({ error: "An admin account already exists. This one-time setup is now closed." });
  }

  const cleanUsername = String(username || "").trim().toLowerCase();
  const cleanPin = String(pin || "").trim();

  if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUsername)) {
    return res.status(400).json({ error: "Username must be 3-32 characters: letters, numbers, _ . -" });
  }
  if (!/^\d{4,6}$/.test(cleanPin)) {
    return res.status(400).json({ error: "PIN must be 4 to 6 digits." });
  }

  const existing = await kv.get(`staff:${cleanUsername}`);
  if (existing) return res.status(409).json({ error: "That username is already taken." });

  const account = newStaffAccount({
    username: cleanUsername,
    pinHash: hashPin(cleanPin),
    role: "admin",
    branch: null,
    name: name || "",
  });

  await kv.set(`staff:${cleanUsername}`, account);
  await kv.set("staff:_hasAdmin", true);
  await kv.rpush("staffindex:usernames", cleanUsername);

  return res.status(200).json({ ok: true, account: publicStaffAccount(account) });
};
