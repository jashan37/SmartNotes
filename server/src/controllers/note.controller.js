import { AiConversation } from '../models/aiConversation.model.js';
import { Note } from '../models/note.model.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex, snippetOf } from '../utils/noteText.js';

// Lightweight shape for lists: no full document, just what a note list row needs.
function toSummary(note) {
  return {
    id: note.id,
    title: note.title,
    snippet: snippetOf(note.plainText, note.title),
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

async function findNoteOr404(id) {
  const note = await Note.findById(id);
  if (!note) throw ApiError.notFound('Note not found');
  return note;
}

// GET /api/notes?q=&page=&limit=
export async function listNotes(req, res) {
  const { q, page, limit } = req.validated.query;

  const filter = {};
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: pattern }, { plainText: pattern }];
  }

  const [notes, total] = await Promise.all([
    Note.find(filter)
      .select('title plainText createdAt updatedAt')
      .sort({ updatedAt: -1 })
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

// GET /api/notes/:id
export async function getNote(req, res) {
  const note = await findNoteOr404(req.validated.params.id);
  res.json({ success: true, data: note });
}

// POST /api/notes
export async function createNote(req, res) {
  const { content } = req.validated.body;
  const note = await Note.create(content ? { content } : {});

  res.status(201).location(`/api/notes/${note.id}`).json({ success: true, data: note });
}

// PATCH /api/notes/:id
export async function updateNote(req, res) {
  const note = await findNoteOr404(req.validated.params.id);
  note.content = req.validated.body.content;
  await note.save();

  res.json({ success: true, data: note });
}

// DELETE /api/notes/:id
export async function deleteNote(req, res) {
  const note = await Note.findByIdAndDelete(req.validated.params.id);
  if (!note) throw ApiError.notFound('Note not found');
  await AiConversation.deleteMany({ note: note._id }); // its AI chat goes with it

  res.status(204).end();
}
