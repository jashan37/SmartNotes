import { useState } from 'react';
import { normalizeUrl } from '../editor/formatting.js';

// Add, edit or remove a link on the selected text (Cmd/Ctrl+K).
export default function LinkPopover({ editor, onClose }) {
  const existing = editor.getAttributes('link').href ?? '';
  const [url, setUrl] = useState(existing);

  const apply = (event) => {
    event.preventDefault();
    const href = normalizeUrl(url);

    if (!href) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    } else if (editor.state.selection.empty && !editor.isActive('link')) {
      // Nothing selected: insert the address itself as linked text, followed by a space
      // so whatever is typed next isn't part of the link.
      editor
        .chain()
        .focus()
        .insertContent([
          { type: 'text', text: url.trim(), marks: [{ type: 'link', attrs: { href } }] },
          { type: 'text', text: ' ' },
        ])
        .run();
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    }
    onClose();
  };

  const remove = () => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    onClose();
  };

  return (
    <form className="link-form" onSubmit={apply}>
      <label className="link-label" htmlFor="link-url">Link</label>
      <input
        id="link-url"
        className="link-input"
        type="text"
        inputMode="url"
        placeholder="example.com"
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        autoFocus
        autoComplete="off"
        spellCheck={false}
      />
      <div className="link-actions">
        {existing && (
          <button type="button" className="text-btn destructive" onClick={remove}>
            Remove Link
          </button>
        )}
        <button type="submit" className="text-btn primary">
          {existing ? 'Update' : 'Add Link'}
        </button>
      </div>
    </form>
  );
}
