// lib/gelatoPerk.js
// The membership perk: one free small gelato cup per week, no upsize.
// Tracked on the account as `gelatoCupsThisWeek` + `weekResetsAt` (already
// part of the account shape from day one). The week resets Monday 00:00
// Brunei time — same fixed UTC+8 offset trick used for "today" in
// lib/staffHandlers/overview.js, since Brunei has no daylight saving.

const BRUNEI_OFFSET_MS = 8 * 60 * 60 * 1000;
const WEEKLY_LIMIT = 1;

// The next real UTC instant that is Monday 00:00 in Brunei local time,
// strictly after `from`.
function nextMondayBruneiMidnight(from) {
  const brunei = new Date(from.getTime() + BRUNEI_OFFSET_MS);
  const day = brunei.getUTCDay(); // 0 Sun .. 6 Sat, in Brunei-shifted fields
  const daysUntilMonday = ((8 - day) % 7) || 7; // always 1-7, never 0
  const mondayBrunei = new Date(Date.UTC(
    brunei.getUTCFullYear(),
    brunei.getUTCMonth(),
    brunei.getUTCDate() + daysUntilMonday,
  ));
  return new Date(mondayBrunei.getTime() - BRUNEI_OFFSET_MS);
}

// Brings an account's weekly gelato counter current. If the stored
// `weekResetsAt` has passed (or was never set), zeroes the count and rolls
// the reset date forward to the next Monday. Mutates and returns the
// account. Safe to call purely for display (no persistence happens here —
// callers that need the reset saved must kv.set afterwards).
function ensureCurrentWeek(account, now = new Date()) {
  if (!account.weekResetsAt || now.getTime() >= new Date(account.weekResetsAt).getTime()) {
    account.gelatoCupsThisWeek = 0;
    account.weekResetsAt = nextMondayBruneiMidnight(now).toISOString();
  }
  return account;
}

function canRedeemGelato(account) {
  return (account.gelatoCupsThisWeek || 0) < WEEKLY_LIMIT;
}

module.exports = { WEEKLY_LIMIT, ensureCurrentWeek, canRedeemGelato, nextMondayBruneiMidnight };
