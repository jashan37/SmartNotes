import { Router } from 'express';
import { clearConversation, getConversation, sendMessage } from '../controllers/ai.controller.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { aiMessageBody } from '../validators/ai.validator.js';

// Mounted at /api/notes/:id/ai; the note id has already been validated by the notes router.
const router = Router({ mergeParams: true });

router.route('/').get(getConversation).delete(clearConversation);
router.post('/messages', aiLimiter, validate({ body: aiMessageBody }), sendMessage);

export default router;
