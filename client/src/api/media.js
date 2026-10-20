import { RequestError, SIGNED_OUT_EVENT } from './notes.js';

// Sends one file as multipart form data and returns the response's `data`.
async function postFile(url, field, file, filename) {
  const body = new FormData();
  body.append(field, file, filename ?? file.name ?? field);

  let response;
  try {
    response = await fetch(url, { method: 'POST', body });
  } catch {
    throw new RequestError("Can't reach the server. Check that it's running and you're online.", 0);
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    if (response.status === 401) window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    throw new RequestError(payload?.error?.message ?? `Request failed (${response.status})`, response.status, payload?.error?.details);
  }
  return payload.data;
}

export const mediaApi = {
  // Stores an image and returns { id, url }.
  uploadImage: (file) => postFile('/api/uploads', 'image', file),

  // Reads the handwriting (or print) in a photo and returns note HTML.
  async scanHandwriting(file) {
    const { html } = await postFile('/api/ai/ocr', 'image', file);
    return html;
  },

  // Turns recorded speech into text.
  async transcribe(audioBlob) {
    const extension = audioBlob.type.includes('mp4') ? 'm4a' : audioBlob.type.includes('ogg') ? 'ogg' : 'webm';
    const { text } = await postFile('/api/ai/transcribe', 'audio', audioBlob, `speech.${extension}`);
    return text;
  },
};
