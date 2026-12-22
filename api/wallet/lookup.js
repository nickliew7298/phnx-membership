// api/wallet/lookup.js
// GET ?phone=+6738888888 — any signed-in staff/admin. Shows a customer's
// balance, membership status and recent transaction history at the till.
// Does NOT create an account — only a customer's own sign-in does that.

const { getKv } = require("../../lib/kv");
const { requireStaff } = require("../../lib/requireStaff");
const { publicAccount } = require("../../lib/account");
const { recentTransactions } = require("../../lib/wallet");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/[^\d+]/g, "");
  if (!digits.startsWith("+")) return null;
  if (digits.length < 8 || digits.length > 16) return null;
  return digits;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const staff = await requireStaff(req, res);
  if (!staff) return;

  const url = new URL(req.url, "http://localhost");
  const phone = normalizePhone(url.searchParams.get("phone"));
  if (!phone) return res.status(400).json({ error: "A valid phone number is required." });

  const kv = await getKv();
  const account = await kv.get(`account:${phone}`);
  if (!account) {
    return res.status(404).json({ error: "No account found for that number. Ask the customer to sign in once first." });
  }

  const transactions = await recentTransactions(phone, 10);

  return res.status(200).json({ ok: true, account: publicAccount(account), transactions });
};
