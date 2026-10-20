import { z } from 'zod';
import { diffStats } from './diff.js';
import { canGenerateImages, findWikipediaImage, generateImage } from './images.js';
import { ToolError } from './noteDocument.js';
import { readWebpage, searchWikipedia } from './web.js';

const MAX_HTML = 500_000;

// Function declarations Gemini can call. They all run on this server.
const BASE_TOOLS = [
  {
    type: 'function',
    name: 'view_note',
    description:
      "Returns the note's current HTML. Call it when you need to see the exact HTML again after several edits, before an edit_note whose old_html you are unsure of.",
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function',
    name: 'edit_note',
    description:
      "Replaces one exact snippet of the note's HTML with new HTML, like find-and-replace. Use it for targeted changes: rewriting, fixing or restyling a passage, inserting content next to existing content (put the neighbouring HTML in old_html and repeat it in new_html), or deleting content (empty new_html). old_html must be copied exactly from the current note HTML and must occur exactly once; include enough surrounding HTML to make it unique.",
    parameters: {
      type: 'object',
      properties: {
        old_html: { type: 'string', description: 'Exact HTML currently in the note, occurring exactly once.' },
        new_html: { type: 'string', description: 'HTML that replaces old_html. May be empty to delete.' },
      },
      required: ['old_html', 'new_html'],
    },
  },
  {
    type: 'function',
    name: 'append_to_note',
    description:
      'Adds HTML at the end of the note. Use it to add new sections, research findings, tables or diagrams after the existing content.',
    parameters: {
      type: 'object',
      properties: { html: { type: 'string', description: 'HTML to add at the end of the note.' } },
      required: ['html'],
    },
  },
  {
    type: 'function',
    name: 'write_note',
    description:
      'Replaces the whole note with new HTML. Use it only when the note is empty or nearly empty, or when the user asks for a complete rewrite; for anything smaller use edit_note or append_to_note.',
    parameters: {
      type: 'object',
      properties: { html: { type: 'string', description: 'The complete note as HTML, starting with an <h1> title.' } },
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

export const EDIT_TOOL_NAMES = new Set(['edit_note', 'append_to_note', 'write_note']);

// Every tool's arguments are validated before it runs: model output is untrusted input.
const inputSchemas = {
  view_note: z.object({}),
  edit_note: z.object({ old_html: z.string().min(1).max(MAX_HTML), new_html: z.string().max(MAX_HTML) }),
  append_to_note: z.object({ html: z.string().min(1).max(MAX_HTML) }),
  write_note: z.object({ html: z.string().min(1).max(MAX_HTML) }),
  web_search: z.object({ query: z.string().trim().min(1).max(200) }),
  read_webpage: z.object({ url: z.string().trim().url().max(2000) }),
  find_image: z.object({ topic: z.string().trim().min(1).max(200) }),
  generate_image: z.object({ prompt: z.string().trim().min(3).max(2000) }),
};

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
        return { output: doc.html || '<p></p>' };

      case 'write_note':
      case 'append_to_note':
      case 'edit_note': {
        const before = doc.html;
        if (call.name === 'write_note') doc.write(input.html);
        if (call.name === 'append_to_note') doc.append(input.html);
        if (call.name === 'edit_note') doc.edit(input.old_html, input.new_html);

        const edit = { tool: call.name, ...diffStats(before, doc.html) };
        emit('edit', { id: call.id, ...edit, html: doc.html });
        transcript.push({ type: 'edit', ...edit });
        return { output: 'Done. The note is updated.' };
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
