// lib/session.js
// Customer "stay logged in" session — now a thin wrapper over the generic
// lib/sessionStore.js factory (same mechanics are reused for staff logins
// in lib/staffSession.js, under a different cookie name).

const { createSessionStore } = require("./sessionStore");

const SESSION_COOKIE = "phnx_session";
const SESSION_TTL_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

const store = createSessionStore({
  cookieName: SESSION_COOKIE,
  kvPrefix: "session",
  ttlMs: SESSION_TTL_MS,
});

async function createSession(phone) {
  return store.createSession(phone);
}

function setSessionCookie(res, token) {
  return store.setCookie(res, token);
}

function clearSessionCookie(res) {
  return store.clearCookie(res);
}

async function getSessionPhone(req) {
  const session = await store.getSession(req);
  if (!session) return null;
  return { phone: session.subject, token: session.token };
}

async function destroySession(req) {
  return store.destroySession(req);
}

module.exports = {
  SESSION_COOKIE,
  createSession,
  setSessionCookie,
  clearSessionCookie,
  getSessionPhone,
  destroySession,
};
