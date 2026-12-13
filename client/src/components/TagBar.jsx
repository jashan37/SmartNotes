import { Plus, Tag, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 24;

// Inline tag pills for the open note: add with Enter/comma, remove with ×.
export default function TagBar({ tags = [], onChange, disabled }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  const commitDraft = () => {
    const clean = draft.replace(/^#+/, '').trim().toLowerCase().slice(0, MAX_TAG_LENGTH);
    setDraft('');
    setAdding(false);
    if (!clean || tags.includes(clean) || tags.length >= MAX_TAGS) return;
    onChange([...tags, clean]);
  };

  const removeTag = (tagToRemove) => {
    if (disabled) return;
    onChange(tags.filter((t) => t !== tagToRemove));
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitDraft();
    } else if (event.key === 'Escape') {
      setDraft('');
      setAdding(false);
    }
  };

  return (
    <div className="tag-bar" aria-label="Note tags" onMouseDown={(event) => event.stopPropagation()}>
      {tags.map((tag) => (
        <span key={tag} className="tag-pill">
          <span className="tag-hash" aria-hidden="true">#</span>
          {tag}
          {!disabled && (
            <button
              type="button"
              className="tag-pill-remove"
              onClick={() => removeTag(tag)}
              aria-label={`Remove tag ${tag}`}
            >
              <X />
            </button>
          )}
        </span>
      ))}

      {adding ? (
        <input
          ref={inputRef}
          type="text"
          className="tag-input"
          value={draft}
          maxLength={MAX_TAG_LENGTH}
          placeholder="tag…"
          aria-label="New tag name"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={commitDraft}
        />
      ) : (
        tags.length < MAX_TAGS &&
        !disabled && (
          <button
            type="button"
            className="tag-add-btn"
            onClick={() => setAdding(true)}
            aria-label="Add tag"
          >
            {tags.length === 0 ? <Tag /> : <Plus />}
            <span>{tags.length === 0 ? 'Add tag' : 'Tag'}</span>
          </button>
        )
      )}
    </div>
  );
}
