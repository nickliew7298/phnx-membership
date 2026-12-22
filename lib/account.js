// lib/account.js
// Shared account shape — one definition used by every endpoint that creates
// or returns an account, so the schema can't drift between files.

function newAccount(phone) {
  return {
    phone,
    name: "",
    createdAt: new Date().toISOString(),
    walletBalance: 0,
    membership: {
      status: "none", // none | active | grace | lapsed
      plan: "phnx-sip-club",
      fee: 11.99,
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
function publicAccount(account) {
  const { pinHash, pinAttempts, pinLockedUntil, ...rest } = account;
  return { ...rest, hasPin: !!pinHash };
}

module.exports = { newAccount, publicAccount };
