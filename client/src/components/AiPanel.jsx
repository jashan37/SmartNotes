import {
  ArrowUp,
  FileText,
  Globe,
  Image as ImageIcon,
  Mic,
  PencilLine,
  Quote,
  RotateCcw,
  Sparkles,
  Square,
  SquarePlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { useAiChat } from '../hooks/useAiChat.js';
import { useSpeechInput } from '../hooks/useSpeechInput.js';
import { useSpeechOutput } from '../hooks/useSpeechOutput.js';
import { reportError } from '../utils/events.js';
import Markdown from './Markdown.jsx';

// Whether replies to spoken messages are read aloud (remembered per browser).
const VOICE_REPLIES_KEY = 'smartnotes.voiceReplies';
function readVoiceReplies() {
  try {
    return localStorage.getItem(VOICE_REPLIES_KEY) !== 'false';
  } catch {
    return true;
  }
}

// The AI's text for the most recent message (everything after the last user message).
function lastReply(items) {
  const lastUser = items.findLastIndex((item) => item.type === 'user');
  return items
    .slice(lastUser + 1)
    .filter((item) => item.type === 'text')
    .map((item) => item.text)
    .join('\n');
}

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
  replace_block: 'Edited the note',
  insert_blocks: 'Added to the note',
  delete_blocks: 'Removed from the note',
  edit_note: 'Edited the note',
};

// The text selected in the note, kept up to date, so the panel can show that the AI will use it.
function useSelectedText(editor) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (!editor) return undefined;
    const update = () => {
      const { doc, selection } = editor.state;
      setText(selection.empty ? '' : doc.textBetween(selection.from, selection.to, ' ').trim());
    };
    update();
    editor.on('selectionUpdate', update);
    editor.on('update', update);
    return () => {
      editor.off('selectionUpdate', update);
      editor.off('update', update);
    };
  }, [editor]);
  return text;
}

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

    case 'image':
      return (
        <div className="chat-activity">
          <div className="activity-row">
            <ImageIcon aria-hidden="true" />
            <span>
              Added a picture:{' '}
              {item.url ? (
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  {item.title}
                </a>
              ) : (
                item.title
              )}
              {item.source === 'wikipedia' && <span className="activity-meta"> · Wikipedia</span>}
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
export default function AiPanel({ noteId, editor, onClose, onBusyChange, style }) {
  const { usage, refresh: refreshUsage } = useAuth();
  const chat = useAiChat(noteId, editor);
  const selectedText = useSelectedText(editor);
  const [prompt, setPrompt] = useState('');
  const listRef = useRef(null);
  const inputRef = useRef(null);

  // ---------- Voice: speak a message, hear the reply ----------
  const [voiceReplies, setVoiceReplies] = useState(readVoiceReplies);
  const speech = useSpeechOutput();
  const sendWhenDoneRef = useRef(false); // send as soon as the spoken words are in
  const speakReplyRef = useRef(false); // read the next reply aloud
  const promptRef = useRef(prompt);
  useEffect(() => {
    promptRef.current = prompt;
  }, [prompt]);

  const voice = useSpeechInput({
    onText: (text) => setPrompt((current) => (current.trim() ? `${current.trim()} ${text}` : text)),
    onError: reportError,
  });

  const startVoice = () => {
    speech.stop();
    voice.start();
  };

  const stopVoiceAndSend = () => {
    sendWhenDoneRef.current = true;
    voice.stop();
  };

  // When listening (and transcribing, if recording) has finished, send what was said.
  useEffect(() => {
    if (!sendWhenDoneRef.current || voice.listening || voice.transcribing) return;
    sendWhenDoneRef.current = false;
    if (promptRef.current.trim()) submit(promptRef.current, { spoken: true });
  });

  // Read the reply to a spoken message aloud once the AI has finished.
  const wasBusyRef = useRef(false);
  useEffect(() => {
    if (wasBusyRef.current && !chat.busy) {
      refreshUsage(); // one more AI request used
      if (speakReplyRef.current) {
        speakReplyRef.current = false;
        if (voiceReplies) speech.speak(lastReply(chat.items));
      }
    }
    wasBusyRef.current = chat.busy;
  }, [chat.busy, chat.items, voiceReplies, speech, refreshUsage]);

  const toggleVoiceReplies = () => {
    setVoiceReplies((on) => {
      try {
        localStorage.setItem(VOICE_REPLIES_KEY, String(!on));
      } catch {
        // not important enough to report
      }
      return !on;
    });
    speech.stop();
  };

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

  const submit = (text = prompt, { spoken = false } = {}) => {
    const value = text.trim();
    if (!value || chat.busy) return;
    setPrompt('');
    speakReplyRef.current = spoken;
    chat.send(value);
  };

  const onKeyDown = (event) => {
    // Enter sends, Shift+Enter adds a new line (skip while an IME is composing text).
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const ai = usage?.ai;
  const left = ai ? Math.max(0, Math.min(ai.dailyLimit - ai.today, ai.monthlyLimit - ai.thisMonth)) : null;
  const disabled = chat.configured === false;
  const empty = chat.items.length === 0;

  return (
    <aside className="ai-panel" aria-label="AI assistant" style={style}>
      <header className="ai-header">
        <h2>
          <Sparkles aria-hidden="true" />
          AI
        </h2>
        <div className="ai-header-actions">
          {speech.supported && (
            <button
              type="button"
              className="tb-btn"
              onClick={toggleVoiceReplies}
              aria-pressed={voiceReplies}
              title={voiceReplies ? 'Voice replies on: replies to spoken messages are read aloud' : 'Voice replies off'}
              aria-label="Read replies to spoken messages aloud"
            >
              {voiceReplies ? <Volume2 /> : <VolumeX />}
            </button>
          )}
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
            {/* The setup hint is for developers running the app locally, not for visitors. */}
            {import.meta.env.DEV ? (
              <p className="ai-empty-hint">
                Add your Gemini API key to <code>server/.env</code> as <code>GEMINI_API_KEY</code>.
              </p>
            ) : (
              <p className="ai-empty-hint">It isn't available right now. Please try again later.</p>
            )}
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

      {(voice.listening || voice.transcribing) && (
        <div className="voice-row" role="status">
          <span className="rec-dot" aria-hidden="true" />
          <span className="voice-row-text">
            {voice.transcribing ? 'Transcribing…' : voice.interim || 'Listening… tap the mic again to send'}
          </span>
        </div>
      )}

      {selectedText && !chat.busy && !disabled && (
        <div className="ai-selection" title={selectedText}>
          <Quote aria-hidden="true" />
          <span className="ai-selection-label">Selection</span>
          <span className="ai-selection-text">{selectedText}</span>
        </div>
      )}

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
        {!chat.busy && (
          <button
            type="button"
            className={`voice-btn${voice.listening ? ' is-listening' : ''}`}
            onClick={voice.listening ? stopVoiceAndSend : startVoice}
            disabled={disabled || voice.transcribing}
            title={voice.listening ? 'Stop and send' : 'Speak to the AI'}
            aria-label={voice.listening ? 'Stop and send' : 'Speak to the AI'}
            aria-pressed={voice.listening}
          >
            <Mic />
          </button>
        )}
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
      {left !== null && !disabled && (
        <p className={`ai-allowance${left === 0 ? ' is-empty' : ''}`}>
          {left === 0
            ? 'No AI requests left. They renew at midnight UTC (monthly ones on the 1st).'
            : `${left} AI ${left === 1 ? 'request' : 'requests'} left today`}
        </p>
      )}
    </aside>
  );
}
