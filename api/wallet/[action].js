// api/wallet/[action].js
// Same idea as api/staff/[action].js: one function serving
// /api/wallet/lookup, /api/wallet/topup, /api/wallet/deduct and
// /api/wallet/confirm-membership, to stay well under the Hobby plan's
// 12-function-per-deployment cap.

const lookup = require("../../lib/walletHandlers/lookup");
const topup = require("../../lib/walletHandlers/topup");
const deduct = require("../../lib/walletHandlers/deduct");
const confirmMembership = require("../../lib/walletHandlers/confirm-membership");

const handlers = { lookup, topup, deduct, "confirm-membership": confirmMembership };

module.exports = async function handler(req, res) {
  const action = req.query && req.query.action;
  const fn = handlers[action];
  if (!fn) return res.status(404).json({ error: "Unknown wallet endpoint." });
  return fn(req, res);
};
