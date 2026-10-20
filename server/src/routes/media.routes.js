import { Router } from 'express';
import { scanHandwriting, transcribeSpeech } from '../controllers/media.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { uploadAudio, uploadImage } from '../middleware/upload.js';

// AI features that work on a single upload: /api/ai/...
const router = Router();

router.use(requireAuth);

router.post('/ocr', aiLimiter, uploadImage, scanHandwriting);
router.post('/transcribe', aiLimiter, uploadAudio, transcribeSpeech);

export default router;
