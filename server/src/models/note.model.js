import mongoose from 'mongoose';
import { extractText, uploadIdsIn } from '../utils/noteText.js';

// A new note starts with an empty Title line, the same as Apple Notes.
const emptyDocument = () => ({
  type: 'doc',
  content: [{ type: 'heading', attrs: { level: 1 } }],
});

const noteSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    pinned: { type: Boolean, default: false },
    tags: { type: [String], default: [] },
    // The rich-text document exactly as the editor (TipTap) produces it, stored as JSON.
    content: {
      type: mongoose.Schema.Types.Mixed,
      default: emptyDocument,
    },
    // Derived from `content` on every save; used for listing and searching notes.
    title: { type: String, default: '', maxlength: 200 },
    plainText: { type: String, default: '' },
    // Uploaded images the note shows (derived from `content`); the first one is the list thumbnail.
    fileIds: { type: [String], default: [] },
  },
  {
    timestamps: true, // adds createdAt and updatedAt
    minimize: false, // keep empty objects inside the document JSON
    toJSON: {
      virtuals: true, // exposes `id`
      versionKey: false,
      transform: (_doc, ret) => {
        delete ret._id;
        return ret;
      },
    },
  },
);

// Keep title and plainText in sync with the rich-text content.
noteSchema.pre('save', function syncDerivedText() {
  if (this.isNew || this.isModified('content')) {
    const { title, plainText } = extractText(this.content);
    this.title = title;
    this.plainText = plainText;
    this.fileIds = uploadIdsIn(this.content);
  }
});

// Each user's notes are listed pinned first, then newest first.
noteSchema.index({ owner: 1, pinned: -1, updatedAt: -1 });
noteSchema.index({ owner: 1, tags: 1 });
noteSchema.index({ fileIds: 1 });

export const Note = mongoose.model('Note', noteSchema);
