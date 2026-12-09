/* SMS delivery for OTP codes.

   Honest position before the code: real SMS is NOT free in India. TRAI
   requires transactional SMS to go through DLT registration — you register
   the business entity, the sender id and the exact message template, which
   takes days and needs a paid provider (MSG91, Fast2SMS, Gupshup…).

   What IS free and works today:

     console   print to the terminal. Default.

     twilio    trial account gives free credit and can send to numbers you
               have VERIFIED in the console. That is enough to text your own
               phone during a demo. It cannot text arbitrary numbers.

     whatsapp  Twilio's WhatsApp sandbox. Free, no DLT, works to any number
               that has joined the sandbox by messaging the join code once.
               Often the easiest "it arrived on my phone" demo.

     msg91     MSG91's Flow API — an Indian provider, so it delivers reliably
               to Indian numbers where Twilio can be patchy. It still needs
               DLT: an approved entity id, sender id and message template,
               and the template id goes in MSG91_TEMPLATE_ID.
               Note this sends OUR code through their pipe; we keep our own
               hashing, expiry and attempt limits rather than handing the
               whole OTP lifecycle to their /otp endpoint.

   The twilio package is only loaded if you actually pick a twilio mode, so
   you do not need it installed unless you use it:  npm install twilio */

let client = null;

function getClient() {
  if (client) return client;
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) throw new Error('TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are not set in .env');

  let twilio;
  try {
    twilio = require('twilio');
  } catch (e) {
    throw new Error('The twilio package is not installed. Run: npm install twilio');
  }
  client = twilio(sid, token);
  return client;
}

/** E.164 is what every SMS provider wants: +<country><number>, no spaces. */
function toE164(raw, defaultCountry = '+91') {
  if (!raw) return null;
  const trimmed = String(raw).replace(/[\s\-()]/g, '');
  if (trimmed.startsWith('+')) return trimmed;
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;
  return defaultCountry + digits.slice(-10);   // last 10 digits
}

/** MSG91 Flow API. The template on their dashboard must contain ##var1##,
 *  which is where the code is substituted. */
async function sendViaMsg91(to, code, minutes) {
  const authkey = process.env.MSG91_AUTHKEY;
  const template = process.env.MSG91_TEMPLATE_ID;
  if (!authkey) throw new Error('MSG91_AUTHKEY is not set in .env');
  if (!template) throw new Error('MSG91_TEMPLATE_ID is not set (the DLT-approved template)');

  // MSG91 wants the number WITHOUT a leading +
  const mobiles = to.replace(/^\+/, '');

  const res = await fetch('https://control.msg91.com/api/v5/flow/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', authkey },
    body: JSON.stringify({
      template_id: template,
      short_url: '0',
      recipients: [{ mobiles, var1: code, var2: String(minutes) }],
    }),
  });

  const data = await res.json().catch(() => ({}));
  // MSG91 answers 200 with { type: 'error' } on failure, so check the body too.
  if (!res.ok || data.type === 'error') {
    throw new Error(data.message || `MSG91 returned ${res.status}`);
  }
  return data.request_id || 'sent';
}

/** Send the code by SMS or WhatsApp. Never throws — returns true/false. */
async function sendOtpSms(user, code, minutes) {
  const mode = (process.env.SMS_MODE || 'console').toLowerCase();
  if (mode === 'console') return false;

  const to = toE164(user.phone, process.env.SMS_DEFAULT_COUNTRY || '+91');
  if (!to) {
    console.warn(`  [sms] ${user.email} has no phone number on the account.\n`);
    return false;
  }

  const body = `${code} is your Apollo City Hospital sign-in code. It expires in ${minutes} minutes.`;

  try {
    if (mode === 'msg91') {
      const id = await sendViaMsg91(to, code, minutes);
      console.log(`  [sms] MSG91 accepted for ${to} (${id})\n`);
      return true;
    }

    const c = getClient();
    const isWa = mode === 'whatsapp';
    const from = isWa
      ? (process.env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886')  // sandbox number
      : process.env.TWILIO_SMS_FROM;

    if (!from) throw new Error(isWa ? 'TWILIO_WHATSAPP_FROM is not set' : 'TWILIO_SMS_FROM is not set');

    const msg = await c.messages.create({
      body,
      from,
      to: isWa ? `whatsapp:${to}` : to,
    });

    console.log(`  [sms] ${isWa ? 'WhatsApp' : 'SMS'} sent to ${to} (sid ${msg.sid})\n`);
    return true;
  } catch (err) {
    // A failed text must never stop a login — the code is printed anyway.
    console.warn(`  [sms] could not send (${err.message}). The code above still works.\n`);
    return false;
  }
}

module.exports = { sendOtpSms, toE164 };
