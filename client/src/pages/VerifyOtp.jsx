import { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/* The second half of login for roles listed in OTP_ROLES.

   The challengeId arrives through router state, not the URL, so it is not
   left sitting in browser history. Land here directly and there is nothing
   to verify, so we send you back to the role picker. */

export default function VerifyOtp() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { verifyOtp, errMessage } = useAuth();

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState((state?.expiresInMinutes ?? 5) * 60);

  // Count the code down so the user can see it going stale.
  useEffect(() => {
    if (left <= 0) return;
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [left]);

  if (!state?.challengeId) {
    return (
      <div className="auth-page"><div className="auth-box">
        <h1>Nothing to verify</h1>
        <p className="muted">Start by signing in.</p>
        <Link className="btn full" to="/roles">Go to sign in</Link>
      </div></div>
    );
  }

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const data = await verifyOtp(state.challengeId, code.trim());
      navigate(`/${data.user.role}`, { replace: true });
    } catch (err) {
      setError(errMessage(err, 'Could not verify that code.'));
    } finally {
      setBusy(false);
    }
  }

  const mm = String(Math.floor(Math.max(left, 0) / 60)).padStart(2, '0');
  const ss = String(Math.max(left, 0) % 60).padStart(2, '0');

  return (
    <div className="auth-page">
      <div className="auth-box">
        <p className="eyebrow">Two-step sign-in</p>
        <h1>Enter your code</h1>
        <p className="muted">
          A 6-digit code was sent for <b>{state.email}</b>.
          {left > 0 ? <> It expires in <b>{mm}:{ss}</b>.</> : <> <b>It has expired.</b></>}
        </p>

        {/* Development only — the server returns the code so the flow can be
            demonstrated without an email account. */}
        {state.devCode && (
          <p className="alert dev">
            Development mode — your code is <b>{state.devCode}</b>.
            It is also printed in the backend terminal.
            {state.previewUrl && (
              <>
                {' '}
                <a href={state.previewUrl} target="_blank" rel="noreferrer">
                  Open the email that was sent →
                </a>
              </>
            )}
          </p>
        )}

        {error && <p className="alert" role="alert">{error}</p>}

        <form onSubmit={submit} noValidate>
          <label htmlFor="code">6-digit code</label>
          <input id="code" value={code} onChange={(e) => setCode(e.target.value)}
                 inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                 pattern="\d{6}" className="otp-input" placeholder="000000" required autoFocus />
          <button className="btn full" disabled={busy || code.length !== 6}>
            {busy ? 'Verifying…' : 'Verify and sign in'}
          </button>
        </form>

        <p className="muted small"><Link to="/roles">Start again</Link></p>
      </div>
    </div>
  );
}
