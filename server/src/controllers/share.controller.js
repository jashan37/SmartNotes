import { Note } from '../models/note.model.js';
import { Share } from '../models/share.model.js';
import { User } from '../models/user.model.js';
import { copyFilesForUser } from '../services/noteFiles.js';
import { ApiError } from '../utils/ApiError.js';

async function findShare(token) {
  const share = await Share.findOne({ token });
  if (!share) throw ApiError.notFound('This shared note no longer exists.');
  return share;
}

// GET /api/shares/:token  (public: anyone with the link can read the copy)
export async function getSharedNote(req, res) {
  const share = await findShare(req.validated.params.token);
  const owner = await User.findById(share.owner).select('name');

  res.json({
    success: true,
    data: {
      title: share.title,
      content: share.content,
      sharedBy: owner?.name?.split(' ')[0] ?? 'Someone', // first name only
      updatedAt: share.updatedAt,
      isOwner: Boolean(req.user && String(req.user._id) === String(share.owner)),
    },
  });
}

// POST /api/shares/:token/copy  (signed in: saves the copy, with its photos, into your notes)
export async function copySharedNote(req, res) {
  const share = await findShare(req.validated.params.token);
  const content = await copyFilesForUser(share.content, share.fileIds, req.user._id);
  const note = await Note.create({ owner: req.user._id, content });

  res.status(201).json({ success: true, data: { id: note.id } });
}
