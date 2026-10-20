import { Pin, Search, SquarePen, X } from 'lucide-react';
import AccountMenu from './AccountMenu.jsx';
import Logo from './Logo.jsx';

const DAY = 24 * 60 * 60 * 1000;
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

// Apple Notes-style sections: Today, Yesterday, Previous 7 Days, Previous 30 Days, then months.
function sectionFor(isoDate, now = new Date()) {
  const date = new Date(isoDate);
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'Previous 7 Days';
  if (days < 30) return 'Previous 30 Days';
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(undefined, sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' });
}

// The date shown in a row: time today, "Yesterday", the weekday this week, else a short date.
function rowDate(isoDate, now = new Date()) {
  const date = new Date(isoDate);
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY);
  if (days <= 0) return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days < 7) return date.toLocaleDateString(undefined, { weekday: 'long' });
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'numeric', year: '2-digit' });
}

function groupNotes(notes, searching) {
  if (searching) return notes.length ? [{ label: 'Results', notes }] : [];
  const groups = [];
  const pinned = notes.filter((note) => note.pinned);
  if (pinned.length) groups.push({ label: 'Pinned', notes: pinned });
  for (const note of notes.filter((n) => !n.pinned)) {
    const label = sectionFor(note.updatedAt);
    const last = groups.at(-1);
    if (last && last.label === label && label !== 'Pinned') last.notes.push(note);
    else groups.push({ label, notes: [note] });
  }
  return groups;
}

function NoteRow({ note, selected, onSelect }) {
  return (
    <li>
      <button
        type="button"
        className={`note-row${selected ? ' is-selected' : ''}`}
        onClick={() => onSelect(note.id)}
        aria-current={selected ? 'true' : undefined}
      >
        <span className="note-row-text">
          <span className="note-row-title">
            {note.pinned && <Pin className="note-row-pin" aria-label="Pinned" />}
            {note.title || 'New Note'}
          </span>
          <span className="note-row-meta">
            <time dateTime={note.updatedAt}>{rowDate(note.updatedAt)}</time>
            <span className="note-row-snippet">{note.snippet || 'No additional text'}</span>
          </span>
        </span>
        {note.thumbnail && <img className="note-row-thumb" src={note.thumbnail} alt="" loading="lazy" />}
      </button>
    </li>
  );
}

// The notes list: brand, new note, search, grouped notes and the account menu.
export default function Sidebar({ notes, selectedId, query, onQueryChange, onSelect, onNewNote, busy, onBeforeSignOut, style }) {
  const searching = query.trim().length > 0;
  const groups = notes ? groupNotes(notes, searching) : [];

  return (
    <aside className="sidebar" style={style} aria-label="Notes">
      <header className="sidebar-header">
        <div className="sidebar-brand">
          <Logo size={24} />
          <span>SmartNotes</span>
        </div>
        <button type="button" className="tb-btn" onClick={onNewNote} disabled={busy} title="New Note" aria-label="New Note">
          <SquarePen />
        </button>
      </header>

      <div className="sidebar-search">
        <Search aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search"
          aria-label="Search notes"
        />
        {searching && (
          <button type="button" className="search-clear" onClick={() => onQueryChange('')} aria-label="Clear search">
            <X />
          </button>
        )}
      </div>

      <nav className="note-list">
        {!notes && <p className="note-list-empty">Loading…</p>}
        {notes && groups.length === 0 && (
          <p className="note-list-empty">{searching ? 'No matching notes' : 'No notes yet. Tap the pencil to write one.'}</p>
        )}
        {groups.map((group) => (
          <section key={group.label} className="note-group">
            <h3>{group.label}</h3>
            <ul>
              {group.notes.map((note) => (
                <NoteRow key={note.id} note={note} selected={note.id === selectedId} onSelect={onSelect} />
              ))}
            </ul>
          </section>
        ))}
      </nav>

      <footer className="sidebar-footer">
        <span className="note-count">
          {notes ? `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}` : ''}
        </span>
        <AccountMenu onBeforeSignOut={onBeforeSignOut} />
      </footer>
    </aside>
  );
}
