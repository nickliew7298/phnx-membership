// test/run-staff-test.js
// Exercises the staff/admin + wallet system end to end, going through the
// SAME [action].js multiplexers Vercel uses in production (not the moved
// lib/staffHandlers files directly), so a routing mistake there would be
// caught here too: admin bootstrap, staff creation, staff login +
// lockout, deactivate/reactivate, customer lookup, and a tiered-bonus
// top-up. Run with:
//   ADMIN_BOOTSTRAP_SECRET=test-secret node test/run-staff-test.js

process.env.ADMIN_BOOTSTRAP_SECRET = process.env.ADMIN_BOOTSTRAP_SECRET || "test-secret";

const staffAction = require("../api/staff/[action].js");
const walletAction = require("../api/wallet/[action].js");
const sendOtp = require("../api/send-otp");
const verifyOtp = require("../api/verify-otp");

function makeClient() {
  // A real browser keeps every distinct cookie name side by side and sends
  // them all back together — this mirrors that, unlike a single-slot jar
  // which would let a customer-session cookie clobber a staff-session one
  // (or vice versa) on the same "browser".
  const cookies = {};

  function cookieHeader() {
    const pairs = Object.entries(cookies);
    return pairs.length ? pairs.map(([k, v]) => `${k}=${v}`).join("; ") : undefined;
  }

  function mockReqRes(body, { method = "POST", query = {} } = {}) {
    // lookup.js reads the phone number off req.url's query string (same as
    // Vercel's real request object), not off req.query directly — build
    // both so either style of handler works.
    const qs = new URLSearchParams(query).toString();
    const req = { method, body, headers: { cookie: cookieHeader() }, query: { ...query }, url: qs ? `/x?${qs}` : "/x" };
    const res = {
      statusCode: 200,
      _json: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this._json = payload; return this; },
      setHeader(name, value) {
        if (name === "Set-Cookie") {
          const firstPair = value.split(";")[0];
          const [cName, cValue] = firstPair.split("=");
          if (cValue === "") delete cookies[cName];
          else cookies[cName] = cValue;
        }
      },
      end() { return this; },
    };
    return { req, res };
  }

  return { mockReqRes, hasCookie: (name) => (name ? name in cookies : Object.keys(cookies).length > 0) };
}

// Thin helpers so each call below reads like the old direct-handler calls,
// but actually goes through the production [action].js dispatcher.
function staff(action) {
  return (req, res) => {
    req.query.action = action;
    return staffAction(req, res);
  };
}
function wallet(action) {
  return (req, res) => {
    req.query.action = action;
    return walletAction(req, res);
  };
}
const bootstrapAdmin = staff("bootstrap-admin");
const staffLogin = staff("login");
const staffCheckSession = staff("check-session");
const staffLogout = staff("logout");
const createStaff = staff("create-staff");
const listStaff = staff("list-staff");
const setStaffActive = staff("set-staff-active");
const overview = staff("overview");
const walletLookup = wallet("lookup");
const walletTopup = wallet("topup");
const walletDeduct = wallet("deduct");
const confirmMembership = wallet("confirm-membership");
const redeemGelato = wallet("redeem-gelato");

let lastSentText = null;
const originalLog = console.log;
console.log = (...args) => {
  const line = args.join(" ");
  if (line.startsWith("[whatsapp:mock]")) lastSentText = line;
  originalLog(...args);
};
function extractCode() {
  const match = lastSentText && lastSentText.match(/code is (\d{6})/);
  if (!match) throw new Error("Could not find the OTP in the mock WhatsApp output");
  return match[1];
}

