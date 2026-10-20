import { z } from 'zod';

export const aiMessageBody = z.strictObject({
  prompt: z.string().trim().min(1, 'Type a message for the AI').max(8000),
  // The note as the editor shows it right now (the user may have unsaved changes).
  noteHtml: z.string().max(1_000_000),
});
