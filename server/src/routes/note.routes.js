import { Router } from 'express';
import {
  createNote,
  deleteNote,
  duplicateNote,
  getNote,
  getShare,
  listNotes,
  listTags,
  shareNote,
  unshareNote,
  updateNote,
} from '../controllers/note.controller.js';
import { exportNote } from '../controllers/export.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import aiRoutes from './ai.routes.js';
import {
  createNoteBody,
  exportNoteQuery,
  listNotesQuery,
  noteIdParams,
  updateNoteBody,
} from '../validators/note.validator.js';

const router = Router();

// Every notes route needs a signed-in user; each user only sees their own notes.
router.use(requireAuth);

router
  .route('/')
  .get(validate({ query: listNotesQuery }), listNotes)
  .post(validate({ body: createNoteBody }), createNote);

router.get('/tags', listTags);

router
  .route('/:id')
  .all(validate({ params: noteIdParams }))
  .get(getNote)
  .patch(validate({ body: updateNoteBody }), updateNote)
  .delete(deleteNote);

router.post('/:id/duplicate', validate({ params: noteIdParams }), duplicateNote);

// Share a copy: /api/notes/:id/share
router
  .route('/:id/share')
  .all(validate({ params: noteIdParams }))
  .get(getShare)
  .post(shareNote)
  .delete(unshareNote);

// Download a note as a file: /api/notes/:id/export?format=md
router.get('/:id/export', validate({ params: noteIdParams, query: exportNoteQuery }), exportNote);

// The AI assistant for a note: /api/notes/:id/ai
router.use('/:id/ai', validate({ params: noteIdParams }), aiRoutes);

export default router;
