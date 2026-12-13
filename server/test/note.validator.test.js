import assert from 'node:assert/strict';
import test from 'node:test';
import { createNoteBody, listNotesQuery, updateNoteBody } from '../src/validators/note.validator.js';

test('listNotesQuery accepts optional q and tag filters', () => {
  const parsed = listNotesQuery.parse({ q: '  meeting ', tag: ' Work ' });
  assert.equal(parsed.q, 'meeting');
  assert.equal(parsed.tag, 'work');
  assert.equal(parsed.page, 1);
  assert.equal(parsed.limit, 20);
});

test('createNoteBody defaults to empty object and normalizes tags', () => {
  assert.deepEqual(createNoteBody.parse(undefined), {});
  const withTags = createNoteBody.parse({ tags: [' Work ', 'work', 'Ideas'] });
  assert.deepEqual(withTags.tags, ['work', 'ideas']);
});

test('updateNoteBody allows content, pinned, or tags independently', () => {
  assert.equal(updateNoteBody.parse({ pinned: true }).pinned, true);
  assert.deepEqual(updateNoteBody.parse({ tags: ['Todo', 'todo'] }).tags, ['todo']);
  assert.throws(() => updateNoteBody.parse({}), /Send content, pinned or tags/);
});

test('updateNoteBody rejects more than 10 tags or overly long tags', () => {
  const eleven = Array.from({ length: 11 }, (_, i) => `tag${i}`);
  assert.throws(() => updateNoteBody.parse({ tags: eleven }));
  assert.throws(() => updateNoteBody.parse({ tags: ['a'.repeat(25)] }));
});
