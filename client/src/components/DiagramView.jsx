import { NodeViewWrapper } from '@tiptap/react';
import { Code, Workflow } from 'lucide-react';
import { useEffect, useState } from 'react';
import { renderMermaid } from '../editor/mermaid.js';

const RENDER_DELAY_MS = 250;

// Shows a Mermaid diagram inside the note, with a code editor behind an "Edit" button.
export default function DiagramView({ node, updateAttributes, editor, selected }) {
  const { code } = node.attrs;
  const [svg, setSvg] = useState('');
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);

  // Wait for a short pause in changes (the AI streams diagram code) before rendering.
  // On a syntax error the last good drawing stays on screen.
  useEffect(() => {
    if (!code.trim()) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await renderMermaid(code);
        if (!cancelled) {
          setSvg(result);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err?.message ?? 'This diagram has a syntax error.');
      }
    }, RENDER_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [code]);

  const editable = editor.isEditable;

  return (
    <NodeViewWrapper className={`diagram${selected ? ' is-selected' : ''}`} data-drag-handle>
      {svg ? (
        // Mermaid output is sanitised (securityLevel: 'strict').
        <div className="diagram-canvas" contentEditable={false} dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className="diagram-placeholder" contentEditable={false}>
          <Workflow aria-hidden="true" />
          {code.trim() ? 'Drawing diagram…' : 'Empty diagram'}
        </div>
      )}

      {error && editable && <p className="diagram-error">{error.split('\n')[0]}</p>}

      {editable && (
        <button type="button" className="diagram-edit-btn" onClick={() => setEditing((open) => !open)}>
          <Code aria-hidden="true" />
          {editing ? 'Done' : 'Edit'}
        </button>
      )}

      {editing && editable && (
        <textarea
          className="diagram-code"
          defaultValue={code}
          spellCheck={false}
          aria-label="Mermaid diagram code"
          onBlur={(event) => updateAttributes({ code: event.target.value })}
          // Keep typing inside the textarea from reaching the note editor.
          onKeyDown={(event) => event.stopPropagation()}
        />
      )}
    </NodeViewWrapper>
  );
}
