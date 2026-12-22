// api/staff/overview.js
// GET — admin only. One call that answers "what does the admin need to
// know about the whole system right now": customer + wallet totals, staff
// headcount, today's activity by branch, and a recent system-wide feed.
//
// This walks every known customer record to total the wallet balance, which
// is fine at the scale of one shop's customer base — if that list ever grows
// into the many thousands, this is the place to add a running total instead
// of recomputing it on every call.

const { getKv } = require("../kv");
const { requireAdmin } = require("../requireAdmin");
const { recentActivity } = require("../activityLog");
const { listAllPhones } = require("../accountIndex");
const { BRANCHES } = require("../branches");
const { refreshMembershipStatus, isCurrentlyMember } = require("../membership");

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

// Brunei runs UTC+8 year-round (no daylight saving), so a fixed offset is
// enough to bucket activity into local calendar days without a timezone
// library.
const BRUNEI_OFFSET_MS = 8 * 60 * 60 * 1000;
function localDateStr(isoString) {
  return new Date(new Date(isoString).getTime() + BRUNEI_OFFSET_MS).toISOString().slice(0, 10);
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const admin = await requireAdmin(req, res);
  if (!admin) return;

  const kv = await getKv();

  const phones = await listAllPhones();
  let totalWalletBalance = 0;
  let activeMembers = 0;
  for (const phone of phones) {
    const account = await kv.get(`account:${phone}`);
    if (!account) continue;
    totalWalletBalance += account.walletBalance || 0;
    if (isCurrentlyMember(refreshMembershipStatus(account.membership))) activeMembers += 1;
  }
  totalWalletBalance = Math.round(totalWalletBalance * 100) / 100;

  const usernames = await kv.lrange("staffindex:usernames", 0, -1);
  const uniqueUsernames = [...new Set(usernames || [])];
  let activeStaff = 0;
  for (const username of uniqueUsernames) {
    const staffAccount = await kv.get(`staff:${username}`);
    if (staffAccount && staffAccount.active !== false) activeStaff += 1;
  }

  // A window over recent events, not a full historical scan — enough for
  // "what's happened lately," not a reporting/analytics tool.
  const activity = await recentActivity(50);

  const todayStr = localDateStr(new Date().toISOString());
  const perBranchToday = {};
  for (const b of BRANCHES) perBranchToday[b.id] = { toppedUp: 0, bonusGiven: 0, topups: 0 };
  for (const event of activity) {
    if (event.type !== "topup" || !event.at) continue;
    if (localDateStr(event.at) !== todayStr) continue;
    const entry = perBranchToday[event.branch];
    if (!entry) continue;
    entry.toppedUp = Math.round((entry.toppedUp + (event.amount || 0)) * 100) / 100;
    entry.bonusGiven = Math.round((entry.bonusGiven + (event.bonusAmount || 0)) * 100) / 100;
    entry.topups += 1;
  }

  return res.status(200).json({
    ok: true,
    stats: {
      totalCustomers: phones.length,
      totalWalletBalance,
      activeMembers,
      totalStaff: uniqueUsernames.length,
      activeStaff,
    },
    branches: BRANCHES,
    perBranchToday,
    recentActivity: activity.slice(0, 20),
  });
};
