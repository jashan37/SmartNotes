import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { prefetchNotes } from './api/prefetch.js';
import { AuthProvider } from './auth/AuthContext.jsx';
import '@fontsource-variable/nunito'; // rounded font for browsers without SF Pro Rounded
import './styles/base.css';
import './styles/toolbar.css';
import './styles/menu.css';
import './styles/editor.css';
import './styles/ai.css';
import './styles/app.css';
import './styles/landing.css';

// After a new deploy, an open tab may ask for a file of the previous version that no longer
// exists (for example the diagram code). Reload once to pick up the new version.
window.addEventListener('vite:preloadError', (event) => {
  const RELOADED_KEY = 'smartnotes.reloadedForUpdate';
  try {
    if (sessionStorage.getItem(RELOADED_KEY)) return;
    sessionStorage.setItem(RELOADED_KEY, '1');
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

prefetchNotes();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);
