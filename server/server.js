require('dotenv').config();
const app = require('./src/app');
const { connectDB } = require('./src/config/db');

const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes('replace-me')) {
  console.error('\n  JWT_SECRET is missing or still the placeholder. Edit server/.env.\n');
  process.exit(1);
}

(async () => {
  try {
    await connectDB(process.env.MONGODB_URI);
    app.listen(PORT, () => {
      console.log(`[api] listening on http://localhost:${PORT}`);
      console.log(`[api] OTP required for roles: ${process.env.OTP_ROLES || '(none)'}`);
    });
  } catch (err) {
    console.error('[api] failed to start:', err.message);
    process.exit(1);
  }
})();
