import bcrypt from 'bcrypt';
import mongoose from 'mongoose';

// bcrypt work factor: each +1 doubles the time. 10 keeps sign-in quick on a small free server
// while staying within OWASP's guidance; hashes made with another factor are upgraded at sign-in.
const BCRYPT_ROUNDS = 10;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    // Only the bcrypt hash is stored, never the password. Not returned by queries unless asked for.
    passwordHash: { type: String, required: true, select: false },
    // AI requests counted per UTC day and month (see services/usage.js).
    aiUsage: {
      day: { type: String, default: '' }, // "2026-10-20"
      dayCount: { type: Number, default: 0 },
      month: { type: String, default: '' }, // "2026-10"
      monthCount: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (_doc, ret) => {
        delete ret._id;
        delete ret.passwordHash;
        delete ret.aiUsage; // exposed through /api/auth/me as computed usage instead
        return ret;
      },
    },
  },
);

userSchema.statics.hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);

userSchema.methods.checkPassword = function checkPassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};

// True when the stored hash was made with a different work factor.
userSchema.methods.needsRehash = function needsRehash() {
  return bcrypt.getRounds(this.passwordHash) !== BCRYPT_ROUNDS;
};

export const User = mongoose.model('User', userSchema);
