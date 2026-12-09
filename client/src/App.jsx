/* Requirement 10: every dashboard sits behind <ProtectedRoute>, and each one
   names the single role allowed to see it. */

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Landing from './pages/Landing';
import RoleSelect from './pages/RoleSelect';
import Login from './pages/Login';
import Signup from './pages/Signup';
import VerifyOtp from './pages/VerifyOtp';
import { DoctorDashboard, ReceptionistDashboard, PatientDashboard } from './pages/Dashboards';

/* If a signed-in user opens "/" or a login page, send them to their own
   dashboard instead of showing the form again. */
function RedirectIfSignedIn({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="centered muted">Loading…</div>;
  return user ? <Navigate to={`/${user.role}`} replace /> : children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/roles" element={<RoleSelect />} />

          <Route path="/login/:role" element={<RedirectIfSignedIn><Login /></RedirectIfSignedIn>} />
          <Route path="/signup/:role" element={<RedirectIfSignedIn><Signup /></RedirectIfSignedIn>} />
          <Route path="/verify-otp" element={<VerifyOtp />} />
          {/* bare /login with no role -> pick one */}
          <Route path="/login" element={<Navigate to="/roles" replace />} />

          <Route path="/doctor" element={
            <ProtectedRoute allow={['doctor']}><DoctorDashboard /></ProtectedRoute>} />
          <Route path="/receptionist" element={
            <ProtectedRoute allow={['receptionist']}><ReceptionistDashboard /></ProtectedRoute>} />
          <Route path="/patient" element={
            <ProtectedRoute allow={['patient']}><PatientDashboard /></ProtectedRoute>} />

          <Route path="*" element={
            <div className="centered">
              <h1>404</h1><p className="muted">No such page.</p>
              <a className="btn" href="/">Home</a>
            </div>} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
