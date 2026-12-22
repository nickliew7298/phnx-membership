// api/wallet/topup.js
// POST { phone, amount, branch? }
// Any signed-in staff/admin. Credits a customer's wallet with the top-up
// amount plus the tiered bonus, logged as two transactions (per the
// step-2 data model), tagged with the branch and which staff account did it.

const { getKv } = require("../kv");
const { requireStaff } = require("../requireStaff");
const { publicAccount } = require("../account");
const { appendTransaction } = require("../wallet");
const { bonusFor } = require("../bonusTiers");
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

  if (!phone) return res.status(400).json({ error: "A valid phone number is required." });
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Enter a top-up amount greater than 0." });
  }

  // A branch-scoped staff account always tags its own branch. An admin
  // isn't tied to one, so they must say which branch this top-up is for.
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
    return res.status(404).json({ error: "No account found for that number. Ask the customer to sign in once first." });
  }

  const { percent, bonusAmount } = bonusFor(amount);
  const roundedAmount = Math.round(amount * 100) / 100;

  account.walletBalance = Math.round((account.walletBalance + roundedAmount + bonusAmount) * 100) / 100;
  await kv.set(accountKey, account);

  const topupTxn = await appendTransaction(phone, {
    type: "topup",
    amount: roundedAmount,
    balanceAfter: Math.round((account.walletBalance - bonusAmount) * 100) / 100,
    location: branch,
    note: `Top-up by ${staff.username}`,
    staffId: staff.username,
  });

  let bonusTxn = null;
  if (bonusAmount > 0) {
    bonusTxn = await appendTransaction(phone, {
      type: "topup_bonus",
      amount: bonusAmount,
      balanceAfter: account.walletBalance,
      location: branch,
      note: `${percent}% top-up bonus`,
      staffId: staff.username,
    });
  }

  await logActivity({
    type: "topup",
    phone,
    amount: roundedAmount,
    bonusPercent: percent,
    bonusAmount,
    branch,
    staffId: staff.username,
  });

  return res.status(200).json({
    ok: true,
    account: publicAccount(account),
    bonusPercent: percent,
    bonusAmount,
    transactions: bonusTxn ? [topupTxn, bonusTxn] : [topupTxn],
  });
};
