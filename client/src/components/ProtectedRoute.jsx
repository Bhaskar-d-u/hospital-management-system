/* Requirement 10 and 11, on the client.

   Important to say out loud in the demo: this is CONVENIENCE, not security.
   Anyone can edit React state in devtools. The real enforcement is the
   `authorize()` middleware on the server — this only stops an honest user
   seeing a page they would get a 403 from anyway. */

import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ allow, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  // Still asking the server who we are — show nothing rather than flashing
  // the login page.
  if (loading) return <div className="centered muted">Checking your session…</div>;

  // Not signed in: go to login, remembering where they wanted to go.
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;

  // Signed in but wrong role: send them to THEIR dashboard, not to login.
  if (allow && !allow.includes(user.role)) {
    return <Navigate to={`/${user.role}`} replace state={{ denied: location.pathname }} />;
  }

  return children;
}
