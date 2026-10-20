import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const SESSION_COOKIE = 'sn_session';

const maxAgeMs = () => env.SESSION_DAYS * 24 * 60 * 60 * 1000;

// The session is a signed JWT holding only the user's id.
export function createSessionToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.JWT_SECRET, { expiresIn: `${env.SESSION_DAYS}d` });
}

// Resolves with the user id, or null if the token is missing, forged or expired.
export function readSessionToken(token) {
  if (!token) return null;
  try {
    return jwt.verify(token, env.JWT_SECRET).sub ?? null;
  } catch {
    return null;
  }
}

// httpOnly: page scripts can't read it, so an XSS bug can't steal the session.
// SameSite=Lax: other websites can't make the browser send it with their POST requests.
// Secure in production: only sent over HTTPS.
export function setSessionCookie(res, userId) {
  res.cookie(SESSION_COOKIE, createSessionToken(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProduction,
    maxAge: maxAgeMs(),
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', secure: env.isProduction, path: '/' });
}
