import { useEffect } from 'react';
import { useAuth } from './auth/AuthContext.jsx';
import StatusScreen from './components/StatusScreen.jsx';
import { navigate, safeNext, useRoute } from './router.js';
import AuthScreen from './screens/AuthScreen.jsx';
import LandingScreen from './screens/LandingScreen.jsx';
import NotesApp from './screens/NotesApp.jsx';
import SharedNoteScreen from './screens/SharedNoteScreen.jsx';

// Navigates once the page has rendered (changing the address while rendering isn't allowed).
function Redirect({ to }) {
  useEffect(() => navigate(to, { replace: true }), [to]);
  return null;
}

export default function App() {
  const route = useRoute();
  const auth = useAuth();

  // Shared copies are public: they work signed in or out.
  if (route.page === 'shared') return <SharedNoteScreen token={route.token} />;

  if (auth.status === 'loading') return <StatusScreen loading />;
  if (auth.status === 'offline') {
    return (
      <StatusScreen
        title="Can't reach SmartNotes"
        message="Check your internet connection. If the app was asleep, it can take up to a minute to wake up."
        actionLabel="Try Again"
        onAction={() => window.location.reload()}
      />
    );
  }

  const onAuthPage = route.page === 'login' || route.page === 'signup';

  if (auth.status === 'signed-out') {
    if (onAuthPage) return <AuthScreen mode={route.page} next={route.next} />;
    if (route.page === 'home') return <LandingScreen />;
    return <Redirect to={`/login?next=${encodeURIComponent(window.location.pathname)}`} />;
  }

  if (onAuthPage) return <Redirect to={safeNext(route.next)} />;
  return <NotesApp noteId={route.noteId} />;
}
