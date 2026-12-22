// lib/account.js
// Shared account shape — one definition used by every endpoint that creates
// or returns an account, so the schema can't drift between files.

const { PLAN_ID, MONTHLY_FEE, refreshMembershipStatus } = require("./membership");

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
// Also brings membership.status current (active → grace → lapsed happens
// purely by date, not a background job) so nothing downstream ever sees a
// stale status just because nobody's touched this account in a while.
function publicAccount(account) {
  const { pinHash, pinAttempts, pinLockedUntil, ...rest } = account;
  const membership = rest.membership ? refreshMembershipStatus({ ...rest.membership }) : rest.membership;
  return { ...rest, membership, hasPin: !!pinHash };
}

module.exports = { newAccount, publicAccount };
