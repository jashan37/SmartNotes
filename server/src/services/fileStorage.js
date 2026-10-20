import mongoose from 'mongoose';

// Uploaded files live in MongoDB GridFS (the "uploads" bucket), so they are stored and backed up
// together with the notes and work the same on a laptop, in Docker or on a cloud host.

let bucket = null;
function getBucket() {
  bucket ??= new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });
  return bucket;
}

// Stores a file and resolves with its id (as a string).
export function saveFile(buffer, { filename, contentType, metadata = {} }) {
  return new Promise((resolve, reject) => {
    const upload = getBucket().openUploadStream(filename, { metadata: { ...metadata, contentType } });
    upload.once('error', reject);
    upload.once('finish', () => resolve(upload.id.toString()));
    upload.end(buffer);
  });
}

export async function findFile(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const [file] = await getBucket().find({ _id: new mongoose.Types.ObjectId(id) }).limit(1).toArray();
  return file ?? null;
}

export function openFileStream(id) {
  return getBucket().openDownloadStream(new mongoose.Types.ObjectId(id));
}

export async function readFile(id) {
  const chunks = [];
  for await (const chunk of openFileStream(id)) chunks.push(chunk);
  return Buffer.concat(chunks);
}

export const fileUrl = (id) => `/api/uploads/${id}`;
