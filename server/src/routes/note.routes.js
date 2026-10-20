import { Router } from 'express';
import {
  createNote,
  deleteNote,
  getNote,
  listNotes,
  updateNote,
} from '../controllers/note.controller.js';
import { validate } from '../middleware/validate.js';
import aiRoutes from './ai.routes.js';
import {
  createNoteBody,
  listNotesQuery,
  noteIdParams,
  updateNoteBody,
} from '../validators/note.validator.js';

const router = Router();

router
  .route('/')
  .get(validate({ query: listNotesQuery }), listNotes)
  .post(validate({ body: createNoteBody }), createNote);

router
  .route('/:id')
  .all(validate({ params: noteIdParams }))
  .get(getNote)
  .patch(validate({ body: updateNoteBody }), updateNote)
  .delete(deleteNote);

// The AI assistant for a note: /api/notes/:id/ai
router.use('/:id/ai', validate({ params: noteIdParams }), aiRoutes);

export default router;
