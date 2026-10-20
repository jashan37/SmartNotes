// Small client for the SmartNotes REST API (see server/src/routes).

export class RequestError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'RequestError';
    this.status = status; // 0 means the server could not be reached
  }
}

async function request(url, { method = 'GET', body, keepalive } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      keepalive,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new RequestError("Can't reach the server. Check that it's running and you're online.", 0);
  }

  if (response.status === 204) return null;

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new RequestError(payload?.error?.message ?? `Request failed (${response.status})`, response.status);
  }
  return payload;
}

const BASE = '/api/notes';

export const notesApi = {
  // Summary of the most recently edited note, or null if there are none.
  async latest() {
    const { data } = await request(`${BASE}?limit=1`);
    return data[0] ?? null;
  },

  async get(id) {
    const { data } = await request(`${BASE}/${id}`);
    return data;
  },

  async create() {
    const { data } = await request(BASE, { method: 'POST' });
    return data;
  },

  async update(id, content, { keepalive = false } = {}) {
    const { data } = await request(`${BASE}/${id}`, { method: 'PATCH', body: { content }, keepalive });
    return data;
  },

  async remove(id) {
    await request(`${BASE}/${id}`, { method: 'DELETE' });
  },
};
