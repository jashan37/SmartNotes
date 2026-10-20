import { z } from 'zod';
import { diffStats } from './diff.js';
import { canGenerateImages, findWikipediaImage, generateImage } from './images.js';
import { ToolError } from './noteDocument.js';
import { readWebpage, searchWikipedia } from './web.js';

const MAX_HTML = 500_000;

// Every edit tool takes an optional reply. Filling it in tells us the request is done,
// which saves a whole extra model call (often 15-30 seconds) just to write the reply.
const REPLY = {
  type: 'string',
  description:
    "Only when this edit completes the user's request: your one- or two-sentence reply to the user about what you changed. Leave it out if you still have more to do.",
};

// Function declarations Gemini can call. They all run on this server.
const BASE_TOOLS = [
  {
    type: 'function',
    name: 'view_note',
    description:
      'Returns the note as it is now, one block per line with its id ([b1], [b2], …). Call it when you have lost track of the blocks or their ids after several edits.',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function',
    name: 'replace_block',
    description:
      'Replaces one block (a paragraph, heading, list, table, quote or diagram) with new HTML, which may be one or several blocks. The best tool for rewriting, fixing, restyling, shortening or expanding a specific part of the note: only that block changes.',
    parameters: {
      type: 'object',
      properties: {
        reply: REPLY,
        block_id: { type: 'string', description: 'Id of the block to replace, e.g. "b4".' },
        html: { type: 'string', description: 'The new HTML for that block (one or more blocks).' },
      },
      required: ['block_id', 'html'],
    },
  },
  {
    type: 'function',
    name: 'insert_blocks',
    description:
      'Inserts new blocks right after an existing block, leaving everything else as it is. Use it to add a paragraph, list, table, diagram or section in the middle of the note.',
    parameters: {
      type: 'object',
      properties: {
        reply: REPLY,
        after_block_id: { type: 'string', description: 'Id of the block the new content goes after, e.g. "b2".' },
        html: { type: 'string', description: 'HTML of the new blocks.' },
      },
      required: ['after_block_id', 'html'],
    },
  },
  {
    type: 'function',
    name: 'delete_blocks',
    description: 'Removes whole blocks from the note.',
    parameters: {
      type: 'object',
      properties: {
        reply: REPLY,
        block_ids: { type: 'array', items: { type: 'string' }, description: 'Ids of the blocks to remove, e.g. ["b5", "b6"].' },
      },
      required: ['block_ids'],
    },
  },
  {
    type: 'function',
    name: 'edit_note',
    description:
      "Find-and-replace inside the note, for a small change within a long block (one word, a sentence, one table row, ticking a checklist item). old_html must be copied exactly from the note's HTML (without the [b…] ids) and occur exactly once.",
    parameters: {
      type: 'object',
      properties: {
        reply: REPLY,
        old_html: { type: 'string', description: 'Exact HTML currently in the note, occurring exactly once.' },
        new_html: { type: 'string', description: 'HTML that replaces old_html. May be empty to delete.' },
      },
      required: ['old_html', 'new_html'],
    },
  },
  {
    type: 'function',
    name: 'append_to_note',
    description: 'Adds HTML at the end of the note, such as a new section, research findings, a table or a diagram.',
    parameters: {
      type: 'object',
      properties: {
        reply: REPLY, html: { type: 'string', description: 'HTML to add at the end of the note.' } },
      required: ['html'],
    },
  },
  {
    type: 'function',
    name: 'write_note',
    description:
      'Replaces the whole note. Only for an empty note, or when the user explicitly asks to rewrite or restructure the entire note. Never for changes to part of a note.',
    parameters: {
      type: 'object',
      properties: {
        reply: REPLY, html: { type: 'string', description: 'The complete note as HTML, starting with an <h1> title.' } },
      required: ['html'],
    },
  },
  {
    type: 'function',
    name: 'web_search',
    description:
      'Searches Wikipedia and returns matching articles with short snippets and links. Use it to research facts, people, places, history, science and other encyclopedic topics, then call read_webpage on the most relevant results. It matches article titles and keywords, so search for the topic itself (for example "Express.js" or "Tokyo"), not a question.',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string', description: 'The topic to look up, in one to four words.' } },
      required: ['query'],
    },
  },
  {
    type: 'function',
    name: 'read_webpage',
    description:
      "Downloads a public web page and returns its title and main text. Use it on search results, on links the user gives, or on well-known pages (official documentation, a project's website) when you know their address.",
    parameters: {
      type: 'object',
      properties: { url: { type: 'string', description: 'Full http(s) address of the page.' } },
      required: ['url'],
    },
  },
  {
    type: 'function',
    name: 'find_image',
    description:
      'Finds a real, freely licensed photo or illustration on Wikipedia for a topic (a place, person, animal, object, landmark, artwork or scientific subject) and returns its address for an <img> tag, with a credit. Use it when a picture would genuinely help the note; not for abstract ideas.',
    parameters: {
      type: 'object',
      properties: { topic: { type: 'string', description: 'The subject to picture, in one to four words, e.g. "Eiffel Tower".' } },
      required: ['topic'],
    },
  },
];

