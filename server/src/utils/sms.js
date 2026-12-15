/* SMS delivery for OTP codes.

   Honest position before the code: real SMS is NOT free in India. TRAI
   requires transactional SMS to go through DLT registration — you register
   the business entity, the sender id and the exact message template, which
   takes days and needs a registered business. MSG91 accounts also stay in
   DEMO until KYC is complete, and a demo account does not deliver real
   messages. Plan around that before relying on it for a demo.

   Modes:

     console   print to the terminal. Default, always works.

     twilio    trial account gives free credit and can send to numbers you
               have VERIFIED in the console. Enough to text your own phone.
               It cannot text arbitrary numbers.

     whatsapp  Twilio's WhatsApp sandbox. Free, no DLT, works to any number
               that has joined the sandbox by messaging the join code once.
               Usually the quickest "it arrived on my phone" demo.

     msg91     MSG91's Flow API — an Indian provider, so it delivers reliably
               to Indian numbers where Twilio trial can be patchy. Needs a
               live (KYC-complete) account and a DLT-approved flow.
               Note this sends OUR code through their pipe: we keep our own
               hashing, expiry and attempt limits rather than handing the
               whole OTP lifecycle to their /otp endpoint. That way the
               security properties do not change when the channel does.

     msg91-widget  MSG91 OTP Widget owns code generation and verification.
                   The server stores its request id and verifies the code
                   with MSG91; no OTP is exposed in development responses.

   The twilio package is only loaded if you pick a twilio mode, so you do not
   need it installed unless you use it:  npm install twilio */

const MSG91_ENDPOINT = 'https://control.msg91.com/api/v5/flow/';
const MSG91_WIDGET_SEND_ENDPOINT = 'https://control.msg91.com/api/v5/widget/sendOtpMobile';
const MSG91_WIDGET_VERIFY_ENDPOINT = 'https://control.msg91.com/api/v5/widget/verifyOtp';

let client = null;

function getClient() {
  if (client) return client;
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) {
    throw new Error('TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are not set in .env');
  }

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

/* ---------------------------------------------------------------------
   MSG91
   --------------------------------------------------------------------- */

/** Everything MSG91 needs, read from .env. Exported so the test script and
 *  the boot check can report what is missing without sending anything. */
function msg91Config() {
  const flowId = process.env.MSG91_FLOW_ID || process.env.MSG91_TEMPLATE_ID || '';
  return {
    authkey: process.env.MSG91_AUTHKEY || '',
    flowId,
    sender: process.env.MSG91_SENDER_ID || '',
    // Variable names are defined by YOU when you build the flow, and MSG91
    // matches them case-sensitively. The docs' example uses VAR1.
    codeVar: process.env.MSG91_VAR_CODE || 'VAR1',
    expiryVar: process.env.MSG91_VAR_EXPIRY || '',
  };
}

/** What is stopping msg91 mode from working? Empty array = nothing. */
function msg91Problems(cfg = msg91Config()) {
  const missing = [];
  if (!cfg.authkey) missing.push('MSG91_AUTHKEY');
  if (!cfg.flowId) missing.push('MSG91_FLOW_ID');
  if (!cfg.sender) missing.push('MSG91_SENDER_ID');
  return missing;
}

function msg91WidgetConfig() {
  return {
    widgetId: process.env.MSG91_WIDGET_ID || process.env.WIDGET_ID || '',
    tokenAuth: process.env.MSG91_TOKEN_AUTH || process.env.TOKEN_AUTH || '',
  };
}

function msg91WidgetProblems(cfg = msg91WidgetConfig()) {
  const missing = [];
  if (!cfg.widgetId) missing.push('MSG91_WIDGET_ID');
  if (!cfg.tokenAuth) missing.push('MSG91_TOKEN_AUTH');
  return missing;
}

async function postMsg91Widget(endpoint, payload, action) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });

  const raw = await response.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`MSG91 Widget ${action} returned an invalid response (HTTP ${response.status}).`);
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`MSG91 Widget ${action} returned an invalid response.`);
  }
  if (!response.ok) {
    const message = typeof data.message === 'string' ? data.message : `HTTP ${response.status}`;
    throw new Error(`MSG91 Widget ${action} failed: ${message}`);
  }
  return data;
}

