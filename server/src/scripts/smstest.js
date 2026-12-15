/* Send one test code with the current SMS_MODE settings, without going
   through a login. Use this to get MSG91's own error message instead of
   guessing why nothing arrived.

   Usage:  npm run smstest -- 9876543210
           npm run smstest -- +919876543210
*/
require('../config/loadEnv')();
const {
  toE164, msg91Config, msg91Problems, buildMsg91Body, sendViaMsg91,
  msg91WidgetConfig, msg91WidgetProblems, sendViaMsg91Widget,
  sendOtpSms, smsProblems, MSG91_ENDPOINT, MSG91_WIDGET_SEND_ENDPOINT,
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
    console.log('  Set SMS_MODE=msg91, msg91-widget or whatsapp in server/.env first.\n');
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

  if (mode === 'msg91-widget') {
    const cfg = msg91WidgetConfig();
    const missing = msg91WidgetProblems(cfg);
    console.log(`  endpoint   = ${MSG91_WIDGET_SEND_ENDPOINT}`);
    console.log(`  widget id  = ${mask(cfg.widgetId)}`);
    console.log(`  token auth = ${mask(cfg.tokenAuth)}`);
    if (missing.length) {
      console.error(`\n  Not configured. Missing: ${missing.join(', ')}`);
      console.error('  Fill these in server/.env, then run this again.\n');
      process.exit(1);
    }

    try {
      const reqId = await sendViaMsg91Widget(to);
      console.log(`\n  MSG91 Widget accepted the request (${reqId}).`);
      console.log('  Accepted means the request was queued, not necessarily delivered.');
      console.log('  Check that the account is live, the number is valid, and');
      console.log('  invisible OTP and captcha are disabled in the Widget settings.\n');
    } catch (err) {
      console.error(`\n  MSG91 Widget refused the request: ${err.message}\n`);
      process.exit(1);
    }
    process.exit(0);
  }

  // twilio / whatsapp
  const isWa = mode === 'whatsapp';
  const from = isWa
    ? (process.env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886')
    : process.env.TWILIO_SMS_FROM;
  console.log(`  account  = ${mask(process.env.TWILIO_ACCOUNT_SID)}`);
  console.log(`  from     = ${from || '(empty)'}`);

  const missing = smsProblems(mode);
  if (missing.length) {
    console.error('\n  Not configured. Still missing:');
    for (const item of missing) console.error(`    - ${item}`);
    if (isWa) {
      console.error('\n  TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN come from');
      console.error('  console.twilio.com — a free trial is enough.\n');
    }
    process.exit(1);
  }

  if (isWa) {
    console.log(`\n  Reminder: ${to} must have joined the sandbox first, by`);
    console.log(`  sending the join phrase to ${from.replace('whatsapp:', '')}`);
    console.log('  on WhatsApp. Until it does, Twilio accepts nothing.');
  }

  const sent = await sendOtpSms({ email: 'smstest', phone: to }, code, minutes);
  console.log(sent ? '\n  Sent. Check the handset.\n'
                   : '\n  Not sent — see the warning above.\n');
  process.exit(sent ? 0 : 1);
})();