const GENERATE_IMAGE_TOOL = {
  type: 'function',
  name: 'generate_image',
  description:
    'Creates a new illustration from a description and returns its address for an <img> tag. Use it for things no photo exists of: concept illustrations, scenes, icons. Prefer find_image for real places, people and objects.',
  parameters: {
    type: 'object',
    properties: { prompt: { type: 'string', description: 'A detailed description of the image to create. No text in the image.' } },
    required: ['prompt'],
  },
};

// generate_image is only offered when an image model is configured (it needs a paid Gemini plan).
export function getTools() {
  return canGenerateImages() ? [...BASE_TOOLS, GENERATE_IMAGE_TOOL] : BASE_TOOLS;
}

export const EDIT_TOOL_NAMES = new Set(['replace_block', 'insert_blocks', 'delete_blocks', 'edit_note', 'append_to_note', 'write_note']);

// The argument that holds the new HTML, which the live preview writes out gradually.
export const EDIT_HTML_FIELD = {
  replace_block: 'html',
  insert_blocks: 'html',
  edit_note: 'new_html',
  append_to_note: 'html',
  write_note: 'html',
};

const reply = z.string().trim().max(1000).optional();
const blockId = z.string().trim().regex(/^b\d+$/, 'must be a block id such as "b3"');

// Every tool's arguments are validated before it runs: model output is untrusted input.
const inputSchemas = {
  view_note: z.object({}),
  replace_block: z.object({ block_id: blockId, html: z.string().min(1).max(MAX_HTML), reply }),
  insert_blocks: z.object({ after_block_id: blockId, html: z.string().min(1).max(MAX_HTML), reply }),
  delete_blocks: z.object({ block_ids: z.array(blockId).min(1).max(500), reply }),
  edit_note: z.object({ old_html: z.string().min(1).max(MAX_HTML), new_html: z.string().max(MAX_HTML), reply }),
  append_to_note: z.object({ html: z.string().min(1).max(MAX_HTML), reply }),
  write_note: z.object({ html: z.string().min(1).max(MAX_HTML), reply }),
  web_search: z.object({ query: z.string().trim().min(1).max(200) }),
  read_webpage: z.object({ url: z.string().trim().url().max(2000) }),
  find_image: z.object({ topic: z.string().trim().min(1).max(200) }),
  generate_image: z.object({ prompt: z.string().trim().min(3).max(2000) }),
};

function applyEdit(doc, name, input) {
  switch (name) {
    case 'replace_block':
      return doc.replaceBlock(input.block_id, input.html);
    case 'insert_blocks':
      return doc.insertAfter(input.after_block_id, input.html);
    case 'delete_blocks':
      return doc.deleteBlocks(input.block_ids);
    case 'edit_note':
      return doc.edit(input.old_html, input.new_html);
    case 'append_to_note':
      return doc.append(input.html);
    default:
      return doc.write(input.html);
  }
}

/**
 * Checks an edit before it is shown, so a refused edit is never previewed in the note.
 * Rewriting a note that already has content is refused once: the model usually means a
 * targeted change, and a second write_note means the user really asked for a rewrite.
 * Returns an error message, or null when the edit can go ahead.
 */
export function checkEdit(call, doc) {
  if (call.name === 'write_note' && doc.contentBlockCount() >= 2 && !doc.rewriteConfirmed) {
    doc.rewriteConfirmed = true;
    return (
      'Not done: write_note would replace the whole note, which already has content. Use replace_block, ' +
      'insert_blocks, delete_blocks or edit_note to change only what the request is about. If the user ' +
      'explicitly asked to rewrite the entire note, call write_note again.'
    );
  }
  return null;
}

