// lib/kv.js
// Thin KV wrapper: uses real Vercel KV when KV_REST_API_URL / KV_REST_API_TOKEN
// are set (i.e. once the Vercel KV add-on is connected to this project), and
// falls back to a simple in-memory store otherwise. The in-memory store lets
// us test the whole flow locally today, before any real KV is wired up — but
// it resets every time the process restarts, so it is NOT for production use.

let memoryMap = null;

function memoryStore() {
  if (!memoryMap) memoryMap = new Map();
  return {
    async get(key) {
      return memoryMap.has(key) ? JSON.parse(memoryMap.get(key)) : null;
    },
    async set(key, value) {
      memoryMap.set(key, JSON.stringify(value));
      return "OK";
    },
    async del(key) {
      memoryMap.delete(key);
      return 1;
    },
    async rpush(key, value) {
      const list = memoryMap.has(key) ? JSON.parse(memoryMap.get(key)) : [];
      list.push(value);
      memoryMap.set(key, JSON.stringify(list));
      return list.length;
    },
    async lrange(key, start, end) {
      const list = memoryMap.has(key) ? JSON.parse(memoryMap.get(key)) : [];
      const stop = end === -1 ? list.length : end + 1;
      return list.slice(start, stop);
    },
    async ltrim(key, start, end) {
      const list = memoryMap.has(key) ? JSON.parse(memoryMap.get(key)) : [];
      const len = list.length;
      const s = start < 0 ? Math.max(len + start, 0) : Math.min(start, len);
      const e = end < 0 ? len + end : Math.min(end, len - 1);
      const trimmed = s > e ? [] : list.slice(s, e + 1);
      memoryMap.set(key, JSON.stringify(trimmed));
      return "OK";
    },
  };
}

let kvInstance = null;

async function getKv() {
  if (kvInstance) return kvInstance;

  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    const { kv } = await import("@vercel/kv");
    kvInstance = kv;
  } else {
    console.warn(
      "[kv] KV_REST_API_URL not set — using an in-memory mock store. " +
        "Data will NOT persist between deployments or restarts until real Vercel KV is connected."
    );
    kvInstance = memoryStore();
  }

  return kvInstance;
}

module.exports = { getKv };
