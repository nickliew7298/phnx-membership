// lib/session.js
// "Stay logged in" sessions: a random opaque token stored in KV, set as an
// HttpOnly cookie. check-session reads it on page load so a returning
// customer on the same device skips phone+PIN/OTP entirely.

const crypto = require("crypto");
const { getKv } = require("./kv");
const { serializeCookie, parseCookies } = require("./cookies");

const SESSION_COOKIE = "phnx_session";
const SESSION_TTL_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

// Vercel sets VERCEL=1 for deployed functions (always HTTPS there). Locally
// (our Playwright/dev-server tests) there's no HTTPS, so the Secure flag
// would make browsers silently refuse to store the cookie — only set it
// when we know we're actually running on Vercel.
function isSecureContext() {
  return !!process.env.VERCEL;
}

async function createSession(phone) {
  const kv = await getKv();
  const token = crypto.randomBytes(32).toString("hex");
  await kv.set(`session:${token}`, { phone, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function setSessionCookie(res, token) {
  res.setHeader(
    "Set-Cookie",
    serializeCookie(SESSION_COOKIE, token, {
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
      httpOnly: true,
      secure: isSecureContext(),
      sameSite: "Lax",
    })
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    serializeCookie(SESSION_COOKIE, "", {
      maxAge: 0,
      httpOnly: true,
      secure: isSecureContext(),
      sameSite: "Lax",
    })
  );
}

async function getSessionPhone(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;

  const kv = await getKv();
  const record = await kv.get(`session:${token}`);
  if (!record) return null;

  if (Date.now() > record.expiresAt) {
    await kv.del(`session:${token}`);
    return null;
  }

  return { phone: record.phone, token };
}

async function destroySession(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return;
  const kv = await getKv();
  await kv.del(`session:${token}`);
}

module.exports = {
  SESSION_COOKIE,
  createSession,
  setSessionCookie,
  clearSessionCookie,
  getSessionPhone,
  destroySession,
};
