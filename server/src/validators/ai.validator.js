import { z } from 'zod';

export const aiMessageBody = z.strictObject({
  prompt: z.string().trim().min(1, 'Type a message for the AI').max(8000),
  // The note as the editor shows it right now (the user may have unsaved changes).
  noteHtml: z.string().max(1_000_000),
  // Text the user had selected in the note, and the top-level blocks it spans (0-based).
  selection: z
    .strictObject({
      text: z.string().trim().min(1).max(4000),
      fromBlock: z.number().int().min(0),
      toBlock: z.number().int().min(0),
    })
    .refine((value) => value.toBlock >= value.fromBlock, { message: 'toBlock must not be before fromBlock' })
    .optional(),
});
