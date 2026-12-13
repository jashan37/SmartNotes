import { SquarePen } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { notesApi, summaryFromNote } from '../api/notes.js';
import { takePrefetched } from '../api/prefetch.js';
import { useAuth } from '../auth/AuthContext.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Logo from '../components/Logo.jsx';
import NoteView from '../components/NoteView.jsx';
import ResizeHandle from '../components/ResizeHandle.jsx';
import ShareDialog from '../components/ShareDialog.jsx';
import Sidebar from '../components/Sidebar.jsx';
import StatusScreen from '../components/StatusScreen.jsx';
import { useAutosave } from '../hooks/useAutosave.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { usePersistentState } from '../hooks/usePersistentState.js';
import { navigate } from '../router.js';
import { downloadFile } from '../utils/download.js';
import { ERROR_EVENT } from '../utils/events.js';

const SIDEBAR = { initial: 300, min: 220, max: 440 };
const AI_PANEL = { initial: 380, min: 300, max: 640 };

// Pinned first, then most recently edited, like the server sorts them.
function upsertSorted(list, summary) {
  const others = (list ?? []).filter((note) => note.id !== summary.id);
  return [...others, summary].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || new Date(b.updatedAt) - new Date(a.updatedAt),
  );
}

// A note with no text, pictures, tables or diagrams. Leaving one deletes it, like Apple Notes.
function isBlank(editor) {
  if (!editor || editor.isDestroyed || editor.getText().trim()) return false;
  let hasContent = false;
  editor.state.doc.descendants((node) => {
    if (['image', 'mermaidDiagram', 'table'].includes(node.type.name)) hasContent = true;
  });
  return !hasContent;
}

