// lib/sessionStore.js
// Generic "stay logged in" session factory: a random opaque token in KV,
// set as an HttpOnly cookie. Used to build both the customer session
// (lib/session.js) and the staff/admin session (lib/staffSession.js) under
// different cookie names, so a till device and a customer's own phone
// never share or clash with each other's login.

const crypto = require("crypto");
const { getKv } = require("./kv");
const { serializeCookie, parseCookies } = require("./cookies");

// Vercel sets VERCEL=1 for deployed functions (always HTTPS there). Locally
// (our Playwright/dev-server tests) there's no HTTPS, so the Secure flag
// would make browsers silently refuse to store the cookie.
function isSecureContext() {
  return !!process.env.VERCEL;
}

function createSessionStore({ cookieName, kvPrefix, ttlMs }) {
  async function createSession(subject) {
    const kv = await getKv();
    const token = crypto.randomBytes(32).toString("hex");
    await kv.set(`${kvPrefix}:${token}`, { subject, expiresAt: Date.now() + ttlMs });
    return token;
  }

  function setCookie(res, token) {
    res.setHeader(
      "Set-Cookie",
      serializeCookie(cookieName, token, {
        maxAge: Math.floor(ttlMs / 1000),
        httpOnly: true,
        secure: isSecureContext(),
        sameSite: "Lax",
      })
    );
  }

  function clearCookie(res) {
    res.setHeader(
      "Set-Cookie",
      serializeCookie(cookieName, "", {
        maxAge: 0,
        httpOnly: true,
        secure: isSecureContext(),
        sameSite: "Lax",
      })
    );
  }

  async function getSession(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[cookieName];
    if (!token) return null;

    const kv = await getKv();
    const record = await kv.get(`${kvPrefix}:${token}`);
    if (!record) return null;

    if (Date.now() > record.expiresAt) {
      await kv.del(`${kvPrefix}:${token}`);
      return null;
    }

    return { subject: record.subject, token };
  }

  async function destroySession(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[cookieName];
    if (!token) return;
    const kv = await getKv();
    await kv.del(`${kvPrefix}:${token}`);
  }

  return { createSession, setCookie, clearCookie, getSession, destroySession };
}

module.exports = { createSessionStore };
