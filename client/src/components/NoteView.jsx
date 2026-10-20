import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect } from 'react';
import { extensions } from '../editor/extensions/index.js';
import { formatNoteDate } from '../utils/platform.js';
import AiPanel from './AiPanel.jsx';
import Toolbar from './Toolbar.jsx';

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
};

// One open note: toolbar on top, date, then the editable page.
// App renders this with key={note.id}, so each note gets a fresh editor (and its own undo history).
export default function NoteView({
  note,
  onChange,
  onNewNote,
  onDelete,
  busy,
  editorRef,
  aiOpen,
  aiBusy,
  onToggleAi,
  onAiBusyChange,
}) {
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
          onNewNote={onNewNote}
          onDelete={onDelete}
          busy={busy}
          locked={aiBusy}
          aiOpen={aiOpen}
          onToggleAi={onToggleAi}
        />
        <main className={`note-scroll${aiBusy ? ' ai-writing' : ''}`} onMouseDown={handlePageMouseDown}>
          <article className="note-page" onMouseDown={handlePageMouseDown}>
            <p className="note-date">{formatNoteDate(note.updatedAt)}</p>
            <EditorContent editor={editor} />
          </article>
        </main>
      </div>
      {aiOpen && <AiPanel noteId={note.id} editor={editor} onClose={onToggleAi} onBusyChange={onAiBusyChange} />}
    </div>
  );
}