async function main() {
  const admin = makeClient();

  console.log("\n--- 1. bootstrap-admin with wrong secret fails ---");
  {
    const { req, res } = admin.mockReqRes({ secret: "nope", username: "nick", pin: "1111" });
    await bootstrapAdmin(req, res);
    if (res.statusCode !== 403) throw new Error("Expected wrong secret to be rejected");
  }

  console.log("\n--- 2. bootstrap-admin with correct secret succeeds ---");
  {
    const { req, res } = admin.mockReqRes({ secret: "test-secret", username: "nick", pin: "1111" });
    await bootstrapAdmin(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200 || res._json.account.role !== "admin") {
      throw new Error("Expected admin account to be created");
    }
  }

  console.log("\n--- 3. bootstrap-admin a second time is refused (already set up) ---");
  {
    const { req, res } = admin.mockReqRes({ secret: "test-secret", username: "someoneelse", pin: "2222" });
    await bootstrapAdmin(req, res);
    if (res.statusCode !== 409) throw new Error("Expected a second bootstrap to be refused");
  }

  console.log("\n--- 4. admin logs in ---");
  {
    const { req, res } = admin.mockReqRes({ username: "nick", pin: "1111" });
    await staffLogin(req, res);
    if (res.statusCode !== 200 || !admin.hasCookie()) throw new Error("Expected admin login to succeed and set a session");
  }

  console.log("\n--- 5. admin creates a branch-scoped staff account ---");
  {
    const { req, res } = admin.mockReqRes({ username: "amy", name: "Amy", pin: "4321", branch: "phoenix-star" });
    await createStaff(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200 || res._json.account.branch !== "phoenix-star") {
      throw new Error("Expected staff account scoped to phoenix-star");
    }
  }

  console.log("\n--- 6. list-staff shows both accounts ---");
  {
    const { req, res } = admin.mockReqRes(undefined, { method: "GET" });
    await listStaff(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200 || res._json.staff.length !== 2) {
      throw new Error("Expected 2 staff accounts (admin + amy)");
    }
  }

  const amy = makeClient();

  console.log("\n--- 7. amy logs in with the wrong PIN, then the right one ---");
  {
    const { req, res } = amy.mockReqRes({ username: "amy", pin: "0000" });
    await staffLogin(req, res);
    if (res.statusCode !== 400) throw new Error("Expected wrong PIN to be rejected");
  }
  {
    const { req, res } = amy.mockReqRes({ username: "amy", pin: "4321" });
    await staffLogin(req, res);
    if (res.statusCode !== 200 || !amy.hasCookie()) throw new Error("Expected amy's login to succeed");
  }

  console.log("\n--- 8. amy cannot create staff (not admin) ---");
  {
    const { req, res } = amy.mockReqRes({ username: "bob", pin: "5555", branch: "gelatiamo" });
    await createStaff(req, res);
    if (res.statusCode !== 403) throw new Error("Expected a non-admin to be refused staff creation");
  }

  console.log("\n--- 9. create a customer account (phone) to look up ---");
  const phone = "+6735550000";
  {
    const { req, res } = amy.mockReqRes({ phone }); // unrelated to amy's staff session — just reusing the client plumbing
    await sendOtp(req, res);
  }
  const code = extractCode();
  {
    const { req, res } = amy.mockReqRes({ phone, code });
    await verifyOtp(req, res);
    if (res.statusCode !== 200) throw new Error("Expected customer account to be created");
  }

  console.log("\n--- 10. amy looks up the customer at the till ---");
  {
    const { req, res } = amy.mockReqRes(undefined, { method: "GET", query: { phone } });
    await walletLookup(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200 || res._json.account.walletBalance !== 0) {
      throw new Error("Expected a fresh $0 balance on lookup");
    }
  }

  console.log("\n--- 11. amy tops up $50 (expect +10% tier bonus, tagged phoenix-star) ---");
  {
    const { req, res } = amy.mockReqRes({ phone, amount: 50 });
    await walletTopup(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200) throw new Error("Expected top-up to succeed");
    if (res._json.bonusPercent !== 10 || res._json.bonusAmount !== 5) {
      throw new Error("Expected a 10% / $5 bonus at the $50 tier");
    }
    if (res._json.account.walletBalance !== 55) {
      throw new Error(`Expected balance 55, got ${res._json.account.walletBalance}`);
    }
    if (res._json.transactions[0].location !== "phoenix-star" || res._json.transactions[0].staffId !== "amy") {
      throw new Error("Expected the transaction to be tagged with amy's branch and username");
    }
  }

  console.log("\n--- 12. top-up for an unknown phone number is refused ---");
  {
    const { req, res } = amy.mockReqRes({ phone: "+6739999999", amount: 20 });
    await walletTopup(req, res);
    if (res.statusCode !== 404) throw new Error("Expected top-up for an unknown customer to be refused");
  }

  console.log("\n--- 13. admin deactivates amy; her session and future logins stop working ---");
  {
    const { req, res } = admin.mockReqRes({ username: "amy", active: false });
    await setStaffActive(req, res);
    if (res.statusCode !== 200) throw new Error("Expected deactivation to succeed");
  }
  {
    const { req, res } = amy.mockReqRes(undefined, { method: "GET" });
    await staffCheckSession(req, res);
    if (res.statusCode !== 401) throw new Error("Expected amy's existing session to stop working once deactivated");
  }
  {
    const { req, res } = amy.mockReqRes({ username: "amy", pin: "4321" });
    await staffLogin(req, res);
    if (res.statusCode !== 403) throw new Error("Expected amy's login to be refused while deactivated");
  }

  console.log("\n--- 14. admin reactivates amy; she can log in again ---");
  {
    const { req, res } = admin.mockReqRes({ username: "amy", active: true });
    await setStaffActive(req, res);
    if (res.statusCode !== 200) throw new Error("Expected reactivation to succeed");
  }
  {
    const { req, res } = amy.mockReqRes({ username: "amy", pin: "4321" });
    await staffLogin(req, res);
    if (res.statusCode !== 200) throw new Error("Expected amy's login to succeed again after reactivation");
  }

  console.log("\n--- 15. admin overview reflects customers, wallet totals, staff and today's branch activity ---");
  {
    const { req, res } = admin.mockReqRes(undefined, { method: "GET" });
    await overview(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200) throw new Error("Expected overview to succeed for an admin");
    const { stats, perBranchToday, recentActivity } = res._json;
    if (stats.totalCustomers !== 1) throw new Error(`Expected 1 customer, got ${stats.totalCustomers}`);
    if (stats.totalWalletBalance !== 55) throw new Error(`Expected total wallet balance 55, got ${stats.totalWalletBalance}`);
    if (stats.totalStaff !== 2 || stats.activeStaff !== 2) {
      throw new Error(`Expected 2 total/active staff (nick + reactivated amy), got ${stats.totalStaff}/${stats.activeStaff}`);
    }
    const psToday = perBranchToday["phoenix-star"];
    if (!psToday || psToday.topups !== 1 || psToday.toppedUp !== 50 || psToday.bonusGiven !== 5) {
      throw new Error(`Expected phoenix-star today to show 1 top-up of $50 + $5 bonus, got ${JSON.stringify(psToday)}`);
    }
    const types = recentActivity.map((e) => e.type);
    for (const expected of ["new_account", "topup", "staff_created", "staff_deactivated", "staff_reactivated"]) {
      if (!types.includes(expected)) throw new Error(`Expected recent activity to include a "${expected}" entry`);
    }
  }

  console.log("\n--- 16. a non-admin staff member cannot see the overview ---");
  {
    const { req, res } = amy.mockReqRes(undefined, { method: "GET" });
    await overview(req, res);
    if (res.statusCode !== 403) throw new Error("Expected overview to be admin-only");
  }

  console.log("\n--- 16b. amy deducts $20 to correct a mistaken top-up ---");
  {
    const { req, res } = amy.mockReqRes({ phone, amount: 20, reason: "topped up the wrong customer" });
    await walletDeduct(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200) throw new Error("Expected deduction to succeed");
    if (res._json.account.walletBalance !== 35) {
      throw new Error(`Expected balance 35 after deducting 20 from 55, got ${res._json.account.walletBalance}`);
    }
    if (res._json.transactions[0].amount !== -20 || res._json.transactions[0].staffId !== "amy") {
      throw new Error("Expected a -20 transaction tagged with amy's username");
    }
  }

  console.log("\n--- 16c. deducting more than the balance is refused ---");
  {
    const { req, res } = amy.mockReqRes({ phone, amount: 1000 });
    await walletDeduct(req, res);
    if (res.statusCode !== 400) throw new Error("Expected an over-balance deduction to be refused");
    if (res._json.account) throw new Error("Expected the refused deduction to leave the balance untouched");
  }

  console.log("\n--- 16d. deduction for an unknown phone number is refused ---");
  {
    const { req, res } = amy.mockReqRes({ phone: "+6739999999", amount: 5 });
    await walletDeduct(req, res);
    if (res.statusCode !== 404) throw new Error("Expected deduction for an unknown customer to be refused");
  }

  console.log("\n--- 16d2. redeeming the gelato perk before anyone is a member is refused ---");
  {
    const { req, res } = amy.mockReqRes({ phone });
    await redeemGelato(req, res);
    if (res.statusCode !== 403) throw new Error("Expected gelato redemption to be refused for a non-member");
  }

  console.log("\n--- 16e. amy confirms a new membership payment ---");
  {
    const { req, res } = amy.mockReqRes({ phone });
    await confirmMembership(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200) throw new Error("Expected membership confirmation to succeed");
    if (res._json.wasNewMember !== true) throw new Error("Expected this to be flagged as a new membership");
    const m = res._json.account.membership;
    if (m.status !== "active") throw new Error(`Expected membership status active, got ${m.status}`);
    if (!m.startedAt || !m.renewsAt) throw new Error("Expected startedAt and renewsAt to be set");
    const daysUntilRenewal = (new Date(m.renewsAt) - new Date()) / (24 * 60 * 60 * 1000);
    if (daysUntilRenewal < 27 || daysUntilRenewal > 32) {
      throw new Error(`Expected renewsAt to be about a month out, got ${daysUntilRenewal} days`);
    }
  }

  console.log("\n--- 16f. confirming again right away is treated as an early renewal, not a new member ---");
  {
    const { req, res } = amy.mockReqRes({ phone });
    await confirmMembership(req, res);
    if (res.statusCode !== 200) throw new Error("Expected renewal confirmation to succeed");
    if (res._json.wasNewMember !== false) throw new Error("Expected this to NOT be flagged as a new membership");
  }

  console.log("\n--- 16g. membership confirmation for an unknown phone number is refused ---");
  {
    const { req, res } = amy.mockReqRes({ phone: "+6739999999" });
    await confirmMembership(req, res);
    if (res.statusCode !== 404) throw new Error("Expected membership confirmation for an unknown customer to be refused");
  }

  console.log("\n--- 16h. admin overview now counts the active member ---");
  {
    const { req, res } = admin.mockReqRes(undefined, { method: "GET" });
    await overview(req, res);
    if (res.statusCode !== 200) throw new Error("Expected overview to succeed for an admin");
    if (res._json.stats.activeMembers !== 1) {
      throw new Error(`Expected 1 active member, got ${res._json.stats.activeMembers}`);
    }
    const types = res._json.recentActivity.map((e) => e.type);
    if (!types.includes("membership_confirmed")) {
      throw new Error('Expected recent activity to include a "membership_confirmed" entry');
    }
  }

  console.log("\n--- 16i. now an active member, amy redeems this week's free gelato cup ---");
  {
    const { req, res } = amy.mockReqRes({ phone });
    await redeemGelato(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200) throw new Error("Expected gelato redemption to succeed for an active member");
    if (res._json.account.gelatoCupsThisWeek !== 1) {
      throw new Error(`Expected gelatoCupsThisWeek to be 1, got ${res._json.account.gelatoCupsThisWeek}`);
    }
  }

  console.log("\n--- 16j. redeeming a second cup the same week is refused ---");
  {
    const { req, res } = amy.mockReqRes({ phone });
    await redeemGelato(req, res);
    if (res.statusCode !== 400) throw new Error("Expected a second redemption in the same week to be refused");
  }

  console.log("\n--- 16k. gelato redemption for an unknown phone number is refused ---");
  {
    const { req, res } = amy.mockReqRes({ phone: "+6739999999" });
    await redeemGelato(req, res);
    if (res.statusCode !== 404) throw new Error("Expected gelato redemption for an unknown customer to be refused");
  }

  console.log("\n--- 17. admin logs out ---");
  {
    const { req, res } = admin.mockReqRes(undefined, { method: "POST" });
    await staffLogout(req, res);
    if (res.statusCode !== 200) throw new Error("Expected admin logout to succeed");
  }

  console.log("\n--- 18. unknown action is a clean 404, not a crash ---");
  {
    const { req, res } = admin.mockReqRes(undefined, { method: "GET", query: { action: "not-a-real-action" } });
    await staffAction(req, res);
    if (res.statusCode !== 404) throw new Error("Expected an unknown staff action to 404 cleanly");
  }

  console.log("\n✅ All staff/wallet checks passed.");
}

main().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exitCode = 1;
});
