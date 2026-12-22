// lib/requireStaff.js
// Shared guard for till endpoints open to ANY signed-in staff member or
// the admin (unlike lib/requireAdmin.js, which is admin-only).

const { getKv } = require("./kv");
const { getStaffSession } = require("./staffSession");

async function requireStaff(req, res) {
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

  return account;
}

module.exports = { requireStaff };
