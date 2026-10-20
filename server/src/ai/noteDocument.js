// The AI edits a copy of the note during a turn. The note is kept as a list of top-level
// blocks (title, paragraph, list, table, diagram…), each with a short id such as "b4".
// The AI targets blocks by id, so it can change one paragraph without copying (or
// rewriting) the rest of the note. This class applies those edits and builds the
// "in progress" previews that let the user watch the AI write.

export class ToolError extends Error {}

// Marks where the AI is writing; the editor shows it as a blinking caret.
const CURSOR = '<span data-ai-cursor=""></span>';

const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

// Opening, closing and self-closing tags (text never contains a raw "<": it is written as &lt;).
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)[^>]*?(\/?)>/g;

/**
 * Splits HTML into its top-level elements: "<h1>A</h1><p>B</p>" -> ["<h1>A</h1>", "<p>B</p>"].
 * Whitespace between blocks is dropped; stray text at the top level becomes a paragraph.
 */
export function splitBlocks(html) {
  const blocks = [];
  let depth = 0;
  let start = 0; // where the current block (or the text before it) starts

  const addText = (text) => {
    if (text.trim()) blocks.push(`<p>${text.trim()}</p>`);
  };

  for (const match of html.matchAll(TAG)) {
    const [tag, closing, rawName, selfClosing] = match;
    const name = rawName.toLowerCase();
    const isVoid = VOID_ELEMENTS.has(name) || selfClosing;

    if (depth === 0 && !closing) {
      addText(html.slice(start, match.index));
      start = match.index;
      if (isVoid) {
        blocks.push(tag);
        start = match.index + tag.length;
        continue;
      }
    }
    if (isVoid) continue;

    if (closing) {
      if (depth === 0) continue; // a stray closing tag
      depth -= 1;
      if (depth === 0) {
        blocks.push(html.slice(start, match.index + tag.length));
        start = match.index + tag.length;
      }
    } else {
      depth += 1;
    }
  }

  // Whatever is left: text after the last block, or a block the AI never closed.
  const rest = html.slice(start);
  if (depth > 0) blocks.push(rest.trim());
  else addText(rest);
  return blocks;
}

/**
 * Makes half-written HTML safe to show: drops an unfinished tag or entity at the end
 * ("<p cla", "&am"), adds the cursor, and closes every element that is still open,
 * so the rest of the note is not swallowed by an unclosed <ul> or <table>.
 */
