// lib/requireAdmin.js
// Shared guard for the admin-only staff-management endpoints. Returns the
// admin's own account on success, or null after already sending an error
// response (so the caller can just `return` when it gets null back).

const { getKv } = require("./kv");
const { getStaffSession } = require("./staffSession");

async function requireAdmin(req, res) {
  const session = await getStaffSession(req);
  if (!session) {
    res.status(401).json({ error: "Please sign in again." });
    return null;
  }

  const kv = await getKv();
  const account = await kv.get(`staff:${session.username}`);
  if (!account || account.active === false) {
    res.status(401).json({ error: "Please sign in again." });
    return null;
  }

  if (account.role !== "admin") {
    res.status(403).json({ error: "Only an admin account can do this." });
    return null;
  }

  return account;
}

module.exports = { requireAdmin };