/**
 * Runs one tool call and returns { output, isError } for Gemini.
 * `ctx` holds the note being edited, the transcript, emit() for live events and the abort signal.
 */
export async function runTool(call, { doc, transcript, userId, emit, signal }) {
  const schema = inputSchemas[call.name];
  if (!schema) return { output: `Unknown tool: ${call.name}`, isError: true };

  const parsed = schema.safeParse(call.args);
  if (!parsed.success) {
    const problem = parsed.error.issues.map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`).join('; ');
    return { output: `Invalid arguments: ${problem}`, isError: true };
  }
  const input = parsed.data;

  try {
    switch (call.name) {
      case 'view_note':
        return { output: doc.outline() };

      case 'replace_block':
      case 'insert_blocks':
      case 'delete_blocks':
      case 'edit_note':
      case 'append_to_note':
      case 'write_note': {
        const before = doc.html;
        const changedIds = applyEdit(doc, call.name, input);

        const edit = { tool: call.name, ...diffStats(before, doc.html) };
        emit('edit', { id: call.id, ...edit, html: doc.html });
        transcript.push({ type: 'edit', ...edit });
        return {
          output: changedIds.length ? `Done. New or changed blocks: ${changedIds.join(', ')}.` : 'Done. The note is updated.',
        };
      }

      case 'web_search': {
        emit('search', { id: call.id, query: input.query });
        const results = await searchWikipedia(input.query, signal);
        emit('search_results', { id: call.id, results: results.map(({ title, url }) => ({ title, url })) });
        transcript.push({ type: 'search', query: input.query, results: results.map(({ title, url }) => ({ title, url })) });
        if (results.length === 0) return { output: 'No Wikipedia articles matched. Try different words.' };
        return {
          output: results.map((r, i) => `${i + 1}. ${r.title}\n   ${r.url}\n   ${r.snippet}`).join('\n'),
        };
      }

      case 'read_webpage': {
        emit('fetch', { id: call.id, url: input.url });
        const page = await readWebpage(input.url, signal);
        emit('fetch_result', { id: call.id, title: page.title });
        transcript.push({ type: 'fetch', url: page.url, title: page.title });
        return { output: `Title: ${page.title}\nURL: ${page.url}\n\n${page.text || '(The page has no readable text.)'}` };
      }

      case 'find_image': {
        emit('status', { text: `Looking for a picture of ${input.topic}…` });
        const image = await findWikipediaImage(input.topic, signal, userId);
        transcript.push({ type: 'image', source: 'wikipedia', title: image.alt, url: image.pageUrl });
        emit('image', { id: call.id, source: 'wikipedia', title: image.alt, url: image.pageUrl });
        return {
          output: `Image ready. Use exactly: <img src="${image.src}" alt="${image.alt}"> and credit it below with <p><em>Image: <a href="${image.pageUrl}">${image.credit}</a></em></p>`,
        };
      }

      case 'generate_image': {
        if (!canGenerateImages()) return { output: 'Image generation is not available.', isError: true };
        emit('status', { text: 'Creating an image…' });
        const image = await generateImage(input.prompt, signal, userId);
        transcript.push({ type: 'image', source: 'generated', title: input.prompt.slice(0, 80) });
        emit('image', { id: call.id, source: 'generated', title: input.prompt.slice(0, 80) });
        return { output: `Image ready. Use exactly: <img src="${image.src}" alt="${image.alt.replace(/"/g, '&quot;')}">` };
      }

      default:
        return { output: `Unknown tool: ${call.name}`, isError: true };
    }
  } catch (err) {
    if (signal.aborted) throw err;
    if (err instanceof ToolError) {
      if (EDIT_TOOL_NAMES.has(call.name)) emit('edit_error', { id: call.id, message: err.message });
      return { output: err.message, isError: true };
    }
    // Network trouble while researching is reported to the AI, which can try another source.
    if (['web_search', 'read_webpage', 'find_image', 'generate_image'].includes(call.name)) {
      return { output: `Could not complete the request: ${err.message}`, isError: true };
    }
    throw err;
  }
}
