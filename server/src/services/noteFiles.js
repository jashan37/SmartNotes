import mongoose from 'mongoose';
import { Note } from '../models/note.model.js';
import { Share } from '../models/share.model.js';
import { replaceUploadIds } from '../utils/noteText.js';
import { assertStorageAvailable } from './usage.js';
import { deleteFile, findFile, readFile, saveFile } from './fileStorage.js';

/**
 * Deletes images that are no longer used by any note or shared copy.
 * Called after a note is deleted, so its photos stop counting against the owner's storage.
 */
export async function deleteUnusedFiles(ownerId, fileIds) {
  for (const id of fileIds) {
    const [inNote, inShare] = await Promise.all([Note.exists({ fileIds: id }), Share.exists({ fileIds: id })]);
    if (inNote || inShare) continue;
    const file = await findFile(id);
    if (file && String(file.metadata?.owner) === String(ownerId)) await deleteFile(id);
  }
}

/**
 * Copies the images of a shared note into the new owner's storage and returns the document
 * pointing at the copies. Throws 413 if they don't fit in the new owner's storage allowance.
 */
export async function copyFilesForUser(content, fileIds, newOwnerId) {
  const files = (await Promise.all(fileIds.map((id) => findFile(id)))).filter(Boolean);
  await assertStorageAvailable(newOwnerId, files.reduce((sum, file) => sum + file.length, 0));

  const idMap = new Map();
  for (const file of files) {
    const buffer = await readFile(String(file._id));
    const newId = await saveFile(buffer, {
      filename: file.filename,
      contentType: file.metadata?.contentType,
      metadata: { ...file.metadata, owner: new mongoose.Types.ObjectId(String(newOwnerId)), copiedFrom: String(file._id) },
    });
    idMap.set(String(file._id), newId);
  }
  return replaceUploadIds(content, idMap);
}
