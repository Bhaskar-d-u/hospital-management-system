import { Link, useSearchParams } from 'react-router-dom';

/* Requirement 1: the role selection page. The chosen role is carried in the
   URL (/login/doctor), so the login form knows which role to send and the
   page can be linked to or bookmarked. */

const ROLES = [
  { id: 'doctor',       title: 'Doctor',       blurb: 'See your list, patient notes and reports.',    note: 'Needs administrator approval' },
  { id: 'receptionist', title: 'Receptionist', blurb: 'Register patients and manage the desk queue.', note: 'Needs administrator approval' },
  { id: 'patient',      title: 'Patient',      blurb: 'Appointments, prescriptions and visits.',      note: 'Sign up and use straight away' },
];

export default function RoleSelect() {
  const [params] = useSearchParams();
  const signup = params.get('mode') === 'signup';

  return (
    <div className="narrow">
      <Link className="back" to="/">← Home</Link>
      <h1>{signup ? 'Create an account' : 'Sign in'}</h1>
      <p className="muted">Choose how you use the hospital.</p>

      <div className="role-grid">
        {ROLES.map((r) => (
          <Link key={r.id} className="role-card" to={`/${signup ? 'signup' : 'login'}/${r.id}`}>
            <h2>{r.title}</h2>
            <p>{r.blurb}</p>
            <span className="role-note">{r.note}</span>
          </Link>
        ))}
      </div>

      <p className="muted small">
        {signup
          ? <>Already registered? <Link to="/roles">Sign in instead</Link>.</>
          : <>No account? <Link to="/roles?mode=signup">Create one</Link>.</>}
      </p>
    </div>
  );
}
