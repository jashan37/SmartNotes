import mongoose from 'mongoose';

// The AI chat attached to a note.
const aiConversationSchema = new mongoose.Schema(
  {
    note: { type: mongoose.Schema.Types.ObjectId, ref: 'Note', required: true, index: true },
    // Full history in Claude API format (including tool calls), sent back on every turn.
    // Stored exactly as received: the API checks that earlier turns are unchanged.
    messages: { type: [mongoose.Schema.Types.Mixed], default: [] },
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
        delete ret.messages; // internal: the browser only needs the transcript
        return ret;
      },
    },
  },
);

export const AiConversation = mongoose.model('AiConversation', aiConversationSchema);
