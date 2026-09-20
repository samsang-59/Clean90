// API client — Phase 5. One place that talks to the backend.
// request() attaches the JWT, prefixes the versioned API base, and throws on !ok
// carrying the backend's { error, code } contract.
//
// Wrap-ready (01-architecture-decisions §5): the base URL is CONFIGURABLE, not hardcoded,
// and all routes are versioned under /api/v1.
//   VITE_API_BASE unset -> '' -> Vite dev proxy forwards /api to the backend.
//   VITE_API_BASE set   -> the hosted API origin (prod / Capacitor mobile).

const API_BASE = import.meta.env.VITE_API_BASE || '';

const TOKEN_KEY = 'ec_token';
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// Thrown on any non-2xx response; carries the backend's message + code so the UI
// can branch (IN_COOLDOWN, EMAIL_TAKEN, ...) and toast the message.
export class ApiError extends Error {
  constructor(message, { status, code, details, body } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.body = body;
  }
}

// AuthContext registers a callback so a 401 anywhere forces logout + redirect.
let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = tokenStore.get();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}/api/v1${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Network error — is the server running?', { status: 0 });
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  if (!res.ok) {
    if (res.status === 401 && onUnauthorized) onUnauthorized();
    throw new ApiError(data?.error || `Request failed (${res.status})`, {
      status: res.status,
      code: data?.code,
      details: data?.details,
      body: data,
    });
  }
  return data;
}

export const api = {
  // auth
  register: (payload) => request('/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload, auth: false }),
  me: () => request('/auth/me'),

  // tracks + enrollment
  listTracks: () => request('/tracks', { auth: false }),
  enroll: (payload) => request('/enrollments', { method: 'POST', body: payload }),
  myEnrollment: () => request('/enrollments/me'),

  // check-ins
  checkin: (payload) => request('/checkins', { method: 'POST', body: payload }),
  checkinHistory: () => request('/checkins/me'),

  // leaderboard
  leaderboard: ({ track, page = 1, size = 50 }) =>
    request(`/leaderboard?track=${encodeURIComponent(track)}&page=${page}&size=${size}`),
};
