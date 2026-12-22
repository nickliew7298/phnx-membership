// lib/account.js
// Shared account shape — one definition used by every endpoint that creates
// or returns an account, so the schema can't drift between files.

const { PLAN_ID, MONTHLY_FEE, refreshMembershipStatus } = require("./membership");
const { ensureCurrentWeek } = require("./gelatoPerk");

function newAccount(phone) {
  return {
    phone,
    name: "",
    createdAt: new Date().toISOString(),
    walletBalance: 0,
    membership: {
      status: "none", // none | active | grace | lapsed
      plan: PLAN_ID,
      fee: MONTHLY_FEE,
      startedAt: null,
      renewsAt: null,
      graceEndsAt: null,
    },
    gelatoCupsThisWeek: 0,
    weekResetsAt: null,
    // PIN login (added alongside the stay-logged-in session system)
    pinHash: null,
    pinAttempts: 0,
    pinLockedUntil: null,
  };
}

// Strip fields that should never leave the server (PIN hash + attempt
// counters) before sending an account to the browser. Adds a plain
// `hasPin` boolean so the front end knows whether to offer PIN login.
// Also brings membership.status and the weekly gelato counter current
// (both happen purely by date, not a background job) so nothing
// downstream ever sees a stale value just because nobody's touched this
// account in a while. Neither of these persists the change — they're
// display-only derivations; the handlers that actually act on them
// (confirm-membership, redeem-gelato) do their own read-modify-write.
function publicAccount(account) {
  const { pinHash, pinAttempts, pinLockedUntil, ...rest } = account;
  const membership = rest.membership ? refreshMembershipStatus({ ...rest.membership }) : rest.membership;
  const weekly = ensureCurrentWeek({ gelatoCupsThisWeek: rest.gelatoCupsThisWeek, weekResetsAt: rest.weekResetsAt });
  return {
    ...rest,
    membership,
    gelatoCupsThisWeek: weekly.gelatoCupsThisWeek,
    weekResetsAt: weekly.weekResetsAt,
    hasPin: !!pinHash,
  };
}

module.exports = { newAccount, publicAccount };
