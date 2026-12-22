// test/run-local-test.js
// Exercises send-otp -> verify-otp end to end using the built-in in-memory
// KV mock and the WhatsApp mock (no real credentials needed). Run with:
//   node test/run-local-test.js

const sendOtp = require("../api/send-otp");
const verifyOtp = require("../api/verify-otp");

function mockReqRes(body) {
  const req = { method: "POST", body };
  const res = {
    statusCode: 200,
    _json: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this._json = payload;
      return this;
    },
    setHeader() {},
    end() {
      return this;
    },
  };
  return { req, res };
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

  console.log("\n--- 1. send-otp ---");
  const { req: req1, res: res1 } = mockReqRes({ phone });
  await sendOtp(req1, res1);
  console.log("Response:", res1.statusCode, res1._json);
  if (res1.statusCode !== 200) throw new Error("send-otp failed");
  const code = extractCode();
  console.log("Captured OTP from mock send:", code);

  console.log("\n--- 2. verify-otp with WRONG code ---");
  const { req: req2, res: res2 } = mockReqRes({ phone, code: "000000" });
  await verifyOtp(req2, res2);
  console.log("Response:", res2.statusCode, res2._json);
  if (res2.statusCode !== 400) throw new Error("Expected a wrong code to be rejected");

  console.log("\n--- 3. verify-otp with CORRECT code (expect a new account) ---");
  const { req: req3, res: res3 } = mockReqRes({ phone, code });
  await verifyOtp(req3, res3);
  console.log("Response:", res3.statusCode, res3._json);
  if (res3.statusCode !== 200 || !res3._json.isNewAccount) {
    throw new Error("Expected a new account to be created on first successful verify");
  }
  if (res3._json.account.membership.fee !== 11.99) {
    throw new Error("New account did not carry the expected $11.99 membership fee");
  }

  console.log("\n--- 4. reused code should now fail ---");
  const { req: req3b, res: res3b } = mockReqRes({ phone, code });
  await verifyOtp(req3b, res3b);
  console.log("Response:", res3b.statusCode, res3b._json);
  if (res3b.statusCode !== 400) throw new Error("Expected a reused/consumed code to be rejected");

  console.log("\n--- 5. send-otp + verify-otp again (expect the SAME account, not new) ---");
  const { req: req4, res: res4 } = mockReqRes({ phone });
  await sendOtp(req4, res4);
  const code2 = extractCode();
  const { req: req5, res: res5 } = mockReqRes({ phone, code: code2 });
  await verifyOtp(req5, res5);
  console.log("Response:", res5.statusCode, res5._json);
  if (res5.statusCode !== 200 || res5._json.isNewAccount) {
    throw new Error("Expected an EXISTING account on second login, not a new one");
  }

  console.log("\n✅ All checks passed.");
}

main().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exitCode = 1;
});
