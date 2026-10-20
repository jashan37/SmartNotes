import mongoose from 'mongoose';

// A shared copy of a note: a snapshot anyone with the link can read and save to their own notes.
// Later edits to the original are not shared until the owner updates the link.
const shareSchema = new mongoose.Schema(
  {
    token: { type: String, required: true, unique: true }, // the secret part of the link
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: mongoose.Schema.Types.ObjectId, ref: 'Note', required: true, unique: true }, // one link per note
    title: { type: String, default: '' },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
    fileIds: { type: [String], default: [] }, // images in the snapshot, readable through the link
  },
  { timestamps: true, minimize: false },
);

shareSchema.index({ fileIds: 1 });

export const Share = mongoose.model('Share', shareSchema);
