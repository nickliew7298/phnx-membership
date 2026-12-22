// lib/staffSession.js
// Staff/admin "stay logged in" session — same mechanics as the customer
// session (lib/session.js), but its own cookie name and KV prefix so a
// till device's staff login and a customer's own phone can never collide,
// and a shorter lifetime since this sits on a shared in-store device.

const { createSessionStore } = require("./sessionStore");

const STAFF_SESSION_COOKIE = "phnx_staff_session";
const STAFF_SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

const store = createSessionStore({
  cookieName: STAFF_SESSION_COOKIE,
  kvPrefix: "staffsession",
  ttlMs: STAFF_SESSION_TTL_MS,
});

async function createStaffSession(username) {
  return store.createSession(username);
}

function setStaffSessionCookie(res, token) {
  return store.setCookie(res, token);
}

function clearStaffSessionCookie(res) {
  return store.clearCookie(res);
}

async function getStaffSession(req) {
  const session = await store.getSession(req);
  if (!session) return null;
  return { username: session.subject, token: session.token };
}

async function destroyStaffSession(req) {
  return store.destroySession(req);
}

module.exports = {
  STAFF_SESSION_COOKIE,
  createStaffSession,
  setStaffSessionCookie,
  clearStaffSessionCookie,
  getStaffSession,
  destroyStaffSession,
};
