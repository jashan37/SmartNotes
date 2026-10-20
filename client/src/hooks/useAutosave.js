import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { notesApi } from '../api/notes.js';

const SAVE_DELAY_MS = 600;
const RETRY_DELAY_MS = 4000;

const isRetryable = (err) => err.status === 0 || err.status === 429 || err.status >= 500;

/**
 * Saves notes in the background while the user types.
 *
 * - Edits are debounced, so typing a sentence sends one request, not one per key.
 * - Only one request runs at a time; edits made meanwhile are sent right after.
 * - If the server is unreachable, the latest content is kept and retried.
 *
 * status: 'saved' | 'saving' | 'error'
 */
export function useAutosave(onSaved) {
  const [status, setStatus] = useState('saved');
  const [error, setError] = useState(null);

  const pending = useRef(new Map()); // noteId -> latest unsaved content
  const timer = useRef(null);
  const draining = useRef(null); // promise while requests are running
  const onSavedRef = useRef(onSaved);

  useLayoutEffect(() => {
    onSavedRef.current = onSaved;
  });

  // Sends queued changes one by one. Resolves true when everything is saved.
  const drain = useCallback(() => {
    if (draining.current) return draining.current;
    clearTimeout(timer.current);

    const run = async () => {
      let rejected = false;

      while (pending.current.size > 0) {
        const [id, content] = pending.current.entries().next().value;
        pending.current.delete(id);
        setStatus('saving');

        try {
          const note = await notesApi.update(id, content);
          onSavedRef.current?.(note);
        } catch (err) {
          if (err.status === 404) continue; // the note was deleted; nothing left to save

          setError(err.message);
          setStatus('error');

          if (isRetryable(err)) {
            // Keep the content (unless newer edits replaced it) and try again shortly.
            if (!pending.current.has(id)) pending.current.set(id, content);
            timer.current = setTimeout(drain, RETRY_DELAY_MS);
            return false;
          }
          rejected = true; // the server refused this content; retrying won't help
        }
      }

      if (!rejected) {
        setStatus('saved');
        setError(null);
      }
      return !rejected;
    };

    // Clear the "busy" flag in .finally(), which always runs after this assignment.
    // (Clearing it inside run() would fail when there is nothing to send: run() then finishes
    // before the assignment below and the stale promise would block every later save.)
    const promise = run().finally(() => {
      draining.current = null;
    });
    draining.current = promise;
    return promise;
  }, []);

  const schedule = useCallback((id, content) => {
    pending.current.set(id, content);
    clearTimeout(timer.current);
    timer.current = setTimeout(drain, SAVE_DELAY_MS);
  }, [drain]);

  // Save right now (e.g. before switching notes). Resolves true if nothing is left unsaved.
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    await draining.current;
    return drain();
  }, [drain]);

  // Forget unsaved changes for a note that is being deleted.
  const discard = useCallback((id) => {
    pending.current.delete(id);
  }, []);

  useEffect(() => {
    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') drain();
    };
    // On tab close, a normal fetch may be cancelled; keepalive lets the request finish.
    const saveOnExit = () => {
      for (const [id, content] of pending.current) {
        notesApi.update(id, content, { keepalive: true }).catch(() => {});
      }
      pending.current.clear();
    };

    document.addEventListener('visibilitychange', saveWhenHidden);
    window.addEventListener('pagehide', saveOnExit);
    return () => {
      document.removeEventListener('visibilitychange', saveWhenHidden);
      window.removeEventListener('pagehide', saveOnExit);
      clearTimeout(timer.current);
    };
  }, [drain]);

  return { status, error, schedule, flush, discard };
}
