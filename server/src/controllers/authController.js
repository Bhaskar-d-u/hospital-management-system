/* Requirements 3, 4, 5, 6, 12, 13, 14 and the OTP step. */

const User = require('../models/User');
const { ApiError } = require('../middleware/errorHandler');
const { signToken } = require('../utils/token');
const { issueOtp, consumeOtp, otpRequiredFor } = require('../utils/otp');

const isDev = () => process.env.NODE_ENV !== 'production';

/* POST /api/auth/register
   Requirement 3 (store in MongoDB), 4 (bcrypt), 14 (pending approval). */
async function register(req, res, next) {
  try {
    const { name, email, password, role, specialization, licenseNumber, employeeId, phone } = req.body;

    if (!name || !email || !password || !role) {
      throw new ApiError(400, 'Name, email, password and role are all required.', 'MISSING_FIELDS');
    }
    if (!User.ROLES.includes(role)) {
      throw new ApiError(400, `Role must be one of: ${User.ROLES.join(', ')}.`, 'BAD_ROLE');
    }
    if (String(password).length < 8) {
      throw new ApiError(400, 'Password must be at least 8 characters.', 'WEAK_PASSWORD');
    }

    /* Requirement 14. Patients are usable immediately; clinical and desk staff
       wait for a human to approve them (see scripts/approve.js). This is the
       whole reason a stranger cannot sign up as a doctor and read patient data. */
    const status = role === 'patient' ? 'active' : 'pending';

    const user = await User.create({
      name,
      email,
      passwordHash: await User.hashPassword(password), // requirement 4
      role,
      status,
      specialization,
      licenseNumber,
      employeeId,
      phone,
    });
    // A duplicate email rejects at the unique index and is turned into a 409
    // by errorHandler — requirement 13.

    res.status(201).json({
      user: user.toPublic(),
      message:
        status === 'pending'
          ? 'Registered. A ' + role + ' account must be approved by an administrator before it can sign in.'
          : 'Registered. You can sign in now.',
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
    if (!email || !password) {
      throw new ApiError(400, 'Email and password are required.', 'MISSING_FIELDS');
    }

    /* passwordHash is select:false in the schema, so ask for it explicitly. */
    const user = await User.findOne({ email: String(email).toLowerCase() }).select('+passwordHash');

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

    // Requirement 14 again — approval is enforced at login, not just signup.
    if (user.status === 'pending') {
      throw new ApiError(403, 'Your account is awaiting administrator approval.', 'ACCOUNT_PENDING');
    }
    if (user.status === 'rejected') {
      throw new ApiError(403, 'This account was not approved.', 'ACCOUNT_REJECTED');
    }

    /* --- the OTP branch --- */
    if (otpRequiredFor(user.role)) {
      const { challengeId, code, expiresInMinutes, previewUrl } = await issueOtp(user);
      return res.status(200).json({
        otpRequired: true,
        challengeId,
        expiresInMinutes,
        message: `We sent a 6-digit code. It expires in ${expiresInMinutes} minutes.`,
        // Development convenience ONLY. Guarded so they can never leak in prod.
        devCode: isDev() ? code : undefined,
        previewUrl: isDev() ? previewUrl : undefined,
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
    if (!challengeId || !code) {
      throw new ApiError(400, 'challengeId and code are both required.', 'MISSING_FIELDS');
    }

    const result = await consumeOtp(challengeId, code);
    if (!result.ok) {
      const messages = {
        OTP_INVALID: 'That code is not valid. Start the sign-in again.',
        OTP_USED: 'That code has already been used.',
        OTP_EXPIRED: 'That code has expired. Start the sign-in again.',
        OTP_LOCKED: 'Too many wrong attempts. Start the sign-in again.',
        OTP_WRONG: 'Incorrect code.',
      };
      throw new ApiError(401, messages[result.reason] || 'Code rejected.', result.reason, {
        attemptsLeft: result.attemptsLeft,
      });
    }

    const user = await User.findById(result.record.userId);
    if (!user || user.status !== 'active') {
      throw new ApiError(403, 'This account is not active.', 'ACCOUNT_NOT_ACTIVE');
    }

    user.lastLoginAt = new Date();
    await user.save();

    res.json({ token: signToken(user), user: user.toPublic() });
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

module.exports = { register, login, verifyOtp, me, logout };
