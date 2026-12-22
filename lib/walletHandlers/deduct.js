// api/wallet/deduct.js
// POST { phone, amount, reason?, branch? }
// Any signed-in staff/admin. The correction counterpart to topup.js — takes
// money back out of a customer's wallet (e.g. a staff member fat-fingered a
// top-up amount, or double-charged a customer). Logged as a single negative
// transaction so it shows up clearly in the customer's history, tagged with
// the branch and which staff account did it, same as a top-up. Never lets
// the balance go below $0.

const { getKv } = require("../kv");
const { requireStaff } = require("../requireStaff");
const { publicAccount } = require("../account");
const { appendTransaction } = require("../wallet");
const { isValidBranch, BRANCHES } = require("../branches");
const { logActivity } = require("../activityLog");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/[^\d+]/g, "");
  if (!digits.startsWith("+")) return null;
  if (digits.length < 8 || digits.length > 16) return null;
  return digits;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const staff = await requireStaff(req, res);
  if (!staff) return;

  const phone = normalizePhone(req.body && req.body.phone);
  const amount = Number(req.body && req.body.amount);
  const reason = String((req.body && req.body.reason) || "").trim().slice(0, 200);

  if (!phone) return res.status(400).json({ error: "A valid phone number is required." });
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Enter a deduction amount greater than 0." });
  }

  // A branch-scoped staff account always tags its own branch. An admin
  // isn't tied to one, so they must say which branch this correction is for.
  let branch = staff.branch;
  if (!branch) {
    branch = req.body && req.body.branch;
    if (!isValidBranch(branch)) {
      return res.status(400).json({
        error: `As an admin, pick which branch this is for: ${BRANCHES.map((b) => b.id).join(", ")}`,
      });
    }
  }

  const kv = await getKv();
  const accountKey = `account:${phone}`;
  const account = await kv.get(accountKey);
  if (!account) {
    return res.status(404).json({ error: "No account found for that number." });
  }

  const roundedAmount = Math.round(amount * 100) / 100;
  if (roundedAmount > account.walletBalance) {
    return res.status(400).json({
      error: `Can't deduct $${roundedAmount.toFixed(2)} — current balance is only $${account.walletBalance.toFixed(2)}.`,
    });
  }

  account.walletBalance = Math.round((account.walletBalance - roundedAmount) * 100) / 100;
  await kv.set(accountKey, account);

  const note = reason ? `Correction by ${staff.username}: ${reason}` : `Correction by ${staff.username}`;

  const deductTxn = await appendTransaction(phone, {
    type: "deduct",
    amount: -roundedAmount,
    balanceAfter: account.walletBalance,
    location: branch,
    note,
    staffId: staff.username,
  });

  await logActivity({
    type: "deduct",
    phone,
    amount: roundedAmount,
    reason: reason || null,
    branch,
    staffId: staff.username,
  });

  return res.status(200).json({
    ok: true,
    account: publicAccount(account),
    transactions: [deductTxn],
  });
};
