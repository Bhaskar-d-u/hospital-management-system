/* Email delivery for OTP codes.

   Three modes, picked with MAIL_MODE in .env. All three are free:

     console  — print to the terminal. No network. The default.

     ethereal — nodemailer's own test SMTP. It creates a throwaway mailbox on
                the fly (no signup, no card) and really sends the message, then
                gives a URL where you can open it. Nothing reaches a real
                inbox, which is exactly what you want for a demo.

     smtp     — a real server (Gmail, Brevo, Mailtrap, a local Mailpit…).
                Credentials come from .env; this file never contains any.

   Everything is wrapped so that a mail failure can never block a login —
   the code is always printed to the console as well. */

const nodemailer = require('nodemailer');

let transporter = null;
let etherealUser = null;

/** Build the transport once, lazily, so startup never waits on the network. */
async function getTransport() {
  if (transporter) return transporter;
  const mode = (process.env.MAIL_MODE || 'console').toLowerCase();

  if (mode === 'ethereal') {
    // Creates a real (disposable) SMTP account. Needs internet, no account.
    const acct = await nodemailer.createTestAccount();
    etherealUser = acct.user;
    transporter = nodemailer.createTransport({
      host: acct.smtp.host, port: acct.smtp.port, secure: acct.smtp.secure,
      auth: { user: acct.user, pass: acct.pass },
    });
    console.log(`[mail] ethereal mailbox ready: ${acct.user}`);
    return transporter;
  }

  if (mode === 'smtp') {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || 'false') === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
    return transporter;
  }

  return null; // console mode
}

function html(name, code, minutes) {
  return `<!doctype html><html><body style="margin:0;background:#f5f8fc;
    font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center" style="padding:32px 16px">
        <table role="presentation" width="100%" style="max-width:460px;background:#fff;
          border:1px solid #dbe3ec;border-radius:12px" cellpadding="0" cellspacing="0">
          <tr><td style="padding:28px 30px">
            <p style="margin:0 0 4px;font-size:12px;letter-spacing:.14em;
              text-transform:uppercase;color:#1660c9;font-weight:700">Apollo City Hospital</p>
            <h1 style="margin:0 0 10px;font-size:22px;color:#152033">Your sign-in code</h1>
            <p style="margin:0 0 20px;font-size:15px;color:#5b6b82;line-height:1.6">
              Hello ${name || 'there'}, use this code to finish signing in.
              It expires in ${minutes} minutes.</p>
            <div style="padding:16px;border-radius:10px;background:#f5f8fc;
              border:1px solid #dbe3ec;text-align:center">
              <span style="font-family:ui-monospace,Menlo,monospace;font-size:30px;
                font-weight:700;letter-spacing:.32em;color:#152033">${code}</span>
            </div>
            <p style="margin:20px 0 0;font-size:13px;color:#5b6b82;line-height:1.6">
              If you did not try to sign in, ignore this email — nobody can use
              the code without your password.</p>
          </td></tr>
        </table>
        <p style="margin:16px 0 0;font-size:12px;color:#8b9bb0">
          Coursework demo. Not a real hospital.</p>
      </td></tr>
    </table></body></html>`;
}

/** Send the code. Returns a preview URL when one exists (ethereal only). */
async function sendOtpEmail(user, code, minutes) {
  // Always print it, whatever the mode — the demo must never be blocked.
  console.log(
    `\n  ──────────────────────────────────────────────\n` +
    `   OTP for ${user.email}\n` +
    `   CODE: ${code}      (valid ${minutes} minutes)\n` +
    `  ──────────────────────────────────────────────\n`
  );

  try {
    const t = await getTransport();
    if (!t) return null;                       // console mode, nothing to send

    const info = await t.sendMail({
      from: process.env.MAIL_FROM || '"Apollo City Hospital" <no-reply@hospital.test>',
      to: user.email,
      subject: `${code} is your Apollo City Hospital sign-in code`,
      text: `Your sign-in code is ${code}. It expires in ${minutes} minutes.`,
      html: html(user.name, code, minutes),
    });

    const preview = nodemailer.getTestMessageUrl(info) || null;
    if (preview) console.log(`  [mail] open the email: ${preview}\n`);
    else console.log(`  [mail] sent to ${user.email} (id ${info.messageId})\n`);
    return preview;
  } catch (err) {
    // Never let mail trouble stop someone signing in.
    console.warn(`  [mail] could not send (${err.message}). The code above still works.\n`);
    return null;
  }
}

module.exports = { sendOtpEmail };
