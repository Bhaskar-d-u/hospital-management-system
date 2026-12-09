import { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const LABEL = { doctor: 'Doctor', receptionist: 'Receptionist', patient: 'Patient' };

export default function Signup() {
  const { role } = useParams();
  const navigate = useNavigate();
  const { register, errMessage } = useAuth();

  const [form, setForm] = useState({
    name: '', email: '', password: '', confirm: '',
    specialization: '', licenseNumber: '', employeeId: '', phone: '',
  });
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) return setError('The two passwords do not match.');
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');

    setBusy(true);
    try {
      const data = await register({ ...form, role });
      setDone(data);                                   // show the result screen
    } catch (err) {
      setError(errMessage(err, 'Could not register.'));
    } finally {
      setBusy(false);
    }
  }

  /* Requirement 14 made visible: a doctor or receptionist is told plainly
     that an administrator still has to approve them. */
  if (done) {
    const pending = done.user.status === 'pending';
    return (
      <div className="auth-page">
        <div className="auth-box">
          <p className="eyebrow">{pending ? 'Awaiting approval' : 'Account created'}</p>
          <h1>{pending ? 'Almost there' : 'You are registered'}</h1>
          <p className={pending ? 'alert warn' : 'alert ok'} role="status">{done.message}</p>
          {pending ? (
            <>
              <p className="muted small">
                An administrator approves {role} accounts from a terminal on the
                server. The whole command, including the folder:
              </p>
              <pre className="cmd">cd ~/Desktop/hospital-ms/server{'\n'}npm run approve -- {done.user.email}</pre>
              <p className="muted small">You cannot sign in until that has been run.</p>
            </>
          ) : (
            <Link className="btn full" to={`/login/${role}`}>Go to sign in</Link>
          )}
          <p className="muted small"><Link to="/">Back to the hospital home page</Link></p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <Link className="back" to="/roles?mode=signup">← Change role</Link>
      <div className="auth-box">
        <p className="eyebrow">{LABEL[role]} registration</p>
        <h1>Create your account</h1>

        {error && <p className="alert" role="alert">{error}</p>}

        <form onSubmit={submit} noValidate>
          <label htmlFor="name">Full name</label>
          <input id="name" name="name" value={form.name} onChange={change} required />

          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" value={form.email} onChange={change} required />

          {role === 'doctor' && (
            <>
              <label htmlFor="specialization">Specialization</label>
              <input id="specialization" name="specialization" value={form.specialization}
                     onChange={change} placeholder="Cardiology" required />
              <label htmlFor="licenseNumber">Medical license number</label>
              <input id="licenseNumber" name="licenseNumber" value={form.licenseNumber}
                     onChange={change} placeholder="MH-DOC-00000" required />
            </>
          )}

          {role === 'receptionist' && (
            <>
              <label htmlFor="employeeId">Employee ID</label>
              <input id="employeeId" name="employeeId" value={form.employeeId}
                     onChange={change} placeholder="EMP-0000" required />
            </>
          )}

          {role === 'patient' && (
            <>
              <label htmlFor="phone">Phone</label>
              <input id="phone" name="phone" value={form.phone} onChange={change}
                     placeholder="+91 90000 00000" />
            </>
          )}

          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" value={form.password}
                 onChange={change} autoComplete="new-password" required />

          <label htmlFor="confirm">Confirm password</label>
          <input id="confirm" name="confirm" type="password" value={form.confirm}
                 onChange={change} autoComplete="new-password" required />

          <button className="btn full" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        </form>

        <p className="muted small">
          Already have one? <Link to={`/login/${role}`}>Sign in</Link>
        </p>
      </div>
    </div>
  );
}
