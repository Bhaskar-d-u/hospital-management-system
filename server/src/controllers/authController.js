/* Requirements 3, 4, 5, 6, 12, 13, 14 and the OTP step. */

const User = require('../models/User');
const { ApiError } = require('../middleware/errorHandler');
const { signToken } = require('../utils/token');
const { issueOtp, consumeOtp, otpRequiredFor } = require('../utils/otp');

function challengeResponse(challenge, purpose) {
  return {
    otpRequired: true,
    purpose,
    challengeId: challenge.challengeId,
    expiresInMinutes: challenge.expiresInMinutes,
    delivery: challenge.delivery,
    destination: challenge.destination,
  };
}

function otpError(result) {
  const messages = {
    OTP_INVALID: 'That code is not valid. Start again.',
    OTP_USED: 'That code has already been used.',
    OTP_EXPIRED: 'That code has expired. Request a new code.',
    OTP_LOCKED: 'Too many wrong attempts. Request a new code.',
    OTP_WRONG: 'Incorrect code.',
  };
  return new ApiError(401, messages[result.reason] || 'Code rejected.', result.reason, {
    attemptsLeft: result.attemptsLeft,
  });
}

function isAccountVerified(user) {
  return user.emailVerified || user.phoneVerified;
}

/* POST /api/auth/register
   Requirement 3 (store in MongoDB), 4 (bcrypt), 14 (pending approval). */
async function register(req, res, next) {
  try {
    const { name, email, password, role, specialization, licenseNumber, employeeId, phone } = req.body;

    if (!name || !email || !password || !role) {
      throw new ApiError(400, 'Name, email, password and role are all required.', 'MISSING_FIELDS');
    }
    if (typeof email !== 'string' || typeof password !== 'string') {
      throw new ApiError(400, 'Enter a valid email address and password.', 'INVALID_INPUT');
    }
    if (typeof phone !== 'string' || !phone.trim()) {
      throw new ApiError(400, 'A phone number is required to receive the verification code.', 'PHONE_REQUIRED');
    }
    if (!User.ROLES.includes(role)) {
      throw new ApiError(400, `Role must be one of: ${User.ROLES.join(', ')}.`, 'BAD_ROLE');
    }
    if (password.length < 8) {
      throw new ApiError(400, 'Password must be at least 8 characters.', 'WEAK_PASSWORD');
    }

    /* Requirement 14. Patients can use their account after phone verification;
       clinical and desk staff
       wait for a human to approve them (see scripts/approve.js). This is the
       whole reason a stranger cannot sign up as a doctor and read patient data. */
    const status = role === 'patient' ? 'active' : 'pending';

    const user = await User.create({
      name,
      email,
      passwordHash: await User.hashPassword(password), // requirement 4
      role,
      status,
      emailVerified: false,
      specialization,
      licenseNumber,
      employeeId,
      phone,
    });
    // A duplicate email rejects at the unique index and is turned into a 409
    // by errorHandler — requirement 13.

    const challenge = await issueOtp(user, 'registration');
    res.status(201).json({
      ...challengeResponse(challenge, 'registration'),
      email: user.email,
      message: 'Account created. Enter the verification code to continue.',
    });
  } catch (err) {
    next(err);
  }
}

/* POST /api/auth/resend-registration-otp
   Password confirmation prevents this endpoint from becoming an OTP-spam
   or account-enumeration oracle. */
async function resendRegistrationOtp(req, res, next) {
  try {
    const { email, password } = req.body;
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      throw new ApiError(400, 'Email and password are required.', 'MISSING_FIELDS');
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
    const invalid = new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    if (!user || !await user.verifyPassword(password)) throw invalid;
    if (isAccountVerified(user)) {
      throw new ApiError(409, 'This account has already been verified.', 'ALREADY_VERIFIED');
    }

    const challenge = await issueOtp(user, 'registration');
    res.json({
      ...challengeResponse(challenge, 'registration'),
      email: user.email,
      message: 'A new verification code has been sent.',
    });
  } catch (err) {
    next(err);
  }
}

/* POST /api/auth/login
   Requirement 5 (validate credentials), 6 (issue JWT), plus the OTP branch. */