function previewFragment(partial) {
  const html = partial.replace(/<[^>]*$/, '').replace(/&[a-zA-Z0-9#]*$/, '');

  const open = [];
  for (const [, closing, rawName, selfClosing] of html.matchAll(TAG)) {
    const name = rawName.toLowerCase();
    if (VOID_ELEMENTS.has(name) || selfClosing) continue;
    if (closing) {
      const index = open.lastIndexOf(name);
      if (index !== -1) open.length = index;
    } else {
      open.push(name);
    }
  }

  return html + CURSOR + open.reverse().map((name) => `</${name}>`).join('');
}

const compact = (html) => html.replace(/>\s+</g, '><').trim();

// Plain text of a block, for counting real content.
const textOf = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

// Pairs of [oldIndex, newIndex] for blocks that stayed exactly the same (longest common subsequence).
function unchangedPairs(oldList, newList) {
  const rows = oldList.length;
  const cols = newList.length;
  const table = Array.from({ length: rows + 1 }, () => new Uint32Array(cols + 1));
  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = cols - 1; j >= 0; j -= 1) {
      table[i][j] = oldList[i] === newList[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const pairs = [];
  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (oldList[i] === newList[j]) {
      pairs.push([i, j]);
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return pairs;
}

export class NoteDocument {
  constructor(html) {
    this.nextId = 1;
    this.blocks = splitBlocks(html || '').map((block) => ({ id: this.newId(), html: block }));
  }

  newId() {
    const id = `b${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  get html() {
    return this.blocks.map((block) => block.html).join('');
  }

  // The note as the AI sees it: one block per line, each with its id.
  outline() {
    if (this.blocks.length === 0) return '(The note is empty.)';
    return this.blocks.map((block) => `[${block.id}] ${block.html}`).join('\n');
  }

  // Number of blocks with real text, not counting the title.
  contentBlockCount() {
    return this.blocks.slice(1).filter((block) => textOf(block.html) || /<(img|table|div)\b/i.test(block.html)).length;
  }

  indexOf(id) {
    const index = this.blocks.findIndex((block) => block.id === id);
    if (index === -1) {
      throw new ToolError(`There is no block "${id}". Block ids look like "b3"; call view_note to see the current ones.`);
    }
    return index;
  }

  // Ids of blocks from index `start` up to (not including) `end`, as "b4, b5".
  idsBetween(start, end) {
    return this.blocks.slice(start, end).map((block) => block.id);
  }

  static partsOf(html) {
    const parts = splitBlocks(html);
    if (parts.length === 0) throw new ToolError('The html is empty. To remove blocks, use delete_blocks.');
    return parts;
  }

  /**
   * Replaces the whole note, keeping the ids of blocks that are unchanged (or changed in place),
   * so ids the AI already knows still point at the same content. Returns the ids of new or changed blocks.
   */
  setHtml(html) {
    const oldBlocks = this.blocks;
    const parts = splitBlocks(html);
    const pairs = unchangedPairs(
      oldBlocks.map((block) => block.html),
      parts,
    );

    const next = [];
    const touched = [];
    let oldIndex = 0;
    let newIndex = 0;
    for (const [keepOld, keepNew] of [...pairs, [oldBlocks.length, parts.length]]) {
      // A run of changed blocks: reuse the replaced blocks' ids in order, new ids for the rest.
      const replaced = oldBlocks.slice(oldIndex, keepOld);
      parts.slice(newIndex, keepNew).forEach((part, offset) => {
        const id = replaced[offset]?.id ?? this.newId();
        next.push({ id, html: part });
        touched.push(id);
      });
      if (keepOld < oldBlocks.length) next.push(oldBlocks[keepOld]);
      oldIndex = keepOld + 1;
      newIndex = keepNew + 1;
    }
    this.blocks = next;
    return touched;
  }

  write(html) {
    return this.setHtml(html);
  }

  append(html) {
    const added = NoteDocument.partsOf(html).map((part) => ({ id: this.newId(), html: part }));
    this.blocks.push(...added);
    return added.map((block) => block.id);
  }

  // Replaces one block with new HTML (one or more blocks). The first keeps the old id.
  replaceBlock(id, html) {
    const index = this.indexOf(id);
    const [first, ...rest] = NoteDocument.partsOf(html);
    const replacement = [{ id, html: first }, ...rest.map((part) => ({ id: this.newId(), html: part }))];
    this.blocks.splice(index, 1, ...replacement);
    return replacement.map((block) => block.id);
  }

  insertAfter(id, html) {
    const index = this.indexOf(id);
    const added = NoteDocument.partsOf(html).map((part) => ({ id: this.newId(), html: part }));
    this.blocks.splice(index + 1, 0, ...added);
    return added.map((block) => block.id);
  }

  deleteBlocks(ids) {
    const doomed = new Set(ids);
    ids.forEach((id) => this.indexOf(id)); // every id must exist
    if (doomed.size >= this.blocks.length) {
      throw new ToolError('That would delete the whole note. Keep at least the title, or use write_note to start over.');
    }
    this.blocks = this.blocks.filter((block) => !doomed.has(block.id));
    return [];
  }

  // Finds old_html exactly once in the note. Falls back to ignoring whitespace between tags,
  // because models sometimes add line breaks the editor never writes.
  locate(oldHtml) {
    const html = this.html;
    for (const candidate of [oldHtml, compact(oldHtml)]) {
      const count = countOccurrences(html, candidate);
      if (count === 1) {
        const start = html.indexOf(candidate);
        return { start, end: start + candidate.length };
      }
      if (count > 1) {
        throw new ToolError(
          `old_html appears ${count} times in the note. Include more of the surrounding HTML so it matches exactly once.`,
        );
      }
    }
    throw new ToolError(
      'old_html was not found in the note. Copy it exactly from the note (without the [b…] ids), or use replace_block.',
    );
  }

  // Find-and-replace of a small snippet, for changes inside a long block.
  edit(oldHtml, newHtml) {
    const html = this.html;
    const { start, end } = this.locate(oldHtml);
    return this.setHtml(html.slice(0, start) + newHtml + html.slice(end));
  }

  /**
   * The note's HTML with a tool's partially streamed input applied, for the live preview.
   * Returns null when there is nothing to show yet (or the edit target isn't known yet).
   */
  preview(toolName, input) {
    if (!input || typeof input !== 'object') return null;
    const join = (blocks) => blocks.map((block) => block.html).join('');

    try {
      switch (toolName) {
        case 'write_note':
          return typeof input.html === 'string' ? previewFragment(input.html) : null;

        case 'append_to_note':
          return typeof input.html === 'string' ? this.html + previewFragment(input.html) : null;

        case 'replace_block':
        case 'insert_blocks': {
          if (typeof input.html !== 'string') return null;
          const index = this.indexOf(toolName === 'replace_block' ? input.block_id : input.after_block_id);
          const before = join(this.blocks.slice(0, toolName === 'replace_block' ? index : index + 1));
          const after = join(this.blocks.slice(index + 1));
          return before + previewFragment(input.html) + after;
        }

        case 'edit_note': {
          // new_html only starts once old_html is complete.
          if (typeof input.old_html !== 'string' || typeof input.new_html !== 'string') return null;
          const html = this.html;
          const { start, end } = this.locate(input.old_html);
          return html.slice(0, start) + previewFragment(input.new_html) + html.slice(end);
        }

        default:
          return null;
      }
    } catch {
      return null; // e.g. an unknown block id: the tool will report the error
    }
  }
}
