// API client — Phase 5. One place that talks to the backend.
// request() attaches the JWT (from localStorage/AuthContext), prefixes the API base,
// throws on !ok carrying backend .error/.code (same error contract as JobPilot).
//
// Wrap-ready (01-architecture-decisions §5): the base URL is CONFIGURABLE, not hardcoded,
// and all routes are versioned under /api/v1.
//   const API_BASE = import.meta.env.VITE_API_BASE || '';   // '' => proxied to backend in dev;
//   fetch(`${API_BASE}/api/v1${path}`)                       // set VITE_API_BASE to the hosted URL for prod/mobile.
//   e.g. request('/auth/login') -> /api/v1/auth/login
//
// api = { register, login, me, listTracks, enroll, myEnrollment,
//         checkin, checkinHistory, leaderboard }
//   (no separate "restart" — restarting after cooldown just calls enroll again)
// TODO(Phase 5): implement request() + the api object.
export const api = {};
