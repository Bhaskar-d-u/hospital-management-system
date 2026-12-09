/* One axios instance for the whole app, so the base URL and the token
   handling are written once. */

import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5050/api',
});

const TOKEN_KEY = 'hms.token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/* REQUEST interceptor: attach the token to every outgoing call, so no
   component ever has to remember to. */
api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/* RESPONSE interceptor: if the server says the token is dead, clear it and
   send the user to the login page. Without this an expired token leaves the
   app showing a dashboard whose every request is quietly failing. */
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const code = err.response?.data?.error?.code;
    if (code === 'TOKEN_EXPIRED' || code === 'TOKEN_INVALID' || code === 'ROLE_CHANGED') {
      tokenStore.clear();
      if (!window.location.pathname.startsWith('/login')) {
        window.location.replace('/login?reason=' + code);
      }
    }
    return Promise.reject(err);
  }
);

/** Pull the human-readable message out of our { error: { message } } shape. */
export const errMessage = (err, fallback = 'Something went wrong.') =>
  err?.response?.data?.error?.message || err?.message || fallback;

export default api;
