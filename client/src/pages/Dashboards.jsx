/* The three role dashboards.

   Each one fetches from the endpoint only its own role may call, so if the
   routing or the token were ever wrong you would see a 403 here rather than
   someone else's data. */

import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api, { errMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';

function Shell({ title, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();

  async function signOut() {
    await logout();                 // requirement 12
    navigate('/', { replace: true });
  }

  return (
    <div className="dash">
      <header className="dash-head">
        <div>
          <p className="eyebrow">Apollo City Hospital</p>
          <h1>{title}</h1>
        </div>
        <div className="who">
          <span><b>{user?.name}</b><br /><span className="muted small">{user?.role}</span></span>
          <button className="btn btn-ghost" onClick={signOut}>Sign out</button>
        </div>
      </header>

      {/* Shown when ProtectedRoute bounced them off another role's page. */}
      {state?.denied && (
        <p className="alert warn" role="alert">
          You do not have access to <code>{state.denied}</code>. This is your dashboard.
        </p>
      )}

      {children}
    </div>
  );
}

function useDash(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get(path).then((r) => setData(r.data)).catch((e) => setError(errMessage(e)));
  }, [path]);
  return { data, error };
}

function Stats({ stats }) {
  return (
    <div className="stat-row">
      {Object.entries(stats || {}).map(([k, v]) => (
        <div key={k} className="stat">
          <dt>{k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </div>
  );
}

export function DoctorDashboard() {
  const { data, error } = useDash('/dashboard/doctor');
  return (
    <Shell title="Doctor dashboard">
      {error && <p className="alert">{error}</p>}
      {data && (
        <>
          <p className="muted">{data.greeting} · {data.specialization}</p>
          <Stats stats={data.stats} />
          <h2>Today's appointments</h2>
          <table>
            <thead><tr><th>Time</th><th>Patient</th><th>Reason</th></tr></thead>
            <tbody>
              {data.todaysAppointments.map((a) => (
                <tr key={a.time}><td>{a.time}</td><td>{a.patient}</td><td>{a.reason}</td></tr>
              ))}
            </tbody>
          </table>
          <StaffDirectory />
        </>
      )}
    </Shell>
  );
}

export function ReceptionistDashboard() {
  const { data, error } = useDash('/dashboard/receptionist');
  return (
    <Shell title="Reception desk">
      {error && <p className="alert">{error}</p>}
      {data && (
        <>
          <p className="muted">{data.greeting} · {data.employeeId}</p>
          <Stats stats={data.stats} />
          <h2>Waiting queue</h2>
          <table>
            <thead><tr><th>Token</th><th>Patient</th><th>Waiting for</th></tr></thead>
            <tbody>
              {data.queue.map((q) => (
                <tr key={q.token}><td><code>{q.token}</code></td><td>{q.patient}</td><td>{q.waitingFor}</td></tr>
              ))}
            </tbody>
          </table>
          <StaffDirectory />
        </>
      )}
    </Shell>
  );
}

export function PatientDashboard() {
  const { data, error } = useDash('/dashboard/patient');
  return (
    <Shell title="Your health">
      {error && <p className="alert">{error}</p>}
      {data && (
        <>
          <p className="muted">Hello, {data.greeting}</p>
          <div className="card highlight">
            <p className="tag">Next appointment</p>
            <h2>{data.nextAppointment.doctor}</h2>
            <p>{data.nextAppointment.specialization} · {data.nextAppointment.when}</p>
          </div>
          <h2>Current prescriptions</h2>
          <table>
            <thead><tr><th>Medicine</th><th>Schedule</th><th>Left</th></tr></thead>
            <tbody>
              {data.prescriptions.map((p) => (
                <tr key={p.drug}><td>{p.drug}</td><td>{p.schedule}</td><td>{p.remaining}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">
            Patients cannot open the staff directory — the server answers 403.
          </p>
        </>
      )}
    </Shell>
  );
}

/* Shared between doctor and receptionist, to show one endpoint allowing two
   roles while still refusing the third. */
function StaffDirectory() {
  const { data, error } = useDash('/dashboard/staff-directory');
  if (error) return <p className="alert">{error}</p>;
  if (!data) return null;
  return (
    <>
      <h2>Staff directory <span className="muted small">(doctor + receptionist)</span></h2>
      <table>
        <thead><tr><th>Name</th><th>Role</th><th>Detail</th></tr></thead>
        <tbody>
          {data.staff.map((s) => (
            <tr key={s._id}>
              <td>{s.name}</td><td>{s.role}</td>
              <td className="muted">{s.specialization || s.employeeId || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
