import { Router } from 'express';
import { copySharedNote, getSharedNote } from '../controllers/share.controller.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { shareTokenParams } from '../validators/note.validator.js';

// Shared copies: /api/shares/:token
const router = Router();

router.get('/:token', validate({ params: shareTokenParams }), optionalAuth, getSharedNote);
router.post('/:token/copy', validate({ params: shareTokenParams }), requireAuth, copySharedNote);

export default router;
