// Small client for the SmartNotes REST API (see server/src/routes).
// The session travels in an httpOnly cookie, which the browser sends with every same-origin request.

export class RequestError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'RequestError';
    this.status = status; // 0 means the server could not be reached
    this.details = details;
  }
}

// Fired when the server says the session is gone (expired or signed out elsewhere).
export const SIGNED_OUT_EVENT = 'smartnotes:signed-out';

export async function request(url, { method = 'GET', body, keepalive } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      keepalive,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new RequestError("Can't reach the server. Check your internet connection.", 0);
  }

  if (response.status === 204) return null;

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    if (response.status === 401 && !url.startsWith('/api/auth/')) window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    throw new RequestError(
      payload?.error?.message ?? `Request failed (${response.status})`,
      response.status,
      payload?.error?.details,
    );
  }
  return payload;
}

const BASE = '/api/notes';

export const notesApi = {
  // Note summaries for the sidebar: pinned first, then newest first.
  async list({ q = '', tag = '', limit = 100 } = {}) {
    const params = new URLSearchParams({ limit: String(limit) });
    if (q.trim()) params.set('q', q.trim());
    if (tag.trim()) params.set('tag', tag.trim().toLowerCase());
    const { data } = await request(`${BASE}?${params}`);
    return data;
  },

  async listTags() {
    const { data } = await request(`${BASE}/tags`);
    return data;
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

  async setPinned(id, pinned) {
    const { data } = await request(`${BASE}/${id}`, { method: 'PATCH', body: { pinned } });
    return data;
  },

  async setTags(id, tags) {
    const { data } = await request(`${BASE}/${id}`, { method: 'PATCH', body: { tags } });
    return data;
  },

  async remove(id) {
    await request(`${BASE}/${id}`, { method: 'DELETE' });
  },

  async duplicate(id) {
    const { data } = await request(`${BASE}/${id}/duplicate`, { method: 'POST' });
    return data;
  },

  // ---- Share a copy ----
  async getShare(id) {
    return (await request(`${BASE}/${id}/share`)).data;
  },
  async share(id) {
    return (await request(`${BASE}/${id}/share`, { method: 'POST' })).data;
  },
  async unshare(id) {
    await request(`${BASE}/${id}/share`, { method: 'DELETE' });
  },

  // ---- Export ----
  // Downloads the note as a file. format is 'pdf', 'md' or 'txt'.
  async exportNote(id, format) {
    let response;
    try {
      response = await fetch(`${BASE}/${id}/export?format=${format}`);
    } catch {
      throw new RequestError("Can't reach the server. Check your internet connection.", 0);
    }

    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      if (response.status === 401) window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
      throw new RequestError(payload?.error?.message ?? `Export failed (${response.status})`, response.status);
    }

    return { blob: await response.blob(), fileName: fileNameFrom(response, `note.${format}`) };
  },
};

// The server names the file after the note's title (in the Content-Disposition header).
function fileNameFrom(response, fallback) {
  const header = response.headers.get('Content-Disposition') ?? '';
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (encoded) return decodeURIComponent(encoded[1]);
  const plain = /filename="([^"]+)"/i.exec(header);
  return plain ? plain[1] : fallback;
}

export const sharesApi = {
  async get(token) {
    return (await request(`/api/shares/${token}`)).data;
  },
  async copy(token) {
    return (await request(`/api/shares/${token}/copy`, { method: 'POST' })).data;
  },
};

export const authApi = {
  async me() {
    return (await request('/api/auth/me')).data;
  },
  async login(email, password) {
    return (await request('/api/auth/login', { method: 'POST', body: { email, password } })).data;
  },
  async register(name, email, password) {
    return (await request('/api/auth/register', { method: 'POST', body: { name, email, password } })).data;
  },
  async logout() {
    // keepalive: finishes even if the page is closed right after signing out.
    await request('/api/auth/logout', { method: 'POST', keepalive: true });
  },
};

// The sidebar shows the first line after the title, like Apple Notes.
export function summaryFromNote(note) {
  const lines = (note.plainText ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
  const rest = lines[0] === note.title ? lines.slice(1) : lines;
  return {
    id: note.id,
    title: note.title,
    snippet: (rest[0] ?? '').slice(0, 160),
    pinned: Boolean(note.pinned),
    tags: note.tags ?? [],
    thumbnail: note.fileIds?.[0] ? `/api/uploads/${note.fileIds[0]}` : null,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}
