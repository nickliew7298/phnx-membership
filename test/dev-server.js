// test/dev-server.js
// A minimal local server (no Vercel CLI needed) that serves index.html and
// wires up the two API handlers, so the page can be clicked through and
// Playwright-tested before anything is deployed. Run with:
//   node test/dev-server.js
// then open http://localhost:3000

const http = require("http");
const fs = require("fs");
const path = require("path");

const sendOtp = require("../api/send-otp");
const verifyOtp = require("../api/verify-otp");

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

const server = http.createServer(async (req, res) => {
  wrapRes(res);

  if (req.url === "/api/send-otp" && req.method === "POST") {
    req.body = await readBody(req);
    return sendOtp(req, res);
  }
  if (req.url === "/api/verify-otp" && req.method === "POST") {
    req.body = await readBody(req);
    return verifyOtp(req, res);
  }
  if (req.url === "/" || req.url === "/index.html") {
    const html = fs.readFileSync(path.join(__dirname, "..", "index.html"));
    res.setHeader("Content-Type", "text/html");
    return res.end(html);
  }

  res.status(404).end("Not found");
});

server.listen(PORT, () => {
  console.log(`Dev server running at http://localhost:${PORT}`);
});
