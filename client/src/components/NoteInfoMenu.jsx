import { useEditorState } from '@tiptap/react';
import { computeNoteStats } from '../utils/noteStats.js';
import { formatNoteDate } from '../utils/platform.js';

// Popover showing live word/character counts, reading time, and note timestamps.
export default function NoteInfoMenu({ editor, note }) {
  const text = useEditorState({
    editor,
    selector: ({ editor: e }) => (e ? e.getText() : ''),
  });

  const stats = computeNoteStats(text);
  const readingLabel = stats.readingMinutes === 0 ? '0 min' : `${stats.readingMinutes} min read`;

  return (
    <div className="note-info-menu" role="dialog" aria-label="Note statistics">
      <div className="note-info-row">
        <span>Words</span>
        <strong>{stats.words.toLocaleString()}</strong>
      </div>
      <div className="note-info-row">
        <span>Characters</span>
        <strong>{stats.characters.toLocaleString()}</strong>
      </div>
      <div className="note-info-row">
        <span>Without spaces</span>
        <strong>{stats.charactersNoSpaces.toLocaleString()}</strong>
      </div>
      <div className="note-info-row">
        <span>Reading time</span>
        <strong>{readingLabel}</strong>
      </div>
      {note?.createdAt && (
        <div className="note-info-row note-info-divider">
          <span>Created</span>
          <strong>{formatNoteDate(note.createdAt)}</strong>
        </div>
      )}
      {note?.updatedAt && (
        <div className="note-info-row">
          <span>Modified</span>
          <strong>{formatNoteDate(note.updatedAt)}</strong>
        </div>
      )}
    </div>
  );
}
