import { useCallback, useEffect } from 'react';

// Turns Markdown into plain sentences for reading aloud.
function toSpeech(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Reads text aloud with the browser's built-in voices (free, works offline in most browsers). */
export function useSpeechOutput() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stop = useCallback(() => {
    if (supported) window.speechSynthesis.cancel();
  }, [supported]);

  const speak = useCallback(
    (text) => {
      if (!supported || !text?.trim()) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(toSpeech(text));
      const language = navigator.language || 'en-US';
      utterance.lang = language;
      const voice = window.speechSynthesis.getVoices().find((v) => v.lang === language && v.localService);
      if (voice) utterance.voice = voice;
      window.speechSynthesis.speak(utterance);
    },
    [supported],
  );

  useEffect(() => stop, [stop]);

  return { supported, speak, stop };
}
