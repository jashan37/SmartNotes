import bcrypt from 'bcrypt';
import { User } from '../models/user.model.js';
import { aiUsageOf, storageUsageOf } from '../services/usage.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import { clearSessionCookie, setSessionCookie } from '../utils/session.js';

// Compared against when an email isn't registered, so a wrong email takes as long as a wrong
// password and response times don't reveal which accounts exist.
let dummyHash = null;
const getDummyHash = () => (dummyHash ??= User.hashPassword('not-a-real-password'));

const WRONG_LOGIN = 'Email or password is incorrect.';

async function accountData(user) {
  return {
    user,
    usage: { ai: aiUsageOf(user), storage: await storageUsageOf(user._id) },
  };
}

// POST /api/auth/register
export async function register(req, res) {
  const { name, email, password } = req.validated.body;

  if (await User.exists({ email })) {
    throw new ApiError(409, 'An account with this email already exists. Try signing in.');
  }

  const user = await User.create({ name, email, passwordHash: await User.hashPassword(password) });
  setSessionCookie(res, user._id);
  res.status(201).json({ success: true, data: await accountData(user) });
}

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = req.validated.body;
  const user = await User.findOne({ email }).select('+passwordHash');

  const valid = await bcrypt.compare(password, user ? user.passwordHash : await getDummyHash());
  if (!user || !valid) throw new ApiError(401, WRONG_LOGIN);

  setSessionCookie(res, user._id);
  res.json({ success: true, data: await accountData(user) });

  // Re-hash with the current work factor after answering, so this sign-in isn't slowed down.
  if (user.needsRehash()) {
    User.hashPassword(password)
      .then((passwordHash) => User.updateOne({ _id: user._id }, { passwordHash }))
      .catch((err) => logger.warn(`Could not upgrade a password hash: ${err.message}`));
  }
}

// POST /api/auth/logout
export async function logout(req, res) {
  clearSessionCookie(res);
  res.status(204).end();
}

// GET /api/auth/me  (the signed-in user and their AI and storage usage)
export async function me(req, res) {
  res.json({ success: true, data: await accountData(req.user) });
}
