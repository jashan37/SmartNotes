const WORDS_PER_MINUTE = 200;

// Computes word count, character counts, and estimated reading time from plain note text.
export function computeNoteStats(text = '') {
  const normalized = text.replace(/\u00a0/g, ' ');
  const trimmed = normalized.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const characters = normalized.length;
  const charactersNoSpaces = normalized.replace(/\s/g, '').length;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));

  return {
    words,
    characters,
    charactersNoSpaces,
    readingMinutes,
  };
}
