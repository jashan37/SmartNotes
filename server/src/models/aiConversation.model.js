import mongoose from 'mongoose';

// The AI chat attached to a note.
const aiConversationSchema = new mongoose.Schema(
  {
    note: { type: mongoose.Schema.Types.ObjectId, ref: 'Note', required: true, index: true },
    // Gemini stores the conversation itself; we keep the id of the last finished
    // interaction and continue from it (Interactions API `previous_interaction_id`).
    lastInteractionId: { type: String, default: null },
    // Simplified history for the chat panel: messages, searches, pages read, note edits.
    transcript: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  {
    timestamps: true,
    minimize: false,
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (_doc, ret) => {
        delete ret._id;
        delete ret.lastInteractionId; // internal: the browser only needs the transcript
        return ret;
      },
    },
  },
);

export const AiConversation = mongoose.model('AiConversation', aiConversationSchema);
