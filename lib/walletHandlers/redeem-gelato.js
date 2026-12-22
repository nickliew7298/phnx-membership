// api/wallet/redeem-gelato.js
// POST { phone, branch? }
// Any signed-in staff/admin. Marks this week's free small gelato cup as
// used for a currently-active member (active or in their grace period).
// No upsize on this perk — one small cup, once a week, per the plan.
//
// Doesn't touch the wallet at all; this is a membership perk, not a
// purchase, so it's logged to the system-wide activity feed only, the
// same way confirm-membership is.

const { getKv } = require("../kv");
const { requireStaff } = require("../requireStaff");
const { publicAccount } = require("../account");
const { isValidBranch, BRANCHES } = require("../branches");
const { logActivity } = require("../activityLog");
const { refreshMembershipStatus, isCurrentlyMember } = require("../membership");
const { ensureCurrentWeek, canRedeemGelato } = require("../gelatoPerk");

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
  if (!phone) return res.status(400).json({ error: "A valid phone number is required." });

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

  refreshMembershipStatus(account.membership);
  if (!isCurrentlyMember(account.membership)) {
    return res.status(403).json({ error: "This customer isn't an active member, so there's no free cup to redeem." });
  }

  ensureCurrentWeek(account);
  if (!canRedeemGelato(account)) {
    return res.status(400).json({
      error: `Already redeemed this week's free cup. Resets ${new Date(account.weekResetsAt).toLocaleDateString()}.`,
    });
  }

  account.gelatoCupsThisWeek += 1;
  await kv.set(accountKey, account);

  await logActivity({
    type: "gelato_redeemed",
    phone,
    branch,
    staffId: staff.username,
  });

  return res.status(200).json({ ok: true, account: publicAccount(account) });
};
