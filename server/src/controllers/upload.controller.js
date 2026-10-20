import { Share } from '../models/share.model.js';
import { fileUrl, findFile, openFileStream, saveFile } from '../services/fileStorage.js';
import { assertStorageAvailable } from '../services/usage.js';
import { ApiError } from '../utils/ApiError.js';
import { DISPLAYABLE_IMAGE_TYPES, detectImageType } from '../utils/fileType.js';

// POST /api/uploads  (multipart, field "image")
export async function uploadImageFile(req, res) {
  const type = detectImageType(req.file.buffer);
  if (!DISPLAYABLE_IMAGE_TYPES.has(type)) {
    throw ApiError.badRequest('Only PNG, JPEG, GIF and WebP images can be added to a note.');
  }

  await assertStorageAvailable(req.user._id, req.file.size);
  const id = await saveFile(req.file.buffer, {
    filename: req.file.originalname || 'image',
    contentType: type,
    metadata: { source: 'upload', owner: req.user._id },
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

  // Visible to its owner, and to anyone with the link of a shared copy that shows it.
  // Everyone else gets "not found", which doesn't even reveal that the file exists.
  const isOwner = Boolean(req.user && file && String(file.metadata?.owner) === String(req.user._id));
  if (!file || (!isOwner && !(await Share.exists({ fileIds: id })))) throw ApiError.notFound('File not found');

  res.set({
    'Content-Type': file.metadata?.contentType ?? 'application/octet-stream',
    'Content-Length': String(file.length),
    // Files never change once uploaded, so the browser may keep them for a year
    // ("private": shared caches such as CDNs must not store them).
    'Cache-Control': 'private, max-age=31536000, immutable',
  });

  const stream = openFileStream(id);
  stream.once('error', (err) => {
    if (!res.headersSent) res.status(500);
    res.destroy(err);
  });
  stream.pipe(res);
}
