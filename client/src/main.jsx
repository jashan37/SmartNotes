import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { AuthProvider } from './auth/AuthContext.jsx';
import '@fontsource-variable/nunito'; // rounded font for browsers without SF Pro Rounded
import './styles/base.css';
import './styles/toolbar.css';
import './styles/menu.css';
import './styles/editor.css';
import './styles/ai.css';
import './styles/app.css';
import './styles/landing.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);