async function sendViaMsg91Widget(to) {
  const cfg = msg91WidgetConfig();
  const missing = msg91WidgetProblems(cfg);
  if (missing.length) {
    throw new Error(`MSG91 Widget is not configured — set ${missing.join(', ')} in server/.env.`);
  }

  const recipient = toE164(to, process.env.SMS_DEFAULT_COUNTRY || '+91');
  if (!recipient) throw new Error('A valid phone number is required for MSG91 Widget OTP.');

  const data = await postMsg91Widget(MSG91_WIDGET_SEND_ENDPOINT, {
    widgetId: cfg.widgetId,
    tokenAuth: cfg.tokenAuth,
    identifier: recipient.replace(/^\+/, ''),
  }, 'send OTP');

  if (data.type !== 'success') {
    const message = typeof data.message === 'string' ? data.message : 'request rejected';
    throw new Error(`MSG91 Widget could not send the OTP: ${message}`);
  }
  if (data['access-token'] || data.invisibleVerified) {
    throw new Error(
      'MSG91 Widget returned an invisible verification token instead of an OTP. Disable invisible OTP in the Widget settings.'
    );
  }

  const reqId = typeof data.reqId === 'string' ? data.reqId : data.message;
  if (typeof reqId !== 'string' || !reqId.trim()) {
    throw new Error(
      'MSG91 Widget did not return an OTP request ID. Disable invisible OTP in the Widget settings and try again.'
    );
  }
  return reqId.trim();
}

async function verifyViaMsg91Widget(reqId, code) {
  const cfg = msg91WidgetConfig();
  const missing = msg91WidgetProblems(cfg);
  if (missing.length) {
    throw new Error(`MSG91 Widget is not configured — set ${missing.join(', ')} in server/.env.`);
  }

  const data = await postMsg91Widget(MSG91_WIDGET_VERIFY_ENDPOINT, {
    widgetId: cfg.widgetId,
    tokenAuth: cfg.tokenAuth,
    reqId,
    otp: code,
  }, 'verify OTP');

  return data.type === 'success' || Boolean(data['access-token']);
}

/** Build the request body. Pure — no network — so it can be tested. */
function buildMsg91Body(to, code, minutes, cfg = msg91Config()) {
  // MSG91 wants the number WITHOUT a leading +, e.g. 919898989898
  const recipient = { mobiles: String(to).replace(/^\+/, '') };
  recipient[cfg.codeVar] = String(code);
  if (cfg.expiryVar) recipient[cfg.expiryVar] = String(minutes);

  const body = {
    // The official Flow docs call this flow_id. Older examples and several
    // third-party clients use template_id for the same value, and MSG91's
    // own dashboard now says "template". Sending both costs nothing and
    // means the call works whichever name your account expects.
    flow_id: cfg.flowId,
    template_id: cfg.flowId,
    sender: cfg.sender,
    short_url: '0',
    recipients: [recipient],
  };

  // route=4 is transactional. Only sent when you set it, because an
  // unexpected route is its own kind of delivery failure.
  if (process.env.MSG91_ROUTE) body.route = String(process.env.MSG91_ROUTE);

  return body;
}

/** POST to MSG91. Returns the request id. Throws with MSG91's own words. */
async function sendViaMsg91(to, code, minutes) {
  const cfg = msg91Config();
  const missing = msg91Problems(cfg);
  if (missing.length) {
    throw new Error(`not configured — set ${missing.join(', ')} in .env`);
  }

  const body = buildMsg91Body(to, code, minutes, cfg);

  const res = await fetch(MSG91_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', authkey: cfg.authkey },
    body: JSON.stringify(body),
  });

  const raw = await res.text();
  let data;
  try { data = JSON.parse(raw); } catch { data = { message: raw }; }

  /* MSG91 answers { type: 'success' | 'error', message: ... }. A failure can
     arrive with an HTTP 200, so the body has to be checked as well as the
     status — trusting res.ok alone reports success on a rejected send. */
  if (!res.ok || data.type === 'error') {
    const why = data.message || data.errors || `HTTP ${res.status}`;
    throw new Error(typeof why === 'string' ? why : JSON.stringify(why));
  }

  // On success the id comes back in `message`, not in a request_id field.
  return data.message || data.request_id || 'accepted';
}

