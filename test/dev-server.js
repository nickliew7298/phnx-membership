// test/dev-server.js
// A minimal local server (no Vercel CLI needed) that serves the HTML pages
// and wires up every API handler, so pages can be clicked through and
// Playwright-tested before anything is deployed. Run with:
//   node test/dev-server.js
// then open http://localhost:3000 (customer) or /staff.html / /admin-setup.html
//
// /api/staff/<action> and /api/wallet/<action> are handled the same way
// Vercel's own [action].js dynamic routing does in production: the last
// path segment becomes req.query.action.

const http = require("http");
const fs = require("fs");
const path = require("path");

const sendOtp = require("../api/send-otp");
const verifyOtp = require("../api/verify-otp");
const loginStart = require("../api/login-start");
const loginPin = require("../api/login-pin");
const setPin = require("../api/set-pin");
const checkSession = require("../api/check-session");
const logout = require("../api/logout");

const staffAction = require("../api/staff/[action].js");
const walletAction = require("../api/wallet/[action].js");

const PORT = 3000;

function wrapRes(res) {
  res.status = function (code) {
    res.statusCode = code;
    return res;
  };
  res.json = function (payload) {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
    return res;
  };
  return res;
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
  });
}

const getRoutes = {
  "/api/check-session": checkSession,
};

const postRoutes = {
  "/api/send-otp": sendOtp,
  "/api/verify-otp": verifyOtp,
  "/api/login-start": loginStart,
  "/api/login-pin": loginPin,
  "/api/set-pin": setPin,
  "/api/logout": logout,
};

const pages = {
  "/": "index.html",
  "/index.html": "index.html",
  "/staff.html": "staff.html",
  "/admin-setup.html": "admin-setup.html",
};

const server = http.createServer(async (req, res) => {
  wrapRes(res);

  const urlPath = req.url.split("?")[0];

  // Dynamic [action] routing, same split Vercel does in production.
  const staffMatch = urlPath.match(/^\/api\/staff\/([^/]+)$/);
  const walletMatch = urlPath.match(/^\/api\/wallet\/([^/]+)$/);

  if (staffMatch) {
    req.query = { action: staffMatch[1] };
    if (req.method === "POST") req.body = await readBody(req);
    return staffAction(req, res);
  }
  if (walletMatch) {
    req.query = { action: walletMatch[1] };
    if (req.method === "GET") {
      const full = new URL(req.url, "http://localhost");
      full.searchParams.forEach((v, k) => { req.query[k] = v; });
    }
    if (req.method === "POST") req.body = await readBody(req);
    return walletAction(req, res);
  }

  if (req.method === "GET" && getRoutes[urlPath]) {
    return getRoutes[urlPath](req, res);
  }
  if (req.method === "POST" && postRoutes[urlPath]) {
    req.body = await readBody(req);
    return postRoutes[urlPath](req, res);
  }
  if (req.method === "OPTIONS" && (getRoutes[urlPath] || postRoutes[urlPath])) {
    return (getRoutes[urlPath] || postRoutes[urlPath])(req, res);
  }
  if (req.method === "GET" && pages[urlPath]) {
    const html = fs.readFileSync(path.join(__dirname, "..", pages[urlPath]));
    res.setHeader("Content-Type", "text/html");
    return res.end(html);
  }

  res.status(404).end("Not found");
});

server.listen(PORT, () => {
  console.log(`Dev server running at http://localhost:${PORT}`);
});
