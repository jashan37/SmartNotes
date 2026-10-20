import { useCallback, useEffect, useRef, useState } from 'react';
import { notesApi } from './api/notes.js';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import NoteView from './components/NoteView.jsx';
import StatusScreen from './components/StatusScreen.jsx';
import { useAutosave } from './hooks/useAutosave.js';
import { ERROR_EVENT } from './utils/events.js';

// Opens the most recently edited note, or creates the first one.
// Shared promise: React StrictMode runs effects twice in development, and we must not create two notes.
let initialNoteRequest = null;
function loadInitialNote() {
  initialNoteRequest ??= notesApi.latest().then((latest) => (latest ? notesApi.get(latest.id) : notesApi.create()));
  return initialNoteRequest;
}

// Remember whether the AI panel was open (per browser; storage can be unavailable).
const AI_PANEL_KEY = 'smartnotes.aiPanelOpen';
function readAiPanelPreference() {
  try {
    return localStorage.getItem(AI_PANEL_KEY) === 'true';
  } catch {
    return false;
  }
}
function saveAiPanelPreference(open) {
  try {
    localStorage.setItem(AI_PANEL_KEY, String(open));
  } catch {
    // not important enough to report
  }
}

export default function App() {
  const [note, setNote] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [aiOpen, setAiOpen] = useState(readAiPanelPreference);
  const [aiBusy, setAiBusy] = useState(false);
  const editorRef = useRef(null);

  const toggleAi = useCallback(() => setAiOpen((open) => !open), []);

  useEffect(() => {
    saveAiPanelPreference(aiOpen);
  }, [aiOpen]);

  // Errors from uploads, scans and voice input (see utils/events.js) appear in the banner.
  useEffect(() => {
    const showError = (event) => setActionError(event.detail);
    window.addEventListener(ERROR_EVENT, showError);
    return () => window.removeEventListener(ERROR_EVENT, showError);
  }, []);

  // Keep the date at the top of the note in step with the server after each save.
  const handleSaved = useCallback((saved) => {
    setNote((current) => (current?.id === saved.id ? { ...current, updatedAt: saved.updatedAt } : current));
  }, []);

  const autosave = useAutosave(handleSaved);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setNote(await loadInitialNote());
    } catch (err) {
      initialNoteRequest = null; // allow "Try Again"
      setLoadError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runAction = async (action) => {
    setBusy(true);
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleNewNote = () => {
    const editor = editorRef.current;
    // Like Apple Notes: don't pile up empty notes, just jump back into the empty one.
    if (editor && editor.getText().trim() === '') {
      editor.commands.focus('start');
      return;
    }
    runAction(async () => {
      await autosave.flush();
      setNote(await notesApi.create());
    });
  };

  const handleDelete = () => {
    setConfirmingDelete(false);
    runAction(async () => {
      autosave.discard(note.id);
      await notesApi.remove(note.id);
      const latest = await notesApi.latest();
      setNote(latest ? await notesApi.get(latest.id) : await notesApi.create());
    });
  };

  if (loadError) {
    return <StatusScreen title="Can't open your notes" message={loadError} actionLabel="Try Again" onAction={load} />;
  }
  if (!note) return <StatusScreen loading />;

  const bannerMessage = actionError ?? (autosave.status === 'error' ? `Changes not saved yet. ${autosave.error}` : null);

  return (
    <>
      <NoteView
        key={note.id}
        note={note}
        onChange={autosave.schedule}
        onNewNote={handleNewNote}
        onDelete={() => setConfirmingDelete(true)}
        busy={busy}
        editorRef={editorRef}
        aiOpen={aiOpen}
        aiBusy={aiBusy}
        onToggleAi={toggleAi}
        onAiBusyChange={setAiBusy}
      />

      {bannerMessage && (
        <div className="banner" role="alert">
          <span>{bannerMessage}</span>
          {actionError && (
            <button type="button" className="banner-close" onClick={() => setActionError(null)} aria-label="Dismiss">
              ×
            </button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmingDelete}
        title="Delete this note?"
        message="This note will be deleted permanently. You can't undo this action."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setConfirmingDelete(false)}
      />
    </>
  );
}
