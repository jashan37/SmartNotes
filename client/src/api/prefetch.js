import { notesApi } from './notes.js';

// On a reload, the app normally checks who is signed in first and only then asks for the notes:
// two round trips to the server, one after the other. When this browser was signed in last time,
// the notes list and the open note are requested straight away instead, at the same time as the
// sign-in check. (If the session has expired meanwhile, those requests fail and the app signs out,
// just as it would have anyway.)

const SIGNED_IN_KEY = 'smartnotes.signedIn';
const pending = new Map();

export function rememberSignedIn(signedIn) {
  try {
    if (signedIn) localStorage.setItem(SIGNED_IN_KEY, '1');
    else localStorage.removeItem(SIGNED_IN_KEY);
  } catch {
    // Private mode or blocked storage: no head start, everything still works.
  }
}

function wasSignedIn() {
  try {
    return localStorage.getItem(SIGNED_IN_KEY) === '1';
  } catch {
    return false;
  }
}

// Called once, before the app renders.
export function prefetchNotes() {
  if (!wasSignedIn()) return;
  const { pathname } = window.location;
  const noteId = pathname.match(/^\/notes\/([a-f\d]{24})\/?$/i)?.[1];
  if (pathname !== '/' && !noteId) return;

  pending.set('list', notesApi.list());
  if (noteId) pending.set(`note:${noteId}`, notesApi.get(noteId));
  // The screens handle errors when they use these; this only avoids "unhandled rejection" noise.
  pending.forEach((promise) => promise.catch(() => {}));
}

// Hands over a prefetched request once; later calls make a fresh request.
export function takePrefetched(key) {
  const promise = pending.get(key);
  pending.delete(key);
  return promise;
}
