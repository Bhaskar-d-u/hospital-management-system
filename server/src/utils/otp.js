/* One-time passcodes are delivered only through MSG91 phone verification. */
const Otp = require('../models/Otp');
const crypto = require('crypto');
const { ApiError } = require('../middleware/errorHandler');
const {
  sendViaMsg91Widget,
  verifyViaMsg91Widget,
  sendViaMsg91,
  toE164,
} = require('./sms');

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

/** Create a challenge and deliver it only through MSG91 to the user's phone. */
async function issueOtp(user, purpose = 'login') {
  const mode = (process.env.SMS_MODE || '').toLowerCase();
  if (mode !== 'msg91-widget' && mode !== 'msg91') {
    throw new ApiError(503, 'Phone OTP delivery is not configured. Set SMS_MODE to msg91-widget or msg91.', 'OTP_PROVIDER_NOT_CONFIGURED');
  }
  if (!user.phone) {
    throw new ApiError(400, 'A phone number is required to receive the verification code.', 'PHONE_REQUIRED');
  }
  const phone = toE164(user.phone, process.env.SMS_DEFAULT_COUNTRY || '+91');
  if (!phone) {
    throw new ApiError(400, 'Enter a valid phone number to receive the verification code.', 'INVALID_PHONE');
  }

  const ttlMin = Number(process.env.OTP_TTL_MINUTES || 5);
  const expiresAt = new Date(Date.now() + ttlMin * 60 * 1000);
  let provider;
  let reqId;
  let codeHash;

  if (mode === 'msg91-widget') {
    reqId = await sendViaMsg91Widget(phone);
    provider = 'msg91-widget';
  } else {
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    await sendViaMsg91(phone, code, ttlMin);
    codeHash = await Otp.hashCode(code);
    provider = 'msg91';
  }

  // Keep the previous challenge usable if MSG91 refuses the new request.
  await Otp.deleteMany({ userId: user._id, purpose, consumedAt: { $exists: false } });
  const record = await Otp.create({
    userId: user._id,
    purpose,
    provider,
    reqId,
    codeHash,
    phone,
    expiresAt,
  });

  return {
    challengeId: record._id.toString(),
    expiresInMinutes: ttlMin,
    delivery: 'sms',
    destination: `***${phone.replace(/\D/g, '').slice(-4)}`,
    provider,
  };
}

/** Check a submitted code. Returns the OTP document, or throws a reason. */
async function consumeOtp(challengeId, code, purpose = 'login') {
  const record = await Otp.findById(challengeId);

  // The TTL index may already have deleted it — same message either way, so
  // an attacker cannot tell "wrong id" from "expired".
  if (!record) return { ok: false, reason: 'OTP_INVALID' };
  if (record.purpose !== purpose) return { ok: false, reason: 'OTP_INVALID' };
  if (record.consumedAt) return { ok: false, reason: 'OTP_USED' };
  if (record.expiresAt < new Date()) return { ok: false, reason: 'OTP_EXPIRED' };

  const max = Number(process.env.OTP_MAX_ATTEMPTS || 5);
  if (record.attempts >= max) return { ok: false, reason: 'OTP_LOCKED' };
  if (record.provider !== 'msg91-widget' && record.provider !== 'msg91') {
    return { ok: false, reason: 'OTP_INVALID' };
  }

  const matches = record.provider === 'msg91-widget'
    ? await verifyViaMsg91Widget(record.reqId, code)
    : await record.verifyCode(code);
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

module.exports = { issueOtp, consumeOtp, otpRequiredFor, rolesRequiringOtp };
