import { EditorContent, useEditor } from '@tiptap/react';
import { Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { sharesApi } from '../api/notes.js';
import { useAuth } from '../auth/AuthContext.jsx';
import Logo from '../components/Logo.jsx';
import StatusScreen from '../components/StatusScreen.jsx';
import { extensions } from '../editor/extensions/index.js';
import { navigate } from '../router.js';

const readOnlyProps = { attributes: { class: 'note-content', 'aria-label': 'Shared note' } };

// What someone sees when they open a "Share a Copy" link: the note, read-only, and a way to keep it.
export default function SharedNoteScreen({ token }) {
  const { status } = useAuth();
  const [shared, setShared] = useState(undefined);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  useEffect(() => {
    sharesApi.get(token).then(setShared, (err) => setError(err.message));
  }, [token]);

  const editor = useEditor(
    { extensions, content: shared?.content ?? '', editable: false, editorProps: readOnlyProps },
    [shared],
  );

  const saveCopy = async () => {
    if (status !== 'signed-in') {
      navigate(`/login?next=${encodeURIComponent(`/s/${token}`)}`);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const { id } = await sharesApi.copy(token);
      navigate(`/notes/${id}`);
    } catch (err) {
      setSaveError(err.message);
      setSaving(false);
    }
  };

  if (error) return <StatusScreen title="This note isn't available" message={error} actionLabel="Open SmartNotes" onAction={() => navigate('/')} />;
  if (shared === undefined) return <StatusScreen loading />;

  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(shared.updatedAt));

  return (
    <div className="shared-screen">
      <header className="shared-bar">
        <a className="sidebar-brand" href="/" onClick={(event) => (event.preventDefault(), navigate('/'))}>
          <Logo size={24} />
          <span>SmartNotes</span>
        </a>
        {!shared.isOwner && (
          <button type="button" className="text-btn primary" onClick={saveCopy} disabled={saving}>
            <Copy aria-hidden="true" />
            {saving ? 'Saving…' : status === 'signed-in' ? 'Save a Copy' : 'Sign in to Save a Copy'}
          </button>
        )}
      </header>
      {saveError && (
        <p className="shared-error" role="alert">
          {saveError}
        </p>
      )}
      <main className="note-scroll">
        <article className="note-page">
          <p className="note-date">
            Shared by {shared.sharedBy} · {date}
          </p>
          <EditorContent editor={editor} />
        </article>
      </main>
    </div>
  );
}
