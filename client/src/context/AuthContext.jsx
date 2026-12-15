/* Who is signed in, available anywhere without passing props down every level.

   The token is the source of truth, not this state. On a page refresh the
   state is gone but the token is still in localStorage, so we ask the server
   /auth/me to rebuild the user. That is why `loading` exists — without it the
   app would flash the login page for a moment on every refresh. */

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api, { tokenStore, errMessage } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On first mount: do we already have a usable token?
  useEffect(() => {
    const token = tokenStore.get();
    if (!token) { setLoading(false); return; }

    api.get('/auth/me')
      .then((res) => setUser(res.data.user))
      .catch(() => tokenStore.clear())   // dead token — forget it
      .finally(() => setLoading(false));
  }, []);

  /** Step 1 of login. Returns either { otpRequired, challengeId } or the user. */
  const login = useCallback(async (email, password, role) => {
    const { data } = await api.post('/auth/login', { email, password, role });
    if (data.otpRequired) return data;            // caller sends them to /verify-otp
    tokenStore.set(data.token);
    setUser(data.user);
    return data;
  }, []);

  /** Step 2, for roles that need an OTP. */
  const verifyOtp = useCallback(async (challengeId, code) => {
    const { data } = await api.post('/auth/verify-otp', { challengeId, code });
    tokenStore.set(data.token);
    setUser(data.user);
    return data;
  }, []);

  const verifyRegistrationOtp = useCallback(async (challengeId, code) => {
    const { data } = await api.post('/auth/verify-registration', { challengeId, code });
    return data;
  }, []);

  const resendRegistrationOtp = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/resend-registration-otp', { email, password });
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    return data;
  }, []);

  /* Requirement 12. A JWT cannot be revoked server-side, so logging out means
     deleting our copy. We still call the endpoint so the server could log it
     or, later, add the token to a blacklist. */
  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch { /* going anyway */ }
    tokenStore.clear();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{
      user, loading, login, verifyOtp, verifyRegistrationOtp, resendRegistrationOtp, register, logout, errMessage,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
