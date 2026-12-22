// lib/activityLog.js
// A single system-wide feed of notable events — top-ups, new customer
// sign-ups, staff account changes — so the admin overview can show "what's
// been happening across the whole system" without walking every customer
// record individually. Capped so it can't grow forever.

const { getKv } = require("./kv");

const LOG_KEY = "activity:log";
const MAX_ENTRIES = 500;

async function logActivity(event) {
  const kv = await getKv();
  const full = { at: new Date().toISOString(), ...event };
  await kv.rpush(LOG_KEY, full);
  if (typeof kv.ltrim === "function") {
    await kv.ltrim(LOG_KEY, -MAX_ENTRIES, -1);
  }
  return full;
}

// Newest first, like lib/wallet.js's recentTransactions.
async function recentActivity(count = 20) {
  const kv = await getKv();
  const all = await kv.lrange(LOG_KEY, -count, -1);
  return all.reverse();
}

module.exports = { logActivity, recentActivity };
