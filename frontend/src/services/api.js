export const API_URL = (process.env.REACT_APP_API_URL || "http://localhost:8000").replace(/\/$/, "");

const TOKEN_KEY = "garuda.token";
const USER_KEY = "garuda.user";

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getSavedUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || "null");
  } catch {
    return null;
  }
}

export function saveSession(user) {
  try {
    localStorage.setItem(TOKEN_KEY, user.token);
    localStorage.setItem(USER_KEY, JSON.stringify({ id: user.id, name: user.name, phone: user.phone }));
  } catch {
    /* private mode: stays logged in only for this tab */
  }
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = "GET", body, auth = true, form } = {}) {
  const headers = {};
  if (auth && getToken()) headers.Authorization = `Bearer ${getToken()}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: form || (body !== undefined ? JSON.stringify(body) : undefined),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data?.detail;
    const msg = typeof detail === "string" ? detail : Array.isArray(detail) ? detail[0]?.msg : `Request failed (${res.status})`;
    throw new ApiError(res.status, msg);
  }
  return data;
}

export const api = {
  register: (name, phone) => request("/api/users", { method: "POST", body: { name, phone }, auth: false }),
  me: () => request("/api/me"),
  contacts: () => request("/api/contacts"),
  addContact: (c) => request("/api/contacts", { method: "POST", body: c }),
  deleteContact: (id) => request(`/api/contacts/${id}`, { method: "DELETE" }),

  sos: (body) => request("/api/sos", { method: "POST", body }),
  startTrip: (body) => request("/api/sessions", { method: "POST", body: { ...body, mode: "trip" } }),
  ping: (id, body) => request(`/api/sessions/${id}/ping`, { method: "POST", body }),
  endSession: (id) => request(`/api/sessions/${id}/end`, { method: "POST" }),
  active: () => request("/api/active"),
  uploadAudio: (id, blob) => {
    const form = new FormData();
    form.append("file", blob, `clip.${blob.type.includes("mp4") ? "m4a" : "webm"}`);
    return request(`/api/sessions/${id}/audio`, { method: "POST", form });
  },
  beaconUrl: (shareToken, key) => `${API_URL}/api/beacon/${shareToken}?k=${encodeURIComponent(key)}`,

  track: (shareToken) => request(`/api/track/${shareToken}`, { auth: false }),
  audioUrl: (shareToken, file) => `${API_URL}/api/track/${shareToken}/audio/${file}`,

  safestRoutes: (origin, destination, hour) =>
    request("/api/routes/safest", { method: "POST", body: { origin, destination, hour }, auth: false }),
  geocode: (q, near) => {
    const p = new URLSearchParams({ q });
    if (near) {
      p.set("lat", near.lat);
      p.set("lng", near.lng);
    }
    return request(`/api/geocode?${p}`, { auth: false });
  },
};
