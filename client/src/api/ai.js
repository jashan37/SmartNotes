import { RequestError, SIGNED_OUT_EVENT } from './notes.js';

async function readJsonError(response) {
  const payload = await response.json().catch(() => null);
  if (response.status === 401) window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  return new RequestError(payload?.error?.message ?? `Request failed (${response.status})`, response.status, payload?.error?.details);
}

export const aiApi = {
  // The note's AI chat so far, and whether the server has an AI key.
  async getConversation(noteId) {
    const response = await fetch(`/api/notes/${noteId}/ai`);
    if (!response.ok) throw await readJsonError(response);
    return (await response.json()).data;
  },

  async clearConversation(noteId) {
    const response = await fetch(`/api/notes/${noteId}/ai`, { method: 'DELETE' });
    if (!response.ok) throw await readJsonError(response);
  },

  /**
   * Sends a message and reads the AI's progress as Server-Sent Events.
   * EventSource only supports GET, so the stream is read from a fetch body instead.
   * Calls onEvent(name, data) for each event; resolves when the stream ends.
   */
  async sendMessage(noteId, { prompt, noteHtml, selection }, { signal, onEvent }) {
    let response;
    try {
      response = await fetch(`/api/notes/${noteId}/ai/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, noteHtml, selection }),
        signal,
      });
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      throw new RequestError("Can't reach the server. Check that it's running and you're online.", 0);
    }
    if (!response.ok) throw await readJsonError(response);

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;

      // Events are separated by a blank line: "event: name\ndata: {...}\n\n"
      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const raw = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf('\n\n');

        let name = 'message';
        let data = '';
        for (const line of raw.split('\n')) {
          if (line.startsWith('event: ')) name = line.slice(7);
          else if (line.startsWith('data: ')) data += line.slice(6);
        }
        if (data) onEvent(name, JSON.parse(data));
      }
    }
  },
};
