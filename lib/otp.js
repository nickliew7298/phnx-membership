// lib/otp.js
// Shared "generate + store + send" OTP logic, used by both the plain
// send-otp endpoint and login-start (first-time / forgot-PIN path).

const { getKv } = require("./kv");
const { sendWhatsAppText } = require("./whatsapp");

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function sendOtpFor(phone) {
  const kv = await getKv();
  const code = generateOtp();
  await kv.set(`otp:${phone}`, { code, expiresAt: Date.now() + OTP_TTL_MS, attempts: 0 });
  await sendWhatsAppText(phone, `Your PHNX verification code is ${code}. It expires in 5 minutes.`);
}

module.exports = { sendOtpFor, OTP_TTL_MS };
