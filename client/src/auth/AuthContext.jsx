import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SIGNED_OUT_EVENT, authApi } from '../api/notes.js';
import { rememberSignedIn } from '../api/prefetch.js';

const AuthContext = createContext(null);

// Who is signed in, plus their AI and storage usage, for the whole app.
export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null, usage: null });

  const apply = (data) => {
    rememberSignedIn(true);
    setState({ status: 'signed-in', user: data.user, usage: data.usage });
  };
  const signedOut = () => {
    rememberSignedIn(false);
    setState({ status: 'signed-out', user: null, usage: null });
  };

  useEffect(() => {
    authApi
      .me()
      .then(apply)
      .catch((err) => (err.status === 0 ? setState({ status: 'offline', user: null, usage: null }) : signedOut()));

    window.addEventListener(SIGNED_OUT_EVENT, signedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, signedOut);
  }, []);

  const login = useCallback(async (email, password) => apply(await authApi.login(email, password)), []);
  const register = useCallback(async (name, email, password) => apply(await authApi.register(name, email, password)), []);
  // Shows the signed-out app at once; the server clears the session cookie in the background.
  const logout = useCallback(() => {
    signedOut();
    return authApi.logout().catch(() => {});
  }, []);

  // Refreshes the usage numbers (after an AI request or an upload).
  const refresh = useCallback(async () => {
    try {
      apply(await authApi.me());
    } catch {
      // keep the old numbers
    }
  }, []);

  const value = useMemo(() => ({ ...state, login, register, logout, refresh }), [state, login, register, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
