import { fileUrl, findFile, openFileStream, saveFile } from '../services/fileStorage.js';
import { ApiError } from '../utils/ApiError.js';
import { DISPLAYABLE_IMAGE_TYPES, detectImageType } from '../utils/fileType.js';

// POST /api/uploads  (multipart, field "image")
export async function uploadImageFile(req, res) {
  const type = detectImageType(req.file.buffer);
  if (!DISPLAYABLE_IMAGE_TYPES.has(type)) {
    throw ApiError.badRequest('Only PNG, JPEG, GIF and WebP images can be added to a note.');
  }

  const id = await saveFile(req.file.buffer, {
    filename: req.file.originalname || 'image',
    contentType: type,
    metadata: { source: 'upload' },
  });

  res.status(201).location(fileUrl(id)).json({
    success: true,
    data: { id, url: fileUrl(id), contentType: type, size: req.file.size },
  });
}

// GET /api/uploads/:id
export async function getUploadedFile(req, res) {
  const { id } = req.validated.params;
  const file = await findFile(id);
  if (!file) throw ApiError.notFound('File not found');

  res.set({
    'Content-Type': file.metadata?.contentType ?? 'application/octet-stream',
    'Content-Length': String(file.length),
    // Files never change once uploaded, so browsers may cache them for a year.
    'Cache-Control': 'public, max-age=31536000, immutable',
  });

  const stream = openFileStream(id);
  stream.once('error', (err) => {
    if (!res.headersSent) res.status(500);
    res.destroy(err);
  });
  stream.pipe(res);
}
