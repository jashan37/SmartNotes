import { useEffect, useState } from 'react';

// A tiny router: the app only has a handful of pages, so a dependency isn't worth it.
//   /login, /signup     sign in / create an account
//   /                   signed out: the landing page; signed in: the notes (on phones: the list)
//   /notes/:id          one note
//   /s/:token           a shared copy of a note

const NAVIGATE_EVENT = 'smartnotes:navigate';

export function navigate(path, { replace = false } = {}) {
  if (path === window.location.pathname + window.location.search) return;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

function parse(location) {
  const { pathname, search } = location;
  const params = new URLSearchParams(search);
  let match;
  if ((match = pathname.match(/^\/s\/([A-Za-z0-9_-]+)\/?$/))) return { page: 'shared', token: match[1] };
  if ((match = pathname.match(/^\/notes\/([a-f\d]{24})\/?$/i))) return { page: 'notes', noteId: match[1] };
  if (pathname === '/login') return { page: 'login', next: params.get('next') };
  if (pathname === '/signup') return { page: 'signup', next: params.get('next') };
  if (pathname === '/') return { page: 'home', noteId: null };
  return { page: 'notes', noteId: null };
}

export function useRoute() {
  const [route, setRoute] = useState(() => parse(window.location));

  useEffect(() => {
    const update = () => setRoute(parse(window.location));
    window.addEventListener('popstate', update); // browser back/forward (and the phone's back gesture)
    window.addEventListener(NAVIGATE_EVENT, update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener(NAVIGATE_EVENT, update);
    };
  }, []);

  return route;
}

// Only allow in-app paths as "next" destinations (prevents redirecting users to other sites).
export function safeNext(next, fallback = '/') {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : fallback;
}
