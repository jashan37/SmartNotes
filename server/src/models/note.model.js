import mongoose from 'mongoose';
import { extractText } from '../utils/noteText.js';

// A new note starts with an empty Title line, the same as Apple Notes.
const emptyDocument = () => ({
  type: 'doc',
  content: [{ type: 'heading', attrs: { level: 1 } }],
});

const noteSchema = new mongoose.Schema(
  {
    // The rich-text document exactly as the editor (TipTap) produces it, stored as JSON.
    content: {
      type: mongoose.Schema.Types.Mixed,
      default: emptyDocument,
    },
    // Derived from `content` on every save; used for listing and searching notes.
    title: { type: String, default: '', maxlength: 200 },
    plainText: { type: String, default: '' },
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
  }
});

// Notes are always listed newest first.
noteSchema.index({ updatedAt: -1 });

export const Note = mongoose.model('Note', noteSchema);
