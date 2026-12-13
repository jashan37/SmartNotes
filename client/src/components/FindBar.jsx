import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// Finds all case-insensitive occurrences of `query` in a ProseMirror document.
function findMatches(doc, query) {
  const needle = query.trim().toLowerCase();
  if (!doc || !needle) return [];

  const matches = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const haystack = node.text.toLowerCase();
    let index = 0;
    while (index <= haystack.length - needle.length) {
      const found = haystack.indexOf(needle, index);
      if (found === -1) break;
      matches.push({ from: pos + found, to: pos + found + needle.length });
      index = found + needle.length;
    }
  });
  return matches;
}

// Compact find-in-note bar: cycles through matches in the active TipTap editor.
export default function FindBar({ editor, open, onClose }) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [open]);

  const matches = useMemo(() => {
    if (!open || !editor) return [];
    return findMatches(editor.state.doc, query);
  }, [open, editor, query]);

  const jumpTo = useCallback(
    (index) => {
      if (!editor || editor.isDestroyed || matches.length === 0) return;
      const wrapped = ((index % matches.length) + matches.length) % matches.length;
      setActiveIndex(wrapped);
      const { from, to } = matches[wrapped];
      editor.chain().setTextSelection({ from, to }).scrollIntoView().run();
    },
    [editor, matches],
  );

  useEffect(() => {
    if (!open) return;
    if (matches.length > 0) jumpTo(0);
  }, [open, query, matches.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const hasQuery = query.trim().length > 0;
  const counterLabel = !hasQuery
    ? ''
    : matches.length === 0
      ? 'No matches'
      : `${activeIndex + 1} of ${matches.length}`;

  const handleKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      jumpTo(event.shiftKey ? activeIndex - 1 : activeIndex + 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div className="find-bar" role="search" aria-label="Find in note">
      <Search className="find-bar-icon" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        className="find-bar-input"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Find in note…"
        aria-label="Find in note"
      />
      {counterLabel && <span className="find-bar-count">{counterLabel}</span>}
      <button
        type="button"
        className="find-bar-btn"
        onClick={() => jumpTo(activeIndex - 1)}
        disabled={matches.length === 0}
        aria-label="Previous match"
        title="Previous match (Shift+Enter)"
      >
        <ChevronUp />
      </button>
      <button
        type="button"
        className="find-bar-btn"
        onClick={() => jumpTo(activeIndex + 1)}
        disabled={matches.length === 0}
        aria-label="Next match"
        title="Next match (Enter)"
      >
        <ChevronDown />
      </button>
      <button type="button" className="find-bar-btn" onClick={onClose} aria-label="Close find bar" title="Close (Esc)">
        <X />
      </button>
    </div>
  );
}
