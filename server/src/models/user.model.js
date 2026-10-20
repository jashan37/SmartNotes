import bcrypt from 'bcrypt';
import mongoose from 'mongoose';

const BCRYPT_ROUNDS = 12;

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

export const User = mongoose.model('User', userSchema);
