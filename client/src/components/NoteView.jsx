import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { mediaApi } from '../api/media.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { extensions } from '../editor/extensions/index.js';
import { useSpeechInput } from '../hooks/useSpeechInput.js';
import { reportError } from '../utils/events.js';
import { computeNoteStats } from '../utils/noteStats.js';
import { formatNoteDate } from '../utils/platform.js';
import AiPanel from './AiPanel.jsx';
import FindBar from './FindBar.jsx';
import TagBar from './TagBar.jsx';
import Toolbar from './Toolbar.jsx';

const altFromFilename = (name = '') => name.replace(/\.[^.]+$/, '');

// Pasted or dropped image files are uploaded and placed in the note.
function insertImageFiles(view, fileList, pos) {
  const files = [...(fileList ?? [])].filter((file) => file.type.startsWith('image/'));
  if (files.length === 0 || !view.editable) return false;

  for (const file of files) {
    mediaApi
      .uploadImage(file)
      .then(({ url }) => {
        if (view.isDestroyed) return;
        const node = view.state.schema.nodes.image.create({ src: url, alt: altFromFilename(file.name) });
        const at = pos === undefined ? view.state.selection.from : Math.min(pos, view.state.doc.content.size);
        view.dispatch(view.state.tr.replaceRangeWith(at, at, node));
      })
      .catch((err) => reportError(err.message));
  }
  return true;
}

// Defined once, outside the component: if these were recreated on every render, the editor would
// see "changed" options after each autosave and redraw itself while the user is typing.
const editorProps = {
  attributes: { class: 'note-content', 'aria-label': 'Note', spellcheck: 'true' },
  // Links open with Cmd/Ctrl+click; a plain click just places the cursor.
  handleClick: (view, pos, event) => {
    const link = event.target.closest?.('a[href]');
    if (link && (event.metaKey || event.ctrlKey)) {
      window.open(link.href, '_blank', 'noopener,noreferrer');
      return true;
    }
    return false;
  },
  handlePaste: (view, event) => insertImageFiles(view, event.clipboardData?.files),
  handleDrop: (view, event, slice, moved) => {
    if (moved) return false;
    const target = view.posAtCoords({ left: event.clientX, top: event.clientY });
    return insertImageFiles(view, event.dataTransfer?.files, target?.pos);
  },
};

