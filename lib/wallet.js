// lib/wallet.js
// Shared wallet-ledger helpers: append a transaction (per the step-2 data
// model) and read back recent history. Keeps the "list per phone number"
// convention in one place instead of repeated in every endpoint.

const crypto = require("crypto");
const { getKv } = require("./kv");

function newTxnId() {
  return `txn_${crypto.randomBytes(8).toString("hex")}`;
}

async function appendTransaction(phone, txn) {
  const kv = await getKv();
  const full = { id: newTxnId(), createdAt: new Date().toISOString(), ...txn };
  await kv.rpush(`wallet:${phone}:transactions`, full);
  return full;
}

async function recentTransactions(phone, count = 10) {
  const kv = await getKv();
  const all = await kv.lrange(`wallet:${phone}:transactions`, -count, -1);
  return all.reverse(); // newest first for display
}

module.exports = { appendTransaction, recentTransactions, newTxnId };
