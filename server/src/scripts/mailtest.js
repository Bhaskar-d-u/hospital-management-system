/* Send one test email with the current MAIL_MODE settings.
   Usage: npm run mailtest -- you@gmail.com */
require('dotenv').config();
const { sendOtpEmail } = require('../utils/mailer');

(async () => {
  const to = process.argv.find((a) => a.includes('@'));
  if (!to) {
    console.error('\n  Give an address:  npm run mailtest -- you@gmail.com\n');
    process.exit(1);
  }

  const mode = process.env.MAIL_MODE || 'console';
  console.log(`\n  MAIL_MODE = ${mode}`);
  if (mode === 'smtp') {
    console.log(`  host      = ${process.env.SMTP_HOST}:${process.env.SMTP_PORT}`);
    console.log(`  user      = ${process.env.SMTP_USER || '(empty!)'}`);
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.error('\n  SMTP_USER / SMTP_PASS are empty. Fill them in .env first.\n');
      process.exit(1);
    }
  }

  const preview = await sendOtpEmail({ email: to, name: 'Test' }, '123456', 5);

  if (preview) console.log(`  Open it: ${preview}\n`);
  else if (mode === 'smtp') console.log(`  If no error appeared above, check the inbox for ${to}\n`);
  process.exit(0);
})();
