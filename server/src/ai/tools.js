import { z } from 'zod';
import { diffStats } from './diff.js';
import { ToolError } from './noteDocument.js';

const MAX_HTML = 500_000;

// Note-editing tools. eager_input_streaming makes the API stream each tool's HTML as it is
// written (instead of all at once at the end), which is what lets the note update live.
// With it on, the API no longer validates tool input, so every input is checked with zod below.
export const NOTE_TOOLS = [
  {
    name: 'view_note',
    description:
      "Returns the note's current HTML. Call it when you need to see the exact HTML again after several edits, before an edit_note whose old_html you are unsure of.",
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'edit_note',
    description:
      "Replaces one exact snippet of the note's HTML with new HTML, like find-and-replace. Use it for targeted changes: rewriting, fixing or restyling a passage, inserting content next to existing content (put the neighbouring HTML in old_html and repeat it in new_html), or deleting content (empty new_html). old_html must be copied exactly from the current note HTML and must occur exactly once; include enough surrounding HTML to make it unique.",
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        old_html: { type: 'string', description: 'Exact HTML currently in the note, occurring exactly once.' },
        new_html: { type: 'string', description: 'HTML that replaces old_html. May be empty to delete.' },
      },
      required: ['old_html', 'new_html'],
      additionalProperties: false,
    },
  },
  {
    name: 'append_to_note',
    description:
      'Adds HTML at the end of the note. Use it to add new sections, research findings, tables or diagrams after the existing content.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: { html: { type: 'string', description: 'HTML to add at the end of the note.' } },
      required: ['html'],
      additionalProperties: false,
    },
  },
  {
    name: 'write_note',
    description:
      'Replaces the whole note with new HTML. Use it only when the note is empty or nearly empty, or when the user asks for a complete rewrite; for anything smaller use edit_note or append_to_note.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: { html: { type: 'string', description: 'The complete note as HTML, starting with an <h1> title.' } },
      required: ['html'],
      additionalProperties: false,
    },
  },
];

// Anthropic-hosted research tools: they run on Anthropic's servers, not here.
export const WEB_TOOLS = [
  { type: 'web_search_20260209', name: 'web_search', max_uses: 8 },
  { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 8 },
];

const inputSchemas = {
  view_note: z.object({}),
  edit_note: z.object({ old_html: z.string().min(1).max(MAX_HTML), new_html: z.string().max(MAX_HTML) }),
  append_to_note: z.object({ html: z.string().min(1).max(MAX_HTML) }),
  write_note: z.object({ html: z.string().min(1).max(MAX_HTML) }),
};

export const EDIT_TOOL_NAMES = new Set(['edit_note', 'append_to_note', 'write_note']);

/**
 * Runs one note tool against the working copy of the note.
 * Returns the tool_result block for Claude and, for edits, a summary of the change.
 */
export function runNoteTool(doc, block) {
  const result = (content, isError = false) => ({
    type: 'tool_result',
    tool_use_id: block.id,
    content,
    ...(isError && { is_error: true }),
  });

  const schema = inputSchemas[block.name];
  if (!schema) return { toolResult: result(`Unknown tool: ${block.name}`, true) };

  // The tolerant streaming parser can hand back a cut-off object, so validate before running.
  const parsed = schema.safeParse(block.input);
  if (!parsed.success) {
    return { toolResult: result(JSON.stringify({ INVALID_JSON: JSON.stringify(block.input) }), true) };
  }

  const input = parsed.data;
  if (block.name === 'view_note') return { toolResult: result(doc.html || '<p></p>') };

  const before = doc.html;
  try {
    if (block.name === 'write_note') doc.write(input.html);
    if (block.name === 'append_to_note') doc.append(input.html);
    if (block.name === 'edit_note') doc.edit(input.old_html, input.new_html);
  } catch (err) {
    if (err instanceof ToolError) return { toolResult: result(err.message, true), error: err.message };
    throw err;
  }

  return {
    toolResult: result('Done. The note is updated.'),
    edit: { tool: block.name, ...diffStats(before, doc.html) },
  };
}