export default function NotesApp({ noteId }) {
  const isPhone = useMediaQuery('(max-width: 760px)');
  const { refresh } = useAuth();

  const [notes, setNotes] = useState(null); // sidebar summaries
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [tags, setTags] = useState([]);
  const [note, setNote] = useState(null); // the open note
  const [noteError, setNoteError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [aiOpen, setAiOpen] = usePersistentState('smartnotes.aiPanelOpen', false);
  const [aiBusy, setAiBusy] = useState(false);
  const [sidebarWidth, setSidebarWidth] = usePersistentState('smartnotes.sidebarWidth', SIDEBAR.initial);
  const [aiWidth, setAiWidth] = usePersistentState('smartnotes.aiPanelWidth', AI_PANEL.initial);
  const editorRef = useRef(null);

  // After each autosave: update the open note's date and its row in the list.
  const handleSaved = useCallback((saved) => {
    setNote((current) => (current?.id === saved.id ? { ...current, ...saved, content: current.content } : current));
    setNotes((list) => (list ? upsertSorted(list, summaryFromNote(saved)) : list));
  }, []);
  const autosave = useAutosave(handleSaved);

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

  const refreshTags = useCallback(() => {
    notesApi.listTags().then(setTags, () => {});
  }, []);

  // Load the list, or search / filter by tag (typing is debounced).
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      () =>
        ((query || selectedTag ? null : takePrefetched('list')) ?? notesApi.list({ q: query, tag: selectedTag })).then(
          (list) => !cancelled && setNotes(list),
          (err) => !cancelled && setActionError(err.message),
        ),
      query ? 250 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, selectedTag]);

  useEffect(() => {
    refreshTags();
  }, [refreshTags]);

  // On a computer, open the most recent note when none is in the address bar.
  useEffect(() => {
    if (!noteId && !isPhone && notes?.length && !query && !selectedTag) navigate(`/notes/${notes[0].id}`, { replace: true });
  }, [noteId, isPhone, notes, query, selectedTag]);

  // Open the note named in the address bar.
  useEffect(() => {
    if (!noteId) {
      setNote(null);
      return undefined;
    }
    if (note?.id === noteId) return undefined;
    let cancelled = false;
    setNoteError(null);
    (takePrefetched(`note:${noteId}`) ?? notesApi.get(noteId)).then(
      (loaded) => !cancelled && setNote(loaded),
      (err) => {
        if (cancelled) return;
        if (err.status === 404) navigate('/', { replace: true });
        else setNoteError(err.message);
      },
    );
    return () => {
      cancelled = true;
    };
    // Runs only when the address changes; `note` is read just to skip reloading the open note.
  }, [noteId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Errors from uploads, scans and voice input (see utils/events.js) appear in the banner.
  useEffect(() => {
    const show = (event) => setActionError(event.detail);
    window.addEventListener(ERROR_EVENT, show);
    return () => window.removeEventListener(ERROR_EVENT, show);
  }, []);

  // Before leaving a note: delete it if it's empty, otherwise make sure its edits are saved.
  const leaveCurrentNote = async () => {
    if (note && isBlank(editorRef.current)) {
      autosave.discard(note.id);
      setNotes((list) => list?.filter((n) => n.id !== note.id));
      await notesApi.remove(note.id).catch(() => {});
    } else {
      await autosave.flush();
    }
  };

  const selectNote = async (id) => {
    if (id !== note?.id) await leaveCurrentNote();
    navigate(`/notes/${id}`);
  };

  const backToList = async () => {
    await leaveCurrentNote();
    navigate('/');
  };

  const newNote = () => {
    // Don't pile up empty notes: jump back into the empty one.
    if (note && isBlank(editorRef.current)) {
      if (isPhone) navigate(`/notes/${note.id}`);
      editorRef.current.commands.focus('start');
      return;
    }
    runAction(async () => {
      await autosave.flush();
      const created = await notesApi.create();
      setQuery('');
      setSelectedTag('');
      setNotes((list) => upsertSorted(list, summaryFromNote(created)));
      setNote(created);
      navigate(`/notes/${created.id}`);
    });
  };

  // Save pending edits first, so the file has everything that's on screen.
  const exportNote = (format) => {
    runAction(async () => {
      await autosave.flush();
      const { blob, fileName } = await notesApi.exportNote(note.id, format);
      downloadFile(blob, fileName);
    });
  };

  const deleteNote = () => {
    setConfirmingDelete(false);
    runAction(async () => {
      const { id } = note;
      autosave.discard(id);
      await notesApi.remove(id);
      const remaining = (notes ?? []).filter((n) => n.id !== id);
      setNotes(remaining);
      setNote(null);
      refresh(); // its photos no longer count against storage
      refreshTags();
      navigate(!isPhone && remaining.length ? `/notes/${remaining[0].id}` : '/', { replace: true });
    });
  };

  const togglePin = () =>
    runAction(async () => {
      const updated = await notesApi.setPinned(note.id, !note.pinned);
      setNote((current) => ({ ...current, pinned: updated.pinned }));
      setNotes((list) => upsertSorted(list, summaryFromNote(updated)));
    });

  const updateTags = (nextTags) =>
    runAction(async () => {
      const updated = await notesApi.setTags(note.id, nextTags);
      setNote((current) => ({ ...current, tags: updated.tags }));
      setNotes((list) => upsertSorted(list, summaryFromNote(updated)));
      refreshTags();
    });

  const duplicateNote = () =>
    runAction(async () => {
      await autosave.flush();
      const copy = await notesApi.duplicate(note.id);
      setNotes((list) => upsertSorted(list, summaryFromNote(copy)));
      setNote(copy);
      navigate(`/notes/${copy.id}`);
    });

  const bannerMessage = actionError ?? (autosave.status === 'error' ? `Changes not saved yet. ${autosave.error}` : null);
  const showList = !isPhone || !noteId;
  const showNote = !isPhone || Boolean(noteId);

  let noteArea;
  if (note && note.id === noteId) {
    noteArea = (
      <NoteView
        key={note.id}
        note={note}
        onChange={autosave.schedule}
        onNewNote={newNote}
        onDuplicate={duplicateNote}
        onDelete={() => setConfirmingDelete(true)}
        onTogglePin={togglePin}
        onChangeTags={updateTags}
        onShare={() => setSharing(true)}
        onExport={exportNote}
        onBack={isPhone ? backToList : undefined}
        busy={busy}
        editorRef={editorRef}
        aiOpen={aiOpen}
        aiBusy={aiBusy}
        onToggleAi={() => setAiOpen((open) => !open)}
        onAiBusyChange={setAiBusy}
        aiPanelWidth={isPhone ? undefined : aiWidth}
        aiResizeHandle={
          !isPhone && (
            <ResizeHandle
              label="Resize AI panel"
              side="right"
              value={aiWidth}
              min={AI_PANEL.min}
              max={AI_PANEL.max}
              onChange={setAiWidth}
              onReset={() => setAiWidth(AI_PANEL.initial)}
            />
          )
        }
      />
    );
  } else if (noteId && noteError) {
    noteArea = <StatusScreen title="Can't open this note" message={noteError} actionLabel="Back to Notes" onAction={() => navigate('/')} />;
  } else if (noteId) {
    noteArea = <StatusScreen loading />;
  } else {
    noteArea = (
      <div className="empty-note">
        <Logo size={56} />
        <h2>{notes?.length ? 'Choose a note' : 'Welcome to SmartNotes'}</h2>
        <p>{notes?.length ? 'Pick a note from the list, or start a new one.' : 'Write your first note, or ask the AI to draft one for you.'}</p>
        <button type="button" className="text-btn primary" onClick={newNote} disabled={busy}>
          <SquarePen aria-hidden="true" />
          New Note
        </button>
      </div>
    );
  }

  return (
    <div className={`app-shell${isPhone ? ' is-phone' : ''}`}>
      {showList && (
        <Sidebar
          notes={notes}
          selectedId={noteId}
          query={query}
          onQueryChange={setQuery}
          tags={tags}
          selectedTag={selectedTag}
          onSelectTag={setSelectedTag}
          onSelect={selectNote}
          onNewNote={newNote}
          busy={busy || aiBusy}
          onBeforeSignOut={autosave.flush}
          style={isPhone ? undefined : { width: sidebarWidth }}
        />
      )}
      {!isPhone && (
        <ResizeHandle
          label="Resize notes list"
          value={sidebarWidth}
          min={SIDEBAR.min}
          max={SIDEBAR.max}
          onChange={setSidebarWidth}
          onReset={() => setSidebarWidth(SIDEBAR.initial)}
        />
      )}
      {showNote && <section className="note-area">{noteArea}</section>}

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
        message="This note, its AI chat and its photos will be deleted permanently. You can't undo this."
        confirmLabel="Delete"
        onConfirm={deleteNote}
        onCancel={() => setConfirmingDelete(false)}
      />

      {note && (
        <ShareDialog noteId={note.id} open={sharing} onClose={() => setSharing(false)} onBeforeShare={autosave.flush} />
      )}
    </div>
  );
}
