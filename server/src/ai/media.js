// Single-request AI features: reading handwriting from a photo (OCR) and speech-to-text.
import { env } from '../config/env.js';
import { createInteraction, outputText } from './gemini.js';

const OCR_INSTRUCTIONS = `Transcribe all the handwritten and printed text in this image so it can be added to a note.
Return only HTML, with no explanation and no code fences, using only these elements:
<h2>, <h3>, <p>, <strong>, <em>, <u>, <s>, <ul><li><p>…</p></li></ul>, <ol><li><p>…</p></li></ol>,
and for checkboxes <ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>…</p></li></ul> (data-checked="true" when ticked).
Keep the writer's structure: headings, lists, line breaks between ideas, underlined or circled words as <strong>.
Handwriting is often slanted: don't mark text as italic or underlined just because it is handwritten.
Put consecutive checklist items, bullet points or numbered points in one list, not one list per item.
Copy the words exactly as written, fixing nothing. If a word is unreadable, write your best guess followed by [?].
If the image has no text at all, return exactly: NO_TEXT`;

const TRANSCRIBE_INSTRUCTIONS = `Transcribe this speech exactly, with normal punctuation and capitalisation.
Return only the transcript, with no quotes, labels or commentary. If there is no speech, return an empty response.`;

// Models sometimes wrap HTML in ``` fences despite being asked not to.
const stripFences = (text) => text.replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/, '').trim();

// Line breaks the model puts between tags would otherwise become empty lines in the note.
const compactLines = (html) => html.replace(/>\s*\n\s*</g, '><');

/** Reads the text in an image. Resolves with HTML, or '' if the image has no text. */
export async function imageToNoteHtml(buffer, mimeType, { signal } = {}) {
  const interaction = await createInteraction(
    {
      model: env.AI_MODEL,
      input: [
        { type: 'text', text: OCR_INSTRUCTIONS },
        { type: 'image', data: buffer.toString('base64'), mime_type: mimeType },
      ],
      generation_config: { thinking_level: 'low' },
    },
    { signal },
  );
  const html = compactLines(stripFences(outputText(interaction)));
  return html === 'NO_TEXT' ? '' : html;
}

/** Turns recorded speech into text. */
export async function speechToText(buffer, mimeType, { signal } = {}) {
  const interaction = await createInteraction(
    {
      model: env.AI_MODEL,
      input: [
        { type: 'text', text: TRANSCRIBE_INSTRUCTIONS },
        { type: 'audio', data: buffer.toString('base64'), mime_type: mimeType },
      ],
      generation_config: { thinking_level: 'low' },
    },
    { signal },
  );
  return outputText(interaction);
}
