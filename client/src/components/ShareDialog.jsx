import { Check, Copy, Link2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { notesApi } from '../api/notes.js';

// The server returns the link's path ("/s/abc…"); this page's address goes in front.
const withUrl = (share) => (share ? { ...share, url: new URL(share.path, window.location.origin).href } : share);

const formatDate = (iso) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

// "Share a Copy": one link per note showing a snapshot that others can read and save to their notes.
export default function ShareDialog({ noteId, open, onClose, onBeforeShare }) {
  const dialogRef = useRef(null);
  const [share, setShare] = useState(undefined); // undefined = loading, null = not shared
  const [working, setWorking] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) return;
    setShare(undefined);
    setError(null);
    setCopied(false);
    notesApi.getShare(noteId).then((data) => setShare(withUrl(data)), (err) => setError(err.message));
  }, [open, noteId]);

  const run = async (action) => {
    setWorking(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  // Save pending edits first, so the copy includes them.
  const createOrUpdate = () =>
    run(async () => {
      await onBeforeShare?.();
      setShare(withUrl(await notesApi.share(noteId)));
      setCopied(false);
    });

  const stop = () =>
    run(async () => {
      await notesApi.unshare(noteId);
      setShare(null);
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(share.url);
      setCopied(true);
    } catch {
      setError("Couldn't copy automatically. Select the link and copy it.");
    }
  };

  const systemShare = () => navigator.share?.({ title: 'A note from SmartNotes', url: share.url }).catch(() => {});

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby="share-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="sheet-header">
        <h2 id="share-title">Share a Copy</h2>
        <button type="button" className="tb-btn" onClick={onClose} aria-label="Close">
          <X />
        </button>
      </header>

      <p className="sheet-text">
        Anyone with the link can read a copy of this note and save it to their own SmartNotes. Changes you make later
        aren't shared until you update the copy.
      </p>

      {share === undefined && !error && <p className="sheet-muted">Loading…</p>}

      {share === null && (
        <button type="button" className="text-btn primary wide" onClick={createOrUpdate} disabled={working}>
          <Link2 aria-hidden="true" />
          {working ? 'Creating…' : 'Create Link'}
        </button>
      )}

      {share && (
        <>
          <div className="share-link">
            <input value={share.url} readOnly onFocus={(event) => event.target.select()} aria-label="Link to the copy" />
            <button type="button" className="text-btn primary" onClick={copy}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="sheet-muted">Copy made {formatDate(share.updatedAt)}.</p>
          <div className="sheet-actions">
            {navigator.share && (
              <button type="button" className="text-btn" onClick={systemShare}>
                Share…
              </button>
            )}
            <button type="button" className="text-btn" onClick={createOrUpdate} disabled={working}>
              Update Copy
            </button>
            <button type="button" className="text-btn destructive" onClick={stop} disabled={working}>
              Stop Sharing
            </button>
          </div>
        </>
      )}

      {error && (
        <p className="sheet-error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
