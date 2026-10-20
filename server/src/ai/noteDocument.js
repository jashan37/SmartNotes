// The AI edits a copy of the note's HTML during a turn. This class applies the edits and
// builds the "in progress" previews that let the user watch the AI write.

export class ToolError extends Error {}

// Marks where the AI is writing; the editor shows it as a blinking caret.
const CURSOR = '<span data-ai-cursor=""></span>';

const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/**
 * Makes half-written HTML safe to show: drops an unfinished tag or entity at the end
 * ("<p cla", "&am"), adds the cursor, and closes every element that is still open,
 * so the rest of the note is not swallowed by an unclosed <ul> or <table>.
 */
function previewFragment(partial) {
  const html = partial.replace(/<[^>]*$/, '').replace(/&[a-zA-Z0-9#]*$/, '');

  const open = [];
  for (const [, closing, rawName, selfClosing] of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)[^>]*?(\/?)>/g)) {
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

export class NoteDocument {
  constructor(html) {
    this.html = html;
  }

  // Finds old_html exactly once. Falls back to ignoring whitespace between tags,
  // because models sometimes add line breaks the editor never writes.
  locate(oldHtml) {
    for (const candidate of [oldHtml, compact(oldHtml)]) {
      const count = countOccurrences(this.html, candidate);
      if (count === 1) {
        const start = this.html.indexOf(candidate);
        return { start, end: start + candidate.length };
      }
      if (count > 1) {
        throw new ToolError(
          `old_html appears ${count} times in the note. Include more of the surrounding HTML so it matches exactly once.`,
        );
      }
    }
    throw new ToolError('old_html was not found in the note. Call view_note and copy the exact HTML you want to replace.');
  }

  write(html) {
    this.html = html;
  }

  append(html) {
    this.html += html;
  }

  edit(oldHtml, newHtml) {
    const { start, end } = this.locate(oldHtml);
    this.html = this.html.slice(0, start) + newHtml + this.html.slice(end);
  }

  /**
   * What the note would look like with a tool's partially streamed input applied.
   * Returns null when there is nothing to show yet (or the edit target isn't known yet).
   */
  preview(toolName, input) {
    if (!input || typeof input !== 'object') return null;

    switch (toolName) {
      case 'write_note':
        return typeof input.html === 'string' ? previewFragment(input.html) : null;

      case 'append_to_note':
        return typeof input.html === 'string' ? this.html + previewFragment(input.html) : null;

      case 'edit_note': {
        // new_html only starts once old_html is complete.
        if (typeof input.old_html !== 'string' || typeof input.new_html !== 'string') return null;
        try {
          const { start, end } = this.locate(input.old_html);
          return this.html.slice(0, start) + previewFragment(input.new_html) + this.html.slice(end);
        } catch {
          return null;
        }
      }

      default:
        return null;
    }
  }
}
