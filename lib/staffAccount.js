// lib/staffAccount.js
// Shared staff/admin account shape. role is "admin" (full access, every
// branch, can manage other staff) or "staff" (scoped to one branch).

function newStaffAccount({ username, pinHash, role, branch, name }) {
  return {
    username,
    name: name || "",
    role, // "admin" | "staff"
    branch: role === "admin" ? null : branch, // null = every branch (admin only)
    pinHash,
    pinAttempts: 0,
    pinLockedUntil: null,
    active: true,
    createdAt: new Date().toISOString(),
  };
}

// Strip the PIN hash + attempt counters before this ever leaves the server.
function publicStaffAccount(account) {
  const { pinHash, pinAttempts, pinLockedUntil, ...rest } = account;
  return rest;
}

module.exports = { newStaffAccount, publicStaffAccount };
