// lib/membership.js
// Shared membership logic: the plan's price, the monthly renewal math, and
// deriving the *current* status (active / grace / lapsed) from stored
// dates rather than a flag that has to be flipped by a background job.
// Any endpoint that reads an account should call refreshMembershipStatus()
// on its membership object before trusting account.membership.status —
// publicAccount() in lib/account.js already does this for anything sent
// to a browser, so most code gets this for free.

const PLAN_ID = "phnx-sip-club";
const MONTHLY_FEE = 11.99;
const GRACE_DAYS = 7;

function addOneMonth(date) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + 1);
  return d;
}

// Mutates and returns `membership` with status/graceEndsAt brought current
// as of right now. Safe to call on an account that was just read from KV —
// it does NOT persist the change; callers that want the recomputed value
// saved (none do today) would need their own kv.set afterwards.
function refreshMembershipStatus(membership) {
  if (!membership || membership.status === "none" || !membership.renewsAt) {
    return membership;
  }

  const now = Date.now();
  const renewsAt = new Date(membership.renewsAt).getTime();

  if (now <= renewsAt) {
    membership.status = "active";
    membership.graceEndsAt = null;
    return membership;
  }

  const graceEndsAt = membership.graceEndsAt
    ? new Date(membership.graceEndsAt).getTime()
    : renewsAt + GRACE_DAYS * 24 * 60 * 60 * 1000;
  if (!membership.graceEndsAt) membership.graceEndsAt = new Date(graceEndsAt).toISOString();

  membership.status = now <= graceEndsAt ? "grace" : "lapsed";
  return membership;
}

// Counts as a currently-benefiting member for stats/perk-eligibility
// purposes — active and grace both still get the perks, lapsed doesn't.
function isCurrentlyMember(membership) {
  const status = membership && membership.status;
  return status === "active" || status === "grace";
}

module.exports = { PLAN_ID, MONTHLY_FEE, GRACE_DAYS, addOneMonth, refreshMembershipStatus, isCurrentlyMember };
