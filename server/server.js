require('./src/config/loadEnv')();
const app = require('./src/app');
const { connectDB } = require('./src/config/db');
const { smsProblems } = require('./src/utils/sms');

const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes('replace-me')) {
  console.error('\n  JWT_SECRET is missing or still the placeholder. Edit server/.env.\n');
  process.exit(1);
}

/* Catch a half-filled SMS provider at boot rather than halfway through
   someone's login, where the only symptom is a code that never arrives. */
const smsMode = (process.env.SMS_MODE || 'console').toLowerCase();
const smsMissing = smsProblems(smsMode);
if (smsMissing.length) {
  console.warn(`\n  [sms] SMS_MODE=${smsMode} but still missing:`);
  for (const item of smsMissing) console.warn(`          - ${item}`);
  console.warn('  [sms] OTP delivery may fail until these settings are complete.');
  console.warn('  [sms] Check the settings with: npm run smstest -- 9876543210\n');
}

(async () => {
  try {
    await connectDB(process.env.MONGODB_URI);
    app.listen(PORT, () => {
      console.log(`[api] listening on http://localhost:${PORT}`);
      console.log(`[api] OTP required for roles: ${process.env.OTP_ROLES || '(none)'}`);
      console.log(`[api] OTP delivery: mail=${process.env.MAIL_MODE || 'console'} `
                + `sms=${smsMode}`);
    });
  } catch (err) {
    console.error('[api] failed to start:', err.message);
    process.exit(1);
  }
})();