/* ---------------------------------------------------------------------
   Twilio (sms and whatsapp modes)
   --------------------------------------------------------------------- */

/** What is stopping a twilio mode from working? Empty array = nothing.
 *  The package itself counts: it is an optional dependency, so a missing
 *  install is the most common reason whatsapp mode does nothing. */
function twilioProblems(mode = 'whatsapp') {
  const missing = [];
  if (!process.env.TWILIO_ACCOUNT_SID) missing.push('TWILIO_ACCOUNT_SID');
  if (!process.env.TWILIO_AUTH_TOKEN) missing.push('TWILIO_AUTH_TOKEN');
  if (mode === 'whatsapp') {
    if (!process.env.TWILIO_WHATSAPP_FROM) missing.push('TWILIO_WHATSAPP_FROM');
  } else if (!process.env.TWILIO_SMS_FROM) {
    missing.push('TWILIO_SMS_FROM');
  }
  try {
    require.resolve('twilio');
  } catch {
    missing.push('the twilio package (npm install twilio)');
  }
  return missing;
}

/** One entry point for every mode, so the boot check and the test script
 *  do not each need to know which settings belong to which provider. */
function smsProblems(mode = (process.env.SMS_MODE || 'console').toLowerCase()) {
  if (mode === 'console') return [];
  if (mode === 'msg91') return msg91Problems();
  if (mode === 'msg91-widget') return msg91WidgetProblems();
  if (mode === 'twilio' || mode === 'whatsapp') return twilioProblems(mode);
  return [`SMS_MODE=${mode} is not a mode this app knows`];
}

/* ---------------------------------------------------------------------
   The one function the rest of the app calls
   --------------------------------------------------------------------- */

/** Send the locally generated code by SMS or WhatsApp. Never throws — returns true/false. */
async function sendOtpSms(user, code, minutes, purpose = 'login') {
  const mode = (process.env.SMS_MODE || 'console').toLowerCase();
  if (mode === 'console') return false;
  if (mode === 'msg91-widget') return false;

  const to = toE164(user.phone, process.env.SMS_DEFAULT_COUNTRY || '+91');
  if (!to) {
    console.warn(`  [sms] ${user.email} has no phone number on the account.\n`);
    return false;
  }

  const action = purpose === 'registration' ? 'account verification' : 'sign-in';
  const body = `${code} is your Apollo City Hospital ${action} code. `
             + `It expires in ${minutes} minutes.`;

  try {
    if (mode === 'msg91') {
      const id = await sendViaMsg91(to, code, minutes);
      console.log(`  [sms] MSG91 accepted for ${to} (${id})\n`);
      return true;
    }

    const c = getClient();
    const isWa = mode === 'whatsapp';
    const from = isWa
      ? (process.env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886')  // sandbox
      : process.env.TWILIO_SMS_FROM;

    if (!from) {
      throw new Error(isWa ? 'TWILIO_WHATSAPP_FROM is not set'
                           : 'TWILIO_SMS_FROM is not set');
    }

    const msg = await c.messages.create({
      body,
      from,
      to: isWa ? `whatsapp:${to}` : to,
    });

    console.log(`  [sms] ${isWa ? 'WhatsApp' : 'SMS'} sent to ${to} (sid ${msg.sid})\n`);
    return true;
  } catch (err) {
    // A failed text must never stop verification or login; the code is printed.
    console.warn(`  [sms] could not send (${err.message}). The code above still works.\n`);
    return false;
  }
}

module.exports = {
  sendOtpSms,
  toE164,
  smsProblems,
  twilioProblems,
  msg91Config,
  msg91Problems,
  msg91WidgetConfig,
  msg91WidgetProblems,
  sendViaMsg91Widget,
  verifyViaMsg91Widget,
  buildMsg91Body,
  sendViaMsg91,
  MSG91_ENDPOINT,
  MSG91_WIDGET_SEND_ENDPOINT,
  MSG91_WIDGET_VERIFY_ENDPOINT,
};
