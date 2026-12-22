// test/run-local-test.js
// Exercises the full login flow end to end using the built-in in-memory KV
// mock and the WhatsApp mock (no real credentials needed): OTP login,
// setting a PIN, logging in with the PIN (including lockout), the
// stay-logged-in session (check-session), and logout.
// Run with: node test/run-local-test.js

const sendOtp = require("../api/send-otp");
const verifyOtp = require("../api/verify-otp");
const loginStart = require("../api/login-start");
const loginPin = require("../api/login-pin");
const setPin = require("../api/set-pin");
const checkSession = require("../api/check-session");
const logout = require("../api/logout");

// A tiny fake "browser" that remembers whatever cookie the server last set
// and sends it back on the next request, same as a real browser would.
function makeClient() {
  let cookieJar = null;

  function mockReqRes(body, { method = "POST" } = {}) {
    const req = { method, body, headers: { cookie: cookieJar } };
    const res = {
      statusCode: 200,
      _json: null,
      _headers: {},
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this._json = payload;
        return this;
      },
      setHeader(name, value) {
        this._headers[name] = value;
        if (name === "Set-Cookie") {
          // e.g. "phnx_session=abcd; Max-Age=...; Path=/; HttpOnly; SameSite=Lax"
          const firstPair = value.split(";")[0];
          const [cName, cValue] = firstPair.split("=");
          if (cValue === "" ) {
            cookieJar = null;
          } else {
            cookieJar = `${cName}=${cValue}`;
          }
        }
      },
      end() {
        return this;
      },
    };
    return { req, res };
  }

  return { mockReqRes, hasCookie: () => !!cookieJar };
}

// Capture the code the mock WhatsApp sender "sends" by watching console.log.
let lastSentText = null;
const originalLog = console.log;
console.log = (...args) => {
  const line = args.join(" ");
  if (line.startsWith("[whatsapp:mock]")) lastSentText = line;
  originalLog(...args);
};

function extractCode() {
  const match = lastSentText && lastSentText.match(/code is (\d{6})/);
  if (!match) throw new Error("Could not find the OTP in the mock WhatsApp output");
  return match[1];
}

async function main() {
  const phone = "+6738888888";
  const client = makeClient();

  console.log("\n--- 1. send-otp ---");
  {
    const { req, res } = client.mockReqRes({ phone });
    await sendOtp(req, res);
    if (res.statusCode !== 200) throw new Error("send-otp failed");
  }
  const code = extractCode();
  console.log("Captured OTP from mock send:", code);

  console.log("\n--- 2. verify-otp with WRONG code ---");
  {
    const { req, res } = client.mockReqRes({ phone, code: "000000" });
    await verifyOtp(req, res);
    if (res.statusCode !== 400) throw new Error("Expected a wrong code to be rejected");
  }

  console.log("\n--- 3. verify-otp with CORRECT code (expect a new account + session) ---");
  let lastAccount;
  {
    const { req, res } = client.mockReqRes({ phone, code });
    await verifyOtp(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200 || !res._json.isNewAccount) {
      throw new Error("Expected a new account to be created on first successful verify");
    }
    if (res._json.account.membership.fee !== 11.99) {
      throw new Error("New account did not carry the expected $11.99 membership fee");
    }
    if (res._json.account.pinHash !== undefined) {
      throw new Error("pinHash must never be sent to the client");
    }
    if (res._json.account.hasPin !== false) {
      throw new Error("Brand new account should report hasPin: false");
    }
    if (!client.hasCookie()) throw new Error("Expected verify-otp to start a session cookie");
    lastAccount = res._json.account;
  }

  console.log("\n--- 4. check-session should now recognise this device ---");
  {
    const { req, res } = client.mockReqRes(undefined, { method: "GET" });
    await checkSession(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200 || res._json.account.phone !== phone) {
      throw new Error("Expected check-session to recognise the logged-in device");
    }
  }

  console.log("\n--- 5. set-pin while session is active ---");
  {
    const { req, res } = client.mockReqRes({ pin: "4242" });
    await setPin(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200 || !res._json.account.hasPin) {
      throw new Error("Expected set-pin to succeed and report hasPin: true");
    }
  }

  console.log("\n--- 6. logout should clear the session ---");
  {
    const { req, res } = client.mockReqRes(undefined, { method: "POST" });
    await logout(req, res);
    if (res.statusCode !== 200) throw new Error("logout failed");
  }
  {
    const { req, res } = client.mockReqRes(undefined, { method: "GET" });
    await checkSession(req, res);
    if (res.statusCode !== 401) throw new Error("Expected check-session to fail after logout");
  }

  console.log("\n--- 7. login-start should now report mode: 'pin' (PIN is set) ---");
  {
    const { req, res } = client.mockReqRes({ phone });
    await loginStart(req, res);
    console.log("Response:", res.statusCode, res._json);
    if (res.statusCode !== 200 || res._json.mode !== "pin") {
      throw new Error("Expected login-start to offer PIN login now that a PIN is set");
    }
  }

  console.log("\n--- 8. login-pin with WRONG pin should fail without starting a session ---");
  {
    const { req, res } = client.mockReqRes({ phone, pin: "0000" });
    await loginPin(req, res);
    if (res.statusCode !== 400) throw new Error("Expected a wrong PIN to be rejected");
    if (client.hasCookie()) throw new Error("A wrong PIN must not start a session");
  }

  console.log("\n--- 9. login-pin lockout after 5 wrong attempts ---");
  {
    for (let i = 0; i < 4; i++) {
      const { req, res } = client.mockReqRes({ phone, pin: "9999" });
      await loginPin(req, res);
      if (res.statusCode !== 400) throw new Error(`Expected attempt ${i + 2} to still be a plain wrong-PIN rejection`);
    }
    const { req, res } = client.mockReqRes({ phone, pin: "9999" });
    await loginPin(req, res);
    console.log("Response after 5th wrong attempt:", res.statusCode, res._json);
    if (res.statusCode !== 429) throw new Error("Expected lockout (429) after 5 wrong PIN attempts");

    // Even the CORRECT pin should now be refused until the lockout clears.
    const { req: req2, res: res2 } = client.mockReqRes({ phone, pin: "4242" });
    await loginPin(req2, res2);
    if (res2.statusCode !== 429) throw new Error("Expected lockout to also block the correct PIN while active");
  }

  console.log("\n✅ All checks passed.");
}

main().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exitCode = 1;
});
