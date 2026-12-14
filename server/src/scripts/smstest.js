/* Send one test code with the current SMS_MODE settings, without going
   through a login. Use this to get MSG91's own error message instead of
   guessing why nothing arrived.

   Usage:  npm run smstest -- 9876543210
           npm run smstest -- +919876543210
*/
require('dotenv').config();
const {
  toE164, msg91Config, msg91Problems, buildMsg91Body, sendViaMsg91,
  sendOtpSms, MSG91_ENDPOINT,
} = require('../utils/sms');

const mask = (s) => (s ? s.slice(0, 4) + '…' + s.slice(-2) : '(empty)');

(async () => {
  const raw = process.argv.slice(2).find((a) => /\d{6,}/.test(a));
  if (!raw) {
    console.error('\n  Give a number:  npm run smstest -- 9876543210\n');
    process.exit(1);
  }

  const mode = (process.env.SMS_MODE || 'console').toLowerCase();
  const to = toE164(raw, process.env.SMS_DEFAULT_COUNTRY || '+91');
  const code = '123456';
  const minutes = Number(process.env.OTP_TTL_MINUTES || 5);

  console.log(`\n  SMS_MODE = ${mode}`);
  console.log(`  number   = ${raw}  ->  ${to}`);

  if (mode === 'console') {
    console.log('\n  Nothing will be sent: SMS_MODE is console.');
    console.log('  Set SMS_MODE=msg91 (or whatsapp) in server/.env first.\n');
    process.exit(0);
  }

  if (mode === 'msg91') {
    const cfg = msg91Config();
    const missing = msg91Problems(cfg);

    console.log(`  endpoint = ${MSG91_ENDPOINT}`);
    console.log(`  authkey  = ${mask(cfg.authkey)}`);
    console.log(`  flow id  = ${cfg.flowId || '(empty)'}`);
    console.log(`  sender   = ${cfg.sender || '(empty)'}`);
    console.log(`  code var = ${cfg.codeVar}`
                + (cfg.expiryVar ? `   expiry var = ${cfg.expiryVar}` : ''));

    if (missing.length) {
      console.error(`\n  Not configured. Missing: ${missing.join(', ')}`);
      console.error('  Fill these in server/.env, then run this again.\n');
      process.exit(1);
    }

    const body = buildMsg91Body(to, code, minutes, cfg);
    console.log('\n  request body (this is exactly what is POSTed):');
    console.log('  ' + JSON.stringify(body, null, 2).replace(/\n/g, '\n  '));

    try {
      const id = await sendViaMsg91(to, code, minutes);
      console.log(`\n  MSG91 accepted it. Request id: ${id}`);
      console.log('  "Accepted" means queued, not delivered. If nothing');
      console.log('  arrives, the usual reasons are:');
      console.log('    - the account is still in DEMO (KYC not complete)');
      console.log('    - the DLT template is not approved, or does not match');
      console.log(`    - the flow's variable is not named "${cfg.codeVar}"`);
      console.log('      (MSG91 matches variable names case-sensitively)\n');
    } catch (err) {
      console.error(`\n  MSG91 refused it: ${err.message}`);
      console.error('\n  Common replies and what they mean:');
      console.error('    "flow id missing"      - MSG91_FLOW_ID is wrong or empty');
      console.error('    "sender id missing"    - MSG91_SENDER_ID is wrong');
      console.error('    "Authentication failed" - MSG91_AUTHKEY is wrong');
      console.error('    "invalid mobile no"    - the number is not in E.164\n');
      process.exit(1);
    }
    process.exit(0);
  }

  // twilio / whatsapp go through the normal path
  const sent = await sendOtpSms({ email: 'smstest', phone: to }, code, minutes);
  console.log(sent ? '\n  Sent. Check the handset.\n'
                   : '\n  Not sent — see the warning above.\n');
  process.exit(sent ? 0 : 1);
})();
