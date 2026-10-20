// Images the AI can put in a note. They are copied into our own storage, so notes never
// load pictures from other websites (which could break, track readers, or be blocked).
import { env } from '../config/env.js';
import { fileUrl, saveFile } from '../services/fileStorage.js';
import { assertStorageAvailable } from '../services/usage.js';
import { DISPLAYABLE_IMAGE_TYPES, detectImageType } from '../utils/fileType.js';
import { createInteraction, outputImage } from './gemini.js';
import { ToolError } from './noteDocument.js';
import { fetchPublicFile } from './web.js';

const USER_AGENT = 'SmartNotes/1.0 (student notes app; https://github.com/jashan37/SmartNotes)';

// Pictures the AI adds count against the user's storage; tell the AI (not the user) when it's full.
async function assertStorageFor(ownerId, bytes) {
  try {
    await assertStorageAvailable(ownerId, bytes);
  } catch (err) {
    throw new ToolError(`${err.message} Continue without the picture.`);
  }
}

/**
 * Finds a freely licensed photo on Wikipedia for a topic (the main image of the best matching
 * article) and stores a copy. Resolves with { src, alt, credit, pageUrl }.
 */
export async function findWikipediaImage(query, signal, ownerId) {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: query,
    gsrlimit: '5',
    prop: 'pageimages|info',
    piprop: 'thumbnail',
    pithumbsize: '960',
    inprop: 'url',
    format: 'json',
  }).toString();

  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  if (!response.ok) throw new ToolError(`Wikipedia image search failed (HTTP ${response.status}).`);
  const data = await response.json();

  // Search results come back unordered; `index` is the search rank.
  const page = Object.values(data.query?.pages ?? {})
    .filter((p) => p.thumbnail?.source)
    .sort((a, b) => a.index - b.index)[0];
  if (!page) throw new ToolError(`No Wikipedia image found for "${query}". Try a more specific topic.`);

  const { buffer } = await fetchPublicFile(page.thumbnail.source, signal);
  const type = detectImageType(buffer);
  if (!DISPLAYABLE_IMAGE_TYPES.has(type)) throw new ToolError('The image found is not in a supported format.');
  await assertStorageFor(ownerId, buffer.length);

  const id = await saveFile(buffer, {
    filename: `${page.title}.${type.split('/')[1]}`,
    contentType: type,
    metadata: { source: 'wikipedia', pageUrl: page.fullurl, title: page.title, owner: ownerId },
  });
  return { src: fileUrl(id), alt: page.title, credit: `Wikipedia: ${page.title}`, pageUrl: page.fullurl };
}

export const canGenerateImages = () => Boolean(env.AI_IMAGE_MODEL);

/** Generates an image with a Gemini image model (needs a plan that includes image generation). */
export async function generateImage(prompt, signal, ownerId) {
  const interaction = await createInteraction({ model: env.AI_IMAGE_MODEL, input: prompt }, { signal });
  const image = outputImage(interaction);
  if (!image) throw new ToolError('The image model did not return an image. Try describing it differently.');

  const buffer = Buffer.from(image.data, 'base64');
  const type = detectImageType(buffer);
  if (!DISPLAYABLE_IMAGE_TYPES.has(type)) throw new ToolError('The generated image is in an unsupported format.');
  await assertStorageFor(ownerId, buffer.length);

  const id = await saveFile(buffer, {
    filename: `generated.${type.split('/')[1]}`,
    contentType: type,
    metadata: { source: 'generated', prompt, owner: ownerId },
  });
  return { src: fileUrl(id), alt: prompt.slice(0, 120) };
}
