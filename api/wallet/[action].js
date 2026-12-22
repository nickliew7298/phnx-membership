// api/wallet/[action].js
// Same idea as api/staff/[action].js: one function serving both
// /api/wallet/lookup and /api/wallet/topup, to stay well under the
// Hobby plan's 12-function-per-deployment cap.

const lookup = require("../../lib/walletHandlers/lookup");
const topup = require("../../lib/walletHandlers/topup");

const handlers = { lookup, topup };

module.exports = async function handler(req, res) {
  const action = req.query && req.query.action;
  const fn = handlers[action];
  if (!fn) return res.status(404).json({ error: "Unknown wallet endpoint." });
  return fn(req, res);
};
