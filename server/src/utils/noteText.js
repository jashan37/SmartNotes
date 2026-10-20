// Helpers that turn a rich-text note (TipTap / ProseMirror JSON) into plain text.

const MAX_TITLE_LENGTH = 200;
const MAX_PLAIN_TEXT_LENGTH = 100_000;

function isInline(node) {
  return node?.type === 'text' || node?.type === 'hardBreak';
}

// Recursively collects text. Block nodes (paragraphs, list items, table cells…) go on separate lines.
function textOf(node) {
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'text') return typeof node.text === 'string' ? node.text : '';
  if (node.type === 'hardBreak') return '\n';
  if (!Array.isArray(node.content)) return '';

  const separator = node.content.every(isInline) ? '' : '\n';
  return node.content.map(textOf).join(separator);
}

/**
 * Like Apple Notes, the first non-empty line of a note is its title.
 * Returns { title, plainText } used for the note list and search.
 */
export function extractText(doc) {
  const plainText = textOf(doc)
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_PLAIN_TEXT_LENGTH);

  const firstLine = plainText.split('\n').find((line) => line.trim()) ?? '';

  return {
    title: firstLine.trim().slice(0, MAX_TITLE_LENGTH),
    plainText,
  };
}

// Text shown under the title in a note list: the first line after the title.
export function snippetOf(plainText, title) {
  const lines = plainText.split('\n').map((line) => line.trim()).filter(Boolean);
  const rest = lines[0] === title ? lines.slice(1) : lines;
  return (rest[0] ?? '').slice(0, 160);
}

// Escapes user input so it can be used safely inside a RegExp (prevents regex injection).
export function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const UPLOAD_SRC = /^\/api\/uploads\/([a-f\d]{24})$/i;

// Ids of the uploaded images a note shows, in order (used for storage cleanup and copying).
export function uploadIdsIn(doc) {
  const ids = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'image') {
      const match = UPLOAD_SRC.exec(node.attrs?.src ?? '');
      if (match && !ids.includes(match[1])) ids.push(match[1]);
    }
    if (Array.isArray(node.content)) node.content.forEach(walk);
  };
  walk(doc);
  return ids;
}

// Returns a copy of the document with image addresses swapped using `idMap` (old id -> new id).
export function replaceUploadIds(doc, idMap) {
  const json = JSON.stringify(doc).replace(/\/api\/uploads\/([a-f\d]{24})/gi, (whole, id) =>
    idMap.has(id) ? `/api/uploads/${idMap.get(id)}` : whole,
  );
  return JSON.parse(json);
}
