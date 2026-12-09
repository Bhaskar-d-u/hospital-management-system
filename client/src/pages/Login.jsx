import { useState } from 'react';
import { useNavigate, useParams, Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const LABEL = { doctor: 'Doctor', receptionist: 'Receptionist', patient: 'Patient' };

export default function Login() {
  const { role } = useParams();                 // from the URL: /login/doctor
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { login, errMessage } = useAuth();

  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(params.get('reason') === 'TOKEN_EXPIRED'
    ? 'Your session expired. Please sign in again.' : '');
  const [busy, setBusy] = useState(false);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const result = await login(form.email, form.password, role);

      /* The OTP branch. The server gave us a challenge instead of a token,
         so we move to the code screen carrying the challenge id. */
      if (result.otpRequired) {
        navigate('/verify-otp', {
          state: { challengeId: result.challengeId, email: form.email, role,
                   devCode: result.devCode, previewUrl: result.previewUrl,
                   expiresInMinutes: result.expiresInMinutes },
        });
        return;
      }

      navigate(`/${result.user.role}`, { replace: true });   // requirement 9
    } catch (err) {
      setError(errMessage(err, 'Could not sign in.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <Link className="back" to="/roles">← Change role</Link>
      <div className="auth-box">
        <p className="eyebrow">{LABEL[role] || 'Staff'} sign-in</p>
        <h1>Welcome back</h1>

        {error && <p className="alert" role="alert">{error}</p>}

        <form onSubmit={submit} noValidate>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" value={form.email}
                 onChange={change} autoComplete="username" required />

          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" value={form.password}
                 onChange={change} autoComplete="current-password" required />

          <button className="btn full" disabled={busy}>
            {busy ? 'Checking…' : 'Sign in'}
          </button>
        </form>

        <p className="muted small">
          New here? <Link to={`/signup/${role}`}>Create a {LABEL[role]?.toLowerCase()} account</Link>
        </p>

        <details className="demo">
          <summary>Demo accounts</summary>
          <ul>
            <li><code>doctor@hospital.test</code> · Doctor@123</li>
            <li><code>reception@hospital.test</code> · Reception@123</li>
            <li><code>patient@hospital.test</code> · Patient@123 <em>(OTP step)</em></li>
            <li><code>pending.doctor@hospital.test</code> · Doctor@123 <em>(not approved)</em></li>
          </ul>
        </details>
      </div>
    </div>
  );
}
