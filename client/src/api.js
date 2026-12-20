// In development this is empty, so Vite's /api proxy is used.
// In production set VITE_API_URL to the API origin, e.g. https://bus-api.onrender.com
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

const TOKEN_KEY = 'bus-booking:auth-token';

export function getAuthToken() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token) {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage failures (private mode / blocked storage).
  }
}

async function request(path, options = {}) {
  // Only declare a JSON body when there is one. A Content-Type on a GET turns
  // a CORS "simple" request into a preflighted one, doubling every round trip.
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined && options.body !== null && !('Content-Type' in headers)) {
    headers['Content-Type'] = 'application/json';
  }
  const token = getAuthToken();
  if (token && !('Authorization' in headers)) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}/api${path}`, {
      ...options,
      credentials: 'include',
      headers,
    });
  } catch (err) {
    const error = new Error('Cannot reach the server. Check that the API is running.');
    error.details = {};
    throw error;
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Response had no JSON body.
  }

  if (!response.ok) {
    if (response.status === 401 && typeof window !== 'undefined') {
      setAuthToken(null);
      window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    }
    const error = new Error(data?.error?.message || `Request failed (${response.status}).`);
    error.status = response.status;
    error.details = data?.error?.details || {};
    throw error;
  }

  return data;
}

export const api = {
  me: () => request('/auth/me'),
  login: async (username, password) => {
    const data = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    if (data?.token) setAuthToken(data.token);
    return data;
  },
  logout: async () => {
    try {
      return await request('/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },
  listPassengers: (eventKey, cursor, limit = 20) =>
    request(
      `/passengers?eventKey=${encodeURIComponent(eventKey)}&limit=${limit}` +
      (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '')
    ),
  listPassengersByDate: (from, to, eventKey) =>
    request(
      `/passengers/by-date?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}` +
      `&eventKey=${encodeURIComponent(eventKey)}`
    ),
  getRegistrationStats: (eventKey) =>
    request(`/passengers/stats?eventKey=${encodeURIComponent(eventKey)}`),
  listAllPassengers: (eventKey) =>
    request(`/passengers/all?eventKey=${encodeURIComponent(eventKey)}`),
  savePassengers: (passengers) =>
    request('/passengers/batch', {
      method: 'POST',
      body: JSON.stringify({ passengers }),
    }),
  updatePassenger: (id, passenger) =>
    request(`/passengers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(passenger),
    }),
  deletePassenger: (id) => request(`/passengers/${id}`, { method: 'DELETE' }),
  listAreas: (eventKey) =>
    request(`/areas?eventKey=${encodeURIComponent(eventKey)}`),
  createArea: (name, eventKey) =>
    request(`/areas?eventKey=${encodeURIComponent(eventKey)}`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  deleteArea: (id, eventKey) =>
    request(`/areas/${id}?eventKey=${encodeURIComponent(eventKey)}`, { method: 'DELETE' }),
  getFareConfig: (eventKey) =>
    request(`/fare-config?eventKey=${encodeURIComponent(eventKey)}`),
  updateFareConfig: (eventKey, farePerDay, stayFare) =>
    request(`/fare-config?eventKey=${encodeURIComponent(eventKey)}`, {
      method: 'PUT',
      body: JSON.stringify({ farePerDay, stayFare }),
    }),
  listUsers: () => request('/users'),
  createUser: (user) =>
    request('/users', {
      method: 'POST',
      body: JSON.stringify(user),
    }),
  deleteUser: (id) => request(`/users/${id}`, { method: 'DELETE' }),
};
