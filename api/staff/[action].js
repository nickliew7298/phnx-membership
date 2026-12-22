// api/staff/[action].js
// One Vercel function serving every /api/staff/<action> URL, instead of
// one file (and one function slot) per action — the Hobby plan caps a
// deployment at 12 serverless functions, and spelling each endpoint out as
// its own file crossed that once staff + wallet endpoints were added.
// Vercel's [param] file naming puts the matched path segment in
// req.query.action, so every existing URL (/api/staff/login,
// /api/staff/create-staff, etc.) keeps working exactly as before — no
// front-end changes needed.

const bootstrapAdmin = require("../../lib/staffHandlers/bootstrap-admin");
const checkSession = require("../../lib/staffHandlers/check-session");
const createStaff = require("../../lib/staffHandlers/create-staff");
const listStaff = require("../../lib/staffHandlers/list-staff");
const login = require("../../lib/staffHandlers/login");
const logout = require("../../lib/staffHandlers/logout");
const setStaffActive = require("../../lib/staffHandlers/set-staff-active");
const overview = require("../../lib/staffHandlers/overview");

const handlers = {
  "bootstrap-admin": bootstrapAdmin,
  "check-session": checkSession,
  "create-staff": createStaff,
  "list-staff": listStaff,
  "login": login,
  "logout": logout,
  "set-staff-active": setStaffActive,
  "overview": overview,
};

module.exports = async function handler(req, res) {
  const action = req.query && req.query.action;
  const fn = handlers[action];
  if (!fn) return res.status(404).json({ error: "Unknown staff endpoint." });
  return fn(req, res);
};
