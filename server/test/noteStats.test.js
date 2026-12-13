import assert from 'node:assert/strict';
import test from 'node:test';
import { computeNoteStats } from '../../client/src/utils/noteStats.js';

test('computeNoteStats handles empty text', () => {
  assert.deepEqual(computeNoteStats(''), {
    words: 0,
    characters: 0,
    charactersNoSpaces: 0,
    readingMinutes: 0,
  });
});

test('computeNoteStats counts words, characters, and reading time', () => {
  const stats = computeNoteStats('Hello\u00a0world\nSmartNotes');
  assert.deepEqual(stats, {
    words: 3,
    characters: 22,
    charactersNoSpaces: 20,
    readingMinutes: 1,
  });
});

test('computeNoteStats scales reading time at 200 words per minute', () => {
  const text = Array.from({ length: 401 }, () => 'word').join(' ');
  const stats = computeNoteStats(text);
  assert.equal(stats.words, 401);
  assert.equal(stats.readingMinutes, 3);
});
