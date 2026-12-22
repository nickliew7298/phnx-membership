// lib/accountIndex.js
// Index of every customer phone number that has ever signed in. Nothing
// else in the app previously had to enumerate "all customers" — this makes
// system-wide totals (customer count, total wallet balance) possible
// without adding a separate database.

const { getKv } = require("./kv");

const INDEX_KEY = "accountindex:phones";

async function addToAccountIndex(phone) {
  const kv = await getKv();
  await kv.rpush(INDEX_KEY, phone);
}

async function listAllPhones() {
  const kv = await getKv();
  const phones = await kv.lrange(INDEX_KEY, 0, -1);
  return [...new Set(phones || [])];
}

module.exports = { addToAccountIndex, listAllPhones };