// One open note: toolbar on top, date, then the editable page.
// App renders this with key={note.id}, so each note gets a fresh editor (and its own undo history).
export default function NoteView({
  note,
  onChange,
  onNewNote,
  onDuplicate,
  onDelete,
  onTogglePin,
  onChangeTags,
  onShare,
  onExport,
  onBack,
  busy,
  editorRef,
  aiOpen,
  aiBusy,
  onToggleAi,
  onAiBusyChange,
  aiPanelWidth,
  aiResizeHandle,
}) {
  const { refresh: refreshUsage } = useAuth();
  const isBlank = !note.title && !note.plainText;

  const editor = useEditor({
    extensions,
    content: note.content,
    autofocus: isBlank ? 'start' : false,
    editorProps,
    // Save only real edits. Automatic fix-ups the editor appends on its own (such as the empty
    // line kept after a table) are not edits, so just opening a note never changes its date.
    onUpdate: ({ editor: e, transaction }) => {
      if (transaction.docChanged) onChange(note.id, e.getJSON());
    },
  });

  // Lets App check the current editor (e.g. "is this note still empty?").
  useEffect(() => {
    editorRef.current = editor;
    return () => {
      if (editorRef.current === editor) editorRef.current = null;
    };
  }, [editor, editorRef]);

  // Photos, handwriting scans and dictation. `task` is shown in a small status pill.
  const [task, setTask] = useState(null);
  const [findOpen, setFindOpen] = useState(false);

  // Cmd/Ctrl+F opens Find in Note when editing or viewing the note.
  useEffect(() => {
    if (!editor) return undefined;
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setFindOpen(true);
      }
    };
    const dom = editor.view.dom;
    dom.addEventListener('keydown', onKeyDown);
    return () => dom.removeEventListener('keydown', onKeyDown);
  }, [editor]);

  const runTask = async (label, work) => {
    setTask(label);
    try {
      await work();
    } catch (err) {
      reportError(err.message);
    } finally {
      setTask(null);
      refreshUsage(); // photos use storage, scans use AI requests
    }
  };

  const addPhoto = (file) =>
    runTask('Adding photo…', async () => {
      const { url } = await mediaApi.uploadImage(file);
      if (!editor.isDestroyed) editor.chain().focus().setImage({ src: url, alt: altFromFilename(file.name) }).run();
    });

  const scanHandwriting = (file) =>
    runTask('Reading handwriting…', async () => {
      const html = await mediaApi.scanHandwriting(file);
      if (!editor.isDestroyed) editor.chain().focus().insertContent(html).run();
    });

  const dictation = useSpeechInput({
    // Inserted as plain text (not HTML), followed by a space for the next phrase.
    onText: (text) => {
      if (!editor.isDestroyed && editor.isEditable) {
        editor.chain().focus().insertContent({ type: 'text', text: `${text} ` }).run();
      }
    },
    onError: reportError,
  });

  // Stop dictating when the AI starts editing the note.
  const { listening: dictating, stop: stopDictation } = dictation;
  useEffect(() => {
    if (aiBusy && dictating) stopDictation();
  }, [aiBusy, dictating, stopDictation]);

  const wordStats = useEditorState({
    editor,
    selector: ({ editor: e }) => computeNoteStats(e ? e.getText() : ''),
  });

  // Clicking the empty space below the text puts the cursor at the end, like a paper page.
  const handlePageMouseDown = (event) => {
    if (event.target === event.currentTarget && editor.isEditable) {
      event.preventDefault();
      editor.commands.focus('end');
    }
  };

  return (
    <div className="note-layout">
      <div className="note-view">
        <Toolbar
          editor={editor}
          note={note}
          onNewNote={onNewNote}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          onTogglePin={onTogglePin}
          pinned={note.pinned}
          onShare={onShare}
          onExport={onExport}
          onBack={onBack}
          busy={busy}
          locked={aiBusy}
          aiOpen={aiOpen}
          onToggleAi={onToggleAi}
          findOpen={findOpen}
          onToggleFind={() => setFindOpen((open) => !open)}
          onAddPhoto={addPhoto}
          onScanHandwriting={scanHandwriting}
          dictation={dictation}
        />
        <FindBar
          editor={editor}
          open={findOpen}
          onClose={() => {
            setFindOpen(false);
            editor?.commands.focus();
          }}
        />
        <main className={`note-scroll${aiBusy ? ' ai-writing' : ''}`} onMouseDown={handlePageMouseDown}>
          <article className="note-page" onMouseDown={handlePageMouseDown}>
            <p className="note-date">
              {formatNoteDate(note.updatedAt)}
              {wordStats.words > 0 && (
                <span> · {wordStats.words.toLocaleString()} {wordStats.words === 1 ? 'word' : 'words'} · {wordStats.readingMinutes} min read</span>
              )}
            </p>
            <TagBar tags={note.tags} onChange={onChangeTags} disabled={busy || aiBusy} />
            <EditorContent editor={editor} />
          </article>
        </main>

        {(dictation.listening || dictation.transcribing) && (
          <div className="status-pill" role="status">
            <span className="rec-dot" aria-hidden="true" />
            <span className="status-pill-text">
              {dictation.transcribing ? 'Transcribing…' : dictation.interim || (dictation.live ? 'Listening…' : 'Recording… press Done when finished')}
            </span>
            {dictation.listening && (
              <button type="button" className="status-pill-btn" onClick={dictation.stop}>
                Done
              </button>
            )}
          </div>
        )}
        {task && !dictation.listening && (
          <div className="status-pill" role="status">
            <LoaderCircle className="spin" aria-hidden="true" />
            <span className="status-pill-text">{task}</span>
          </div>
        )}
      </div>
      {aiOpen && aiResizeHandle}
      {aiOpen && (
        <AiPanel
          noteId={note.id}
          editor={editor}
          onClose={onToggleAi}
          onBusyChange={onAiBusyChange}
          style={aiPanelWidth ? { width: aiPanelWidth } : undefined}
        />
      )}
    </div>
  );
}
