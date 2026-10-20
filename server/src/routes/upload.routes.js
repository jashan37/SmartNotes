import { Router } from 'express';
import { z } from 'zod';
import { getUploadedFile, uploadImageFile } from '../controllers/upload.controller.js';
import { uploadImage } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const fileIdParams = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid file id') });

router.post('/', uploadImage, uploadImageFile);
router.get('/:id', validate({ params: fileIdParams }), getUploadedFile);

export default router;
