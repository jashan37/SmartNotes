import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';
import { SESSION_COOKIE, readSessionToken } from '../utils/session.js';

// The session comes from the cookie (browser) or an "Authorization: Bearer <token>" header (Postman, scripts).
function tokenFrom(req) {
  const header = req.headers.authorization ?? '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return req.cookies?.[SESSION_COOKIE] ?? null;
}

async function userFrom(req) {
  const userId = readSessionToken(tokenFrom(req));
  return userId ? User.findById(userId) : null;
}

// Protected routes: only signed-in users get through, as req.user.
export async function requireAuth(req, res, next) {
  const user = await userFrom(req);
  if (!user) return next(new ApiError(401, 'Please sign in to continue.'));
  req.user = user;
  next();
}

// Routes that work for everyone but know who you are if you're signed in.
export async function optionalAuth(req, res, next) {
  req.user = await userFrom(req);
  next();
}
