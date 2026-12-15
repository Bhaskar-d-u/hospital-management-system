import { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/* Handles registration contact verification and the optional second login step.

   The challengeId arrives through router state, not the URL, so it is not
   left sitting in browser history. Land here directly and there is nothing
   to verify, so we send you back to the role picker. */

export default function VerifyOtp() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { verifyOtp, verifyRegistrationOtp, errMessage } = useAuth();

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(null);
  const [left, setLeft] = useState((state?.expiresInMinutes ?? 5) * 60);
  const registration = state?.purpose === 'registration';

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

  if (verified) {
    const pending = verified.user.status === 'pending';
    return (
      <div className="auth-page">
        <div className="auth-box">
          <p className="eyebrow">{pending ? 'Account verified · Approval required' : 'Account verified'}</p>
          <h1>{pending ? 'Almost there' : 'Your account is ready'}</h1>
          <p className={pending ? 'alert warn' : 'alert ok'} role="status">{verified.message}</p>
          {pending ? (
            <>
              <p className="muted small">
                An administrator must approve your {verified.user.role} account before you can sign in.
              </p>
              <pre className="cmd">cd ~/Desktop/hospital-ms/server{'\n'}npm run approve -- {verified.user.email}</pre>
            </>
          ) : (
            <Link className="btn full" to={`/login/${verified.user.role}`}>Go to sign in</Link>
          )}
          <p className="muted small"><Link to="/">Back to the hospital home page</Link></p>
        </div>
      </div>
    );
  }

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      if (registration) {
        const result = await verifyRegistrationOtp(state.challengeId, code.trim());
        setVerified(result);
        return;
      }

      const data = await verifyOtp(state.challengeId, code.trim());
      const returnTo = state.returnTo;
      navigate(returnTo ? `${returnTo.pathname}${returnTo.search || ''}` :
        `/${data.user.role}`, { replace: true });
    } catch (err) {
      setError(errMessage(err, 'Could not verify that code.'));
    } finally {
      setBusy(false);
    }
  }

  const mm = String(Math.floor(Math.max(left, 0) / 60)).padStart(2, '0');
  const ss = String(Math.max(left, 0) % 60).padStart(2, '0');
  const destination = state.destination || 'your registered phone';
  const destinationType = 'phone';

  return (
    <div className="auth-page">
      <div className="auth-box">
        <p className="eyebrow">{registration ? 'Account verification' : 'Two-step sign-in'}</p>
        <h1>{registration ? `Verify your ${destinationType}` : 'Enter your code'}</h1>
        <p className="muted">
          {registration
            ? `Enter the 6-digit code sent to your ${destinationType} `
            : `A 6-digit code was sent to your ${destinationType} `}
          <b>{destination}</b>.
          {left > 0 ? <> It expires in <b>{mm}:{ss}</b>.</> : <> <b>It has expired.</b></>}
        </p>

        {error && <p className="alert" role="alert">{error}</p>}

        <form onSubmit={submit}>
          <label htmlFor="code">6-digit code</label>
          <input id="code" value={code} onChange={(e) => setCode(e.target.value)}
                 inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                 pattern="\d{6}" className="otp-input" placeholder="000000" required autoFocus />
          <button className="btn full" disabled={busy || code.length !== 6}>
            {busy ? 'Verifying…' : registration ? 'Verify account' : 'Verify and sign in'}
          </button>
        </form>

        {registration ? (
          <p className="muted small">
            Need a fresh code? <Link to={`/login/${state.role}`}>Sign in to request another</Link>.
          </p>
        ) : <p className="muted small"><Link to="/roles">Start again</Link></p>}
      </div>
    </div>
  );
}
