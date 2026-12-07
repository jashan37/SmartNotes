import { Note } from '../models/note.model.js';
import { ApiError } from '../utils/ApiError.js';
import { noteToMarkdown, noteToPlainText } from '../utils/noteExport.js';
import { writeNotePdf } from '../utils/notePdf.js';

// Uses the note's title as the file name, without characters that aren't allowed in file names.
function fileName(note, extension) {
  const name = note.title.replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 80) || 'Untitled note';
  return `${name}.${extension}`;
}

// GET /api/notes/:id/export?format=pdf|md|txt
export async function exportNote(req, res) {
  // only the owner can export a note
  const note = await Note.findOne({ _id: req.validated.params.id, owner: req.user._id });
  if (!note) throw ApiError.notFound('Note not found');

  const { format } = req.validated.query;

  if (format === 'pdf') {
    res.attachment(fileName(note, 'pdf'));
    await writeNotePdf(note, res);
    return;
  }

  if (format === 'md') {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    res.attachment(fileName(note, 'md'));
    res.type('text/markdown; charset=utf-8');
    res.send(noteToMarkdown(note.content, baseUrl));
    return;
  }

  res.attachment(fileName(note, 'txt'));
  res.type('text/plain; charset=utf-8');
  res.send(noteToPlainText(note.content));
}
