import { z } from 'zod';

// A TipTap document: { type: 'doc', content: [ ...block nodes ] }.
// The editor's schema decides which node types are valid, so here we only check the outer shape.
const editorDocument = z.looseObject({
  type: z.literal('doc', { error: 'content must be an editor document (type "doc")' }),
  content: z.array(z.looseObject({ type: z.string() })).max(10_000).optional(),
});

const tagName = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Tag cannot be empty')
  .max(24, 'Tag must be 24 characters or fewer');

const tagsList = z
  .array(tagName)
  .max(10, 'A note can have at most 10 tags')
  .transform((tags) => [...new Set(tags)]);

export const noteIdParams = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid note id'),
});

export const listNotesQuery = z.object({
  q: z.string().trim().max(100).optional(),
  tag: z.string().trim().toLowerCase().max(24).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Express 5 leaves req.body undefined when nothing is sent, hence the default.
export const createNoteBody = z
  .strictObject({ content: editorDocument.optional(), tags: tagsList.optional() })
  .default({});

// Edit the content, pin/unpin, tags, or any combination.
export const updateNoteBody = z
  .strictObject({
    content: editorDocument.optional(),
    pinned: z.boolean().optional(),
    tags: tagsList.optional(),
  })
  .refine(
    (body) => body.content !== undefined || body.pinned !== undefined || body.tags !== undefined,
    'Send content, pinned or tags',
  );

// Download a note as a file: ?format=pdf, ?format=md or ?format=txt
export const exportNoteQuery = z.object({
  format: z.enum(['pdf', 'md', 'txt'], { error: 'format must be pdf, md or txt' }),
});

export const shareTokenParams = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, 'Invalid share link'),
});
