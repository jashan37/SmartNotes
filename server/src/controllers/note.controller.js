import { randomBytes } from 'node:crypto';
import { AiConversation } from '../models/aiConversation.model.js';
import { Note } from '../models/note.model.js';
import { Share } from '../models/share.model.js';
import { deleteUnusedFiles } from '../services/noteFiles.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex, snippetOf, uploadIdsIn } from '../utils/noteText.js';

// Lightweight shape for lists: no full document, just what a note list row needs.
function toSummary(note) {
  return {
    id: note.id,
    title: note.title,
    snippet: snippetOf(note.plainText, note.title),
    pinned: note.pinned,
    tags: note.tags ?? [],
    thumbnail: note.fileIds?.[0] ? `/api/uploads/${note.fileIds[0]}` : null,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

// Every lookup includes the owner, so one user can never read or change another user's note.
async function findOwnNote(req) {
  const note = await Note.findOne({ _id: req.validated.params.id, owner: req.user._id });
  if (!note) throw ApiError.notFound('Note not found');
  return note;
}

// The link's path; the browser puts its own address in front (works behind proxies and in development).
const sharePath = (token) => `/s/${token}`;

// GET /api/notes?q=&tag=&page=&limit=
export async function listNotes(req, res) {
  const { q, tag, page, limit } = req.validated.query;

  const filter = { owner: req.user._id };
  if (tag) filter.tags = tag;
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: pattern }, { plainText: pattern }];
  }

  const [notes, total] = await Promise.all([
    Note.find(filter)
      .select('title plainText pinned tags fileIds createdAt updatedAt')
      .sort({ pinned: -1, updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Note.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: notes.map(toSummary),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

// GET /api/notes/tags
export async function listTags(req, res) {
  const rows = await Note.aggregate([
    { $match: { owner: req.user._id, tags: { $exists: true, $ne: [] } } },
    { $unwind: '$tags' },
    { $group: { _id: '$tags', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $project: { _id: 0, name: '$_id', count: 1 } },
  ]);
  res.json({ success: true, data: rows });
}

// GET /api/notes/:id
export async function getNote(req, res) {
  res.json({ success: true, data: await findOwnNote(req) });
}

// POST /api/notes
export async function createNote(req, res) {
  const { content, tags } = req.validated.body;
  const note = await Note.create({
    owner: req.user._id,
    ...(content && { content }),
    ...(tags && { tags }),
  });

  res.status(201).location(`/api/notes/${note.id}`).json({ success: true, data: note });
}

// PATCH /api/notes/:id   { content }, { pinned }, and/or { tags }
export async function updateNote(req, res) {
  const note = await findOwnNote(req);
  const { content, pinned, tags } = req.validated.body;

  if (content) note.content = content;
  if (pinned !== undefined) note.pinned = pinned;
  if (tags !== undefined) note.tags = tags;

  // Pinning and tagging aren't content edits: like Apple Notes, they don't change the note's date.
  await note.save({ timestamps: Boolean(content) });
  res.json({ success: true, data: note });
}

// Deep-clone a note's TipTap content and append " (Copy)" to the first text line if present.
function withCopyTitle(content) {
  const cloned = structuredClone(content);
  if (!Array.isArray(cloned?.content)) return cloned;
  for (const block of cloned.content) {
    if (!Array.isArray(block?.content)) continue;
    const textNodes = block.content.filter((node) => node?.type === 'text' && typeof node.text === 'string' && node.text.trim());
    if (textNodes.length > 0) {
      const last = textNodes.at(-1);
      last.text = `${last.text} (Copy)`;
      break;
    }
  }
  return cloned;
}

// POST /api/notes/:id/duplicate
export async function duplicateNote(req, res) {
  const source = await findOwnNote(req);
  const copy = await Note.create({
    owner: req.user._id,
    content: withCopyTitle(source.content),
    tags: source.tags ?? [],
    pinned: false,
  });

  res.status(201).location(`/api/notes/${copy.id}`).json({ success: true, data: copy });
}

// DELETE /api/notes/:id  (also deletes its AI chat, its shared link and photos nothing else uses)
export async function deleteNote(req, res) {
  const note = await findOwnNote(req);
  await Promise.all([note.deleteOne(), AiConversation.deleteMany({ note: note._id }), Share.deleteOne({ note: note._id })]);
  await deleteUnusedFiles(req.user._id, note.fileIds);

  res.status(204).end();
}

// ---------- Share a copy ----------

// GET /api/notes/:id/share  (the note's current shared link, if any)
export async function getShare(req, res) {
  const note = await findOwnNote(req);
  const share = await Share.findOne({ note: note._id });
  res.json({
    success: true,
    data: share ? { path: sharePath(share.token), updatedAt: share.updatedAt } : null,
  });
}

// POST /api/notes/:id/share  (creates the link, or refreshes its copy with the note as it is now)
export async function shareNote(req, res) {
  const note = await findOwnNote(req);
  const snapshot = { title: note.title, content: note.content, fileIds: uploadIdsIn(note.content) };

  let share = await Share.findOne({ note: note._id });
  if (share) {
    Object.assign(share, snapshot);
    await share.save();
  } else {
    share = await Share.create({
      ...snapshot,
      note: note._id,
      owner: req.user._id,
      token: randomBytes(18).toString('base64url'), // 144 random bits: impossible to guess
    });
  }

  res.status(201).json({ success: true, data: { path: sharePath(share.token), updatedAt: share.updatedAt } });
}

// DELETE /api/notes/:id/share  (the link stops working)
export async function unshareNote(req, res) {
  const note = await findOwnNote(req);
  const share = await Share.findOneAndDelete({ note: note._id });
  if (share) await deleteUnusedFiles(req.user._id, share.fileIds);
  res.status(204).end();
}
