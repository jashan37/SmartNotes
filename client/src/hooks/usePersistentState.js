import { useEffect, useState } from 'react';

// useState that is remembered in this browser (for small preferences like panel widths).
// Storage can be unavailable (private mode), so failures just fall back to the default.
export function usePersistentState(key, defaultValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? defaultValue : JSON.parse(stored);
    } catch {
      return defaultValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // not important enough to report
    }
  }, [key, value]);

  return [value, setValue];
}