async function login(req, res, next) {
  try {
    const { email, password, role } = req.body;
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      throw new ApiError(400, 'Email and password are required.', 'MISSING_FIELDS');
    }

    /* passwordHash is select:false in the schema, so ask for it explicitly. */
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');

    /* One message whether the email is unknown or the password is wrong.
       Two different messages would let anyone discover which emails are
       registered, one guess at a time. Requirement 13. */
    const invalid = new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    if (!user) throw invalid;

    const ok = await user.verifyPassword(password);
    if (!ok) throw invalid;

    /* The login form says which role it is for. Checking it here stops a
       patient signing in through the doctor form and getting a patient token
       that the UI then treats as a doctor. Requirement 11. */
    if (role && user.role !== role) {
      throw new ApiError(403, `This account is registered as a ${user.role}, not a ${role}.`, 'ROLE_MISMATCH');
    }

    if (!isAccountVerified(user)) {
      throw new ApiError(403, 'Verify your phone number before signing in.', 'CONTACT_NOT_VERIFIED');
    }

    // Requirement 14 again — approval is enforced at login, not just signup.
    if (user.status === 'pending') {
      throw new ApiError(403, 'Your account is awaiting administrator approval.', 'ACCOUNT_PENDING');
    }
    if (user.status === 'rejected') {
      throw new ApiError(403, 'This account was not approved.', 'ACCOUNT_REJECTED');
    }

    /* --- the OTP branch --- */
    if (otpRequiredFor(user.role)) {
      const challenge = await issueOtp(user, 'login');
      return res.status(200).json({
        ...challengeResponse(challenge, 'login'),
        message: `We sent a 6-digit code. It expires in ${challenge.expiresInMinutes} minutes.`,
      });
    }

    user.lastLoginAt = new Date();
    await user.save();

    res.json({ token: signToken(user), user: user.toPublic() }); // requirement 6
  } catch (err) {
    next(err);
  }
}

/* POST /api/auth/verify-otp — second half of login for OTP roles. */
async function verifyOtp(req, res, next) {
  try {
    const { challengeId, code } = req.body;
    if (typeof challengeId !== 'string' || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      throw new ApiError(400, 'A challenge ID and 6-digit code are required.', 'INVALID_INPUT');
    }

    const result = await consumeOtp(challengeId, code, 'login');
    if (!result.ok) throw otpError(result);

    const user = await User.findById(result.record.userId);
    if (!user || !isAccountVerified(user) || user.status !== 'active') {
      throw new ApiError(403, 'This account is not active.', 'ACCOUNT_NOT_ACTIVE');
    }

    user.lastLoginAt = new Date();
    await user.save();

    res.json({ token: signToken(user), user: user.toPublic() });
  } catch (err) {
    next(err);
  }
}

/* POST /api/auth/verify-registration — mark the registration contact verified without
   creating a login session. Staff still need the separate admin approval. */
async function verifyRegistration(req, res, next) {
  try {
    const { challengeId, code } = req.body;
    if (typeof challengeId !== 'string' || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      throw new ApiError(400, 'A challenge ID and 6-digit code are required.', 'INVALID_INPUT');
    }

    const result = await consumeOtp(challengeId, code, 'registration');
    if (!result.ok) throw otpError(result);

    const user = await User.findById(result.record.userId);
    if (!user) throw new ApiError(404, 'Account not found.', 'USER_GONE');
    if (isAccountVerified(user)) {
      throw new ApiError(409, 'This account has already been verified.', 'ALREADY_VERIFIED');
    }

    user.phoneVerified = true;
    await user.save();

    const message = user.status === 'pending'
      ? `Phone verified. Your ${user.role} account is awaiting administrator approval.`
      : 'Phone verified. You can now sign in.';
    res.json({ user: user.toPublic(), message, verificationMethod: 'phone' });
  } catch (err) {
    next(err);
  }
}

/* GET /api/auth/me — who does this token belong to? Used by React on reload. */
async function me(req, res) {
  res.json({ user: req.user.toPublic() });
}

/* POST /api/auth/logout — requirement 12.
   A JWT is stateless: the server cannot "cancel" one, so logging out means the
   client throws its token away. This endpoint exists so the client has one
   call to make, and so a future token blacklist has somewhere to live. */
async function logout(_req, res) {
  res.json({ message: 'Signed out. Discard the token on the client.' });
}

module.exports = {
  register,
  resendRegistrationOtp,
  login,
  verifyOtp,
  verifyRegistration,
  me,
  logout,
};
