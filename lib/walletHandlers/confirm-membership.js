// api/wallet/confirm-membership.js
// POST { phone, branch? }
// Any signed-in staff/admin. Confirms a customer has paid the $11.99
// membership fee in cash at the till and activates/renews their membership
// for another month. Covers both "brand new member" and "renewing member"
// with the same action — whichever it is, the result is the same: active,
// paid up for a month from right now.
//
// This is the staff-assisted, cash-handled path. Once the online payment
// gateway is live (see the note in lib/branches.js-style files elsewhere),
// a self-serve path can call this same crediting logic directly from a
// webhook instead of a staff member clicking a button.
//
// Membership is a pure perk subscription, not wallet credit — this never
// touches walletBalance or the wallet transaction ledger.

const { getKv } = require("../kv");
const { requireStaff } = require("../requireStaff");
const { publicAccount } = require("../account");
const { isValidBranch, BRANCHES } = require("../branches");
const { logActivity } = require("../activityLog");
const { MONTHLY_FEE, addOneMonth, refreshMembershipStatus } = require("../membership");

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

  // A branch-scoped staff account always tags its own branch. An admin
  // isn't tied to one, so they must say which branch this is for.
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

  refreshMembershipStatus(account.membership);
  const wasNewMember = !account.membership.startedAt || account.membership.status === "none" || account.membership.status === "lapsed";

  const now = new Date();
  if (!account.membership.startedAt || account.membership.status === "none" || account.membership.status === "lapsed") {
    // Fresh sign-up, or rejoining after lapsing — per the plan, this is a
    // clean start with no retroactive linking to any past membership.
    account.membership.startedAt = now.toISOString();
  }
  account.membership.status = "active";
  account.membership.renewsAt = addOneMonth(now).toISOString();
  account.membership.graceEndsAt = null;

  await kv.set(accountKey, account);

  await logActivity({
    type: "membership_confirmed",
    phone,
    branch,
    staffId: staff.username,
    fee: MONTHLY_FEE,
    wasNewMember,
  });

  return res.status(200).json({ ok: true, account: publicAccount(account), wasNewMember });
};
