const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  register,
  resendRegistrationOtp,
  login,
  verifyOtp,
  verifyRegistration,
  me,
  logout,
} = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

/* Password and OTP guessing is cheap unless you make it expensive, so auth
   routes are rate limited per IP.

   The number is a judgement call: low enough to make scripted guessing
   useless, high enough that a real person — or a live demo signing in as
   three roles with a couple of OTP retries — never meets it. Tune with
   AUTH_RATE_LIMIT in .env. */
const authLimiter = rateLimit({
  windowMs: Number(process.env.AUTH_RATE_WINDOW_MIN || 15) * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT || 100),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts. Try again in a few minutes.', code: 'RATE_LIMITED' } },
});

router.post('/register', authLimiter, register);
router.post('/resend-registration-otp', authLimiter, resendRegistrationOtp);
router.post('/login', authLimiter, login);
router.post('/verify-otp', authLimiter, verifyOtp);
router.post('/verify-registration', authLimiter, verifyRegistration);

router.get('/me', authenticate, me);     // needs a valid token
router.post('/logout', authenticate, logout);

module.exports = router;
