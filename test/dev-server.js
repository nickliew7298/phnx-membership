// test/dev-server.js
// A minimal local server (no Vercel CLI needed) that serves index.html and
// wires up the API handlers, so the page can be clicked through and
// Playwright-tested before anything is deployed. Run with:
//   node test/dev-server.js
// then open http://localhost:3000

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

const routes = {
  "/api/send-otp": sendOtp,
  "/api/verify-otp": verifyOtp,
  "/api/login-start": loginStart,
  "/api/login-pin": loginPin,
  "/api/set-pin": setPin,
  "/api/logout": logout,
};

const server = http.createServer(async (req, res) => {
  wrapRes(res);

  const urlPath = req.url.split("?")[0];

  if (urlPath === "/api/check-session" && req.method === "GET") {
    return checkSession(req, res);
  }
  if (routes[urlPath] && req.method === "POST") {
    req.body = await readBody(req);
    return routes[urlPath](req, res);
  }
  if (routes[urlPath] && req.method === "OPTIONS") {
    return routes[urlPath](req, res);
  }
  if (urlPath === "/" || urlPath === "/index.html") {
    const html = fs.readFileSync(path.join(__dirname, "..", "index.html"));
    res.setHeader("Content-Type", "text/html");
    return res.end(html);
  }

  res.status(404).end("Not found");
});

server.listen(PORT, () => {
  console.log(`Dev server running at http://localhost:${PORT}`);
});
