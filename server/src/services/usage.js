import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';

// ---------- AI requests: a daily and a monthly allowance per user (UTC calendar) ----------

function currentPeriods(now = new Date()) {
  const day = now.toISOString().slice(0, 10); // 2026-10-20
  return { day, month: day.slice(0, 7) }; // 2026-10
}

// The counters reset by themselves: a count only applies while its day/month is current.
const countFor = (field, value, count) => ({ $cond: [{ $eq: [`$aiUsage.${field}`, value] }, `$aiUsage.${count}`, 0] });

export function aiUsageOf(user, now = new Date()) {
  const { day, month } = currentPeriods(now);
  const usage = user.aiUsage ?? {};
  const tomorrow = new Date(`${day}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return {
    today: usage.day === day ? usage.dayCount : 0,
    dailyLimit: env.AI_DAILY_LIMIT,
    thisMonth: usage.month === month ? usage.monthCount : 0,
    monthlyLimit: env.AI_MONTHLY_LIMIT,
    resetsAt: tomorrow.toISOString(),
  };
}

/**
 * Uses one AI request from the user's allowance, or throws 429 if the daily or monthly limit is reached.
 * Check and increment happen in one atomic database update, so two requests sent at the same time
 * can't both squeeze past the limit.
 */
export async function reserveAiRequest(userId) {
  const { day, month } = currentPeriods();
  const updated = await User.findOneAndUpdate(
    {
      _id: userId,
      $expr: {
        $and: [
          { $lt: [countFor('day', day, 'dayCount'), env.AI_DAILY_LIMIT] },
          { $lt: [countFor('month', month, 'monthCount'), env.AI_MONTHLY_LIMIT] },
        ],
      },
    },
    [
      {
        $set: {
          'aiUsage.dayCount': { $add: [countFor('day', day, 'dayCount'), 1] },
          'aiUsage.monthCount': { $add: [countFor('month', month, 'monthCount'), 1] },
        },
      },
      { $set: { 'aiUsage.day': day, 'aiUsage.month': month } },
    ],
    { new: true, updatePipeline: true },
  );

  if (!updated) {
    const user = await User.findById(userId);
    const usage = aiUsageOf(user);
    const message =
      usage.thisMonth >= usage.monthlyLimit
        ? `You've used all ${usage.monthlyLimit} AI requests for this month. Your allowance renews on the 1st.`
        : `You've used all ${usage.dailyLimit} AI requests for today. Your allowance renews at midnight UTC.`;
    throw new ApiError(429, message, { code: 'AI_LIMIT', usage });
  }
  return aiUsageOf(updated);
}

// Gives a request back when it failed on our side (the AI service was down, a bug…).
export async function refundAiRequest(userId) {
  const { day, month } = currentPeriods();
  await User.updateOne(
    { _id: userId, 'aiUsage.day': day, 'aiUsage.month': month, 'aiUsage.dayCount': { $gt: 0 } },
    { $inc: { 'aiUsage.dayCount': -1, 'aiUsage.monthCount': -1 } },
  );
}

// ---------- Storage: total size of a user's uploaded files ----------

export async function storageUsedBy(userId) {
  const [result] = await mongoose.connection.db
    .collection('uploads.files')
    .aggregate([
      { $match: { 'metadata.owner': new mongoose.Types.ObjectId(String(userId)) } },
      { $group: { _id: null, bytes: { $sum: '$length' } } },
    ])
    .toArray();
  return result?.bytes ?? 0;
}

export async function storageUsageOf(userId) {
  return { used: await storageUsedBy(userId), limit: env.storageLimitBytes };
}

const megabytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

// Throws 413 if adding `bytes` would go over the user's storage allowance.
export async function assertStorageAvailable(userId, bytes) {
  const used = await storageUsedBy(userId);
  if (used + bytes > env.storageLimitBytes) {
    throw new ApiError(
      413,
      `Not enough storage: you're using ${megabytes(used)} of ${megabytes(env.storageLimitBytes)}. Delete notes with photos to free up space.`,
      { code: 'STORAGE_LIMIT' },
    );
  }
}
