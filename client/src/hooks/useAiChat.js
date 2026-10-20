import { useCallback, useEffect, useRef, useState } from 'react';
import { aiApi } from '../api/ai.js';
import { applyHtml } from '../editor/applyHtml.js';

const EDIT_STATUS = {
  write_note: 'Writing the note…',
  append_to_note: 'Adding to the note…',
  replace_block: 'Editing the note…',
  insert_blocks: 'Adding to the note…',
  delete_blocks: 'Removing from the note…',
  edit_note: 'Editing the note…',
};

// Shows HTML in the editor without an undo step and without triggering autosave.
// Only the blocks that differ are touched (see applyHtml).
function showInEditor(editor, html) {
  applyHtml(editor, html);
}

// The text the user has selected in the note, and which top-level blocks it spans,
// so the AI knows what "this" refers to. Undefined when nothing is selected.
function selectionOf(editor) {
  const { doc, selection } = editor.state;
  if (selection.empty) return undefined;
  const text = doc.textBetween(selection.from, selection.to, '\n').trim();
  if (!text) return undefined;
  const last = doc.childCount - 1;
  return {
    text: text.slice(0, 4000),
    fromBlock: Math.min(doc.resolve(selection.from).index(0), last),
    toBlock: Math.min(doc.resolve(selection.to).index(0), last),
  };
}

/**
 * State and actions for a note's AI chat.
 *
 * While the AI works, the note is read-only and its edits stream into the editor.
 * When the turn ends, everything the AI changed becomes a single undo step
 * (Cmd/Ctrl+Z restores the note as it was), and the result is autosaved as usual.
 */
export function useAiChat(noteId, editor) {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [configured, setConfigured] = useState(null); // null while loading
  const [loadError, setLoadError] = useState(null);
  const abortRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    aiApi
      .getConversation(noteId)
      .then((data) => {
        if (cancelled) return;
        setConfigured(data.configured);
        setItems(data.transcript);
      })
      .catch((err) => !cancelled && setLoadError(err.message));
    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [noteId]);

  const addItem = (item) => setItems((current) => [...current, item]);
  const updateItem = (id, changes) =>
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));

  const appendText = (text) =>
    setItems((current) => {
      const last = current.at(-1);
      if (last?.type === 'text') return [...current.slice(0, -1), { ...last, text: last.text + text }];
      return [...current, { type: 'text', text }];
    });

  const send = useCallback(
    async (prompt) => {
      if (!editor || busy) return;

      const before = editor.getHTML();
      const selection = selectionOf(editor);
      let committed = before; // the note after the AI's last completed edit
      let changed = false;
      let previewing = false;

      const preview = (html) => {
        previewing = true;
        showInEditor(editor, html);
        // Keep the spot the AI is writing at in view.
        requestAnimationFrame(() => {
          editor.view.dom.querySelector('.ai-cursor')?.scrollIntoView({ block: 'nearest' });
        });
      };

      const onEvent = (name, data) => {
        switch (name) {
          case 'text':
            setStatus(null);
            appendText(data.text);
            break;
          case 'status':
            setStatus(data.text);
            break;
          case 'search':
            addItem({ type: 'search', id: data.id, query: data.query, results: null });
            setStatus('Searching…');
            break;
          case 'search_results':
            updateItem(data.id, { results: data.results });
            break;
          case 'fetch':
            addItem({ type: 'fetch', id: data.id, url: data.url, title: null });
            setStatus('Reading the page…');
            break;
          case 'fetch_result':
            updateItem(data.id, { title: data.title });
            break;
          case 'image':
            addItem({ type: 'image', id: data.id, source: data.source, title: data.title, url: data.url });
            break;
          case 'edit_start':
            setStatus(EDIT_STATUS[data.tool] ?? 'Editing the note…');
            break;
          case 'note':
            preview(data.html);
            break;
          case 'edit':
            committed = data.html;
            changed = true;
            preview(data.html);
            addItem({ type: 'edit', tool: data.tool, added: data.added, removed: data.removed });
            setStatus(null);
            break;
          case 'edit_error':
            // The AI is told about the failed edit and usually retries; show the note as it was.
            if (previewing) showInEditor(editor, committed);
            break;
          case 'error':
            addItem({ type: 'error', message: data.message });
            break;
          default:
            break;
        }
      };

      addItem({ type: 'user', text: prompt });
      setBusy(true);
      setStatus('Thinking…');
      editor.setEditable(false);
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await aiApi.sendMessage(noteId, { prompt, noteHtml: before, selection }, { signal: controller.signal, onEvent });
      } catch (err) {
        addItem({ type: 'error', message: err.name === 'AbortError' ? 'Stopped.' : err.message });
      } finally {
        abortRef.current = null;
        if (!editor.isDestroyed) {
          if (changed) {
            // Rewind silently, then apply all of the AI's changes as one undoable, autosaved step.
            // Both touch only the changed blocks and happen before the next paint, so nothing flickers.
            showInEditor(editor, before);
            applyHtml(editor, committed, { history: true, emitUpdate: true });
            // Put the cursor back at the top instead of leaving the last block (often a diagram) selected.
            editor.chain().setMeta('addToHistory', false).setTextSelection(1).run();
            addItem({ type: 'checkpoint', id: `checkpoint-${Date.now()}`, html: before });
          } else if (previewing) {
            showInEditor(editor, before); // drop a half-finished edit
          }
          editor.setEditable(true);
        }
        setStatus(null);
        setBusy(false);
      }
    },
    [editor, busy, noteId],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const newChat = useCallback(async () => {
    try {
      await aiApi.clearConversation(noteId);
      setItems([]);
    } catch (err) {
      addItem({ type: 'error', message: err.message });
    }
  }, [noteId]);

  // Puts the note back the way it was before an AI turn, like rewinding to a checkpoint.
  // This is a normal edit: it can be undone and is autosaved.
  const restore = useCallback(
    (checkpoint) => {
      if (!editor || busy) return;
      applyHtml(editor, checkpoint.html, { history: true, emitUpdate: true });
      editor.commands.focus();
      updateItem(checkpoint.id, { restored: true });
    },
    [editor, busy],
  );

  return { items, status, busy, configured, loadError, send, stop, newChat, restore };
}
