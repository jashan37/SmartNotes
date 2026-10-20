import { ArrowUp, FileText, Globe, PencilLine, RotateCcw, Sparkles, Square, SquarePlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAiChat } from '../hooks/useAiChat.js';
import Markdown from './Markdown.jsx';

const SUGGESTIONS = [
  'Summarize this note',
  'Fix spelling and grammar',
  'Research the latest on this topic and add notes',
  'Turn this into a checklist',
  'Draw a flowchart of this process',
];

const EDIT_LABELS = {
  write_note: 'Wrote the note',
  append_to_note: 'Added to the note',
  edit_note: 'Edited the note',
};

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

// One row of the conversation: a message, a research step or a note edit.
function ChatItem({ item, onRestore, busy }) {
  switch (item.type) {
    case 'user':
      return <div className="chat-user">{item.text}</div>;

    case 'text':
      return <Markdown text={item.text} />;

    case 'search':
      return (
        <details className="chat-activity">
          <summary>
            <Globe aria-hidden="true" />
            <span>
              Searched <q>{item.query}</q>
              {item.results && <span className="activity-meta"> · {item.results.length} results</span>}
            </span>
          </summary>
          {item.results?.length > 0 && (
            <ul className="activity-links">
              {item.results.map((result) => (
                <li key={result.url}>
                  <a href={result.url} target="_blank" rel="noopener noreferrer">
                    {result.title || result.url}
                  </a>
                  <span className="activity-meta">{hostOf(result.url)}</span>
                </li>
              ))}
            </ul>
          )}
        </details>
      );

    case 'fetch':
      return (
        <div className="chat-activity">
          <div className="activity-row">
            <FileText aria-hidden="true" />
            <span>
              Read{' '}
              <a href={item.url} target="_blank" rel="noopener noreferrer">
                {item.title || hostOf(item.url)}
              </a>
            </span>
          </div>
        </div>
      );

    case 'edit':
      return (
        <div className="chat-activity">
          <div className="activity-row">
            <PencilLine aria-hidden="true" />
            <span>
              {EDIT_LABELS[item.tool] ?? 'Edited the note'}
              <span className="diff-added"> +{item.added}</span>
              <span className="diff-removed"> −{item.removed}</span>
              <span className="activity-meta"> lines</span>
            </span>
          </div>
        </div>
      );

    case 'checkpoint':
      return (
        <button
          type="button"
          className="checkpoint-btn"
          onClick={() => onRestore(item)}
          disabled={busy || item.restored}
        >
          <RotateCcw aria-hidden="true" />
          {item.restored ? 'Note restored' : 'Undo these changes'}
        </button>
      );

    case 'error':
      return <div className="chat-error">{item.message}</div>;

    default:
      return null;
  }
}

// The AI side panel: chat with an assistant that edits the open note and researches the web.
export default function AiPanel({ noteId, editor, onClose, onBusyChange }) {
  const chat = useAiChat(noteId, editor);
  const [prompt, setPrompt] = useState('');
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    onBusyChange(chat.busy);
  }, [chat.busy, onBusyChange]);

  // Closing the panel stops the AI (see useAiChat), so the note is no longer busy.
  useEffect(() => () => onBusyChange(false), [onBusyChange]);

  // Follow the conversation as it grows.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [chat.items, chat.status]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const submit = (text = prompt) => {
    const value = text.trim();
    if (!value || chat.busy) return;
    setPrompt('');
    chat.send(value);
  };

  const onKeyDown = (event) => {
    // Enter sends, Shift+Enter adds a new line (skip while an IME is composing text).
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const disabled = chat.configured === false;
  const empty = chat.items.length === 0;

  return (
    <aside className="ai-panel" aria-label="AI assistant">
      <header className="ai-header">
        <h2>
          <Sparkles aria-hidden="true" />
          AI
        </h2>
        <div className="ai-header-actions">
          <button type="button" className="tb-btn" onClick={chat.newChat} disabled={chat.busy || empty} title="New Chat" aria-label="New Chat">
            <SquarePlus />
          </button>
          <button type="button" className="tb-btn" onClick={onClose} title="Close AI" aria-label="Close AI">
            <X />
          </button>
        </div>
      </header>

      <div className="ai-messages" ref={listRef} aria-live="polite">
        {chat.loadError && <div className="chat-error">{chat.loadError}</div>}

        {disabled && (
          <div className="ai-empty">
            <Sparkles className="ai-empty-icon" aria-hidden="true" />
            <p>The AI is off.</p>
            <p className="ai-empty-hint">
              Add your Anthropic API key to <code>server/.env</code> as <code>ANTHROPIC_API_KEY</code>, then restart the server.
            </p>
          </div>
        )}

        {!disabled && empty && (
          <div className="ai-empty">
            <Sparkles className="ai-empty-icon" aria-hidden="true" />
            <p>Ask AI to write, edit or research. It works right in your note.</p>
            <div className="suggestions">
              {SUGGESTIONS.map((suggestion) => (
                <button key={suggestion} type="button" className="suggestion" onClick={() => submit(suggestion)}>
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {chat.items.map((item, index) => (
          <ChatItem key={item.id ?? index} item={item} onRestore={chat.restore} busy={chat.busy} />
        ))}

        {chat.busy && (
          <div className="ai-status" role="status">
            <span className="ai-status-dot" aria-hidden="true" />
            <span className="ai-status-text">{chat.status || 'Working…'}</span>
          </div>
        )}
      </div>

      <form
        className="ai-composer"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <textarea
          ref={inputRef}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={disabled ? 'AI is off' : 'Ask AI to write, edit or research…'}
          rows={1}
          disabled={disabled}
          aria-label="Message the AI"
        />
        {chat.busy ? (
          <button type="button" className="send-btn stop" onClick={chat.stop} title="Stop" aria-label="Stop">
            <Square />
          </button>
        ) : (
          <button type="submit" className="send-btn" disabled={disabled || !prompt.trim()} title="Send" aria-label="Send">
            <ArrowUp />
          </button>
        )}
      </form>
    </aside>
  );
}
