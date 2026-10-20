import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const MB = 1024 * 1024;

// Files are kept in memory only long enough to check them and pass them on
// (to GridFS or to Gemini); nothing is written to the server's disk.
function singleFile(field, maxBytes) {
  const handler = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: 1 } }).single(field);

  return (req, res, next) => {
    handler(req, res, (err) => {
      if (err?.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, `The file is too large (max ${maxBytes / MB} MB).`));
      if (err instanceof multer.MulterError) return next(ApiError.badRequest(`Upload failed: ${err.message}`));
      if (err) return next(err);
      if (!req.file) return next(ApiError.badRequest(`Attach a file in the "${field}" field.`));
      next();
    });
  };
}

export const uploadImage = singleFile('image', 10 * MB);
export const uploadAudio = singleFile('audio', 20 * MB);
