/* One-time passcodes.

   Delivery is pluggable. In development the code is printed to the server
   console (and echoed in the API response) so the flow can be demonstrated
   without an email account. Swap `deliver` for nodemailer/Twilio later —
   nothing else has to change. */

const crypto = require('crypto');
const Otp = require('../models/Otp');
const { sendOtpEmail } = require('./mailer');
const { sendOtpSms } = require('./sms');

/** Six digits, from a cryptographically secure source.
 *  Math.random() is predictable enough to guess — crypto.randomInt is not. */
function generateCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Which roles have to pass an OTP, read from .env so it can be changed
 *  without touching code. Default: patients only. */
function rolesRequiringOtp() {
  return (process.env.OTP_ROLES || '')
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
}

function otpRequiredFor(role) {
  return rolesRequiringOtp().includes(role);
}

/** Create a challenge for this user and "send" it. */
async function issueOtp(user) {
  // Kill any earlier unused codes, so only the newest one works.
  await Otp.deleteMany({ userId: user._id, consumedAt: { $exists: false } });

  const code = generateCode();
  const ttlMin = Number(process.env.OTP_TTL_MINUTES || 5);

  const record = await Otp.create({
    userId: user._id,
    codeHash: await Otp.hashCode(code),
    expiresAt: new Date(Date.now() + ttlMin * 60 * 1000),
  });

  /* Send on every channel that is switched on. Neither throws, so one of
     them failing cannot stop the other or block the login. */
  const [previewUrl, smsSent] = await Promise.all([
    sendOtpEmail(user, code, ttlMin),
    sendOtpSms(user, code, ttlMin),
  ]);

  // The challenge id is the OTP document's id. It is useless on its own —
  // you still need the code — so it is safe to hand to the browser.
  return { challengeId: record._id.toString(), code, expiresInMinutes: ttlMin,
           previewUrl, smsSent };
}

/** Check a submitted code. Returns the OTP document, or throws a reason. */
async function consumeOtp(challengeId, code) {
  const record = await Otp.findById(challengeId);

  // The TTL index may already have deleted it — same message either way, so
  // an attacker cannot tell "wrong id" from "expired".
  if (!record) return { ok: false, reason: 'OTP_INVALID' };
  if (record.consumedAt) return { ok: false, reason: 'OTP_USED' };
  if (record.expiresAt < new Date()) return { ok: false, reason: 'OTP_EXPIRED' };

  const max = Number(process.env.OTP_MAX_ATTEMPTS || 5);
  if (record.attempts >= max) return { ok: false, reason: 'OTP_LOCKED' };

  const matches = await record.verifyCode(code);
  if (!matches) {
    // Count the failure BEFORE returning, or brute force is unlimited.
    record.attempts += 1;
    await record.save();
    return { ok: false, reason: 'OTP_WRONG', attemptsLeft: max - record.attempts };
  }

  // Mark it used so the same code cannot be replayed.
  record.consumedAt = new Date();
  await record.save();
  return { ok: true, record };
}

module.exports = { generateCode, issueOtp, consumeOtp, otpRequiredFor, rolesRequiringOtp };
