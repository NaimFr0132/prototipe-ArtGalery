import { Router } from 'express';
import { q } from '../db.js';
import { audit } from '../lib/audit.js';
import { HttpError } from '../lib/http.js';
import { rateLimit } from '../lib/rateLimit.js';
import { hashPassword, newToken, verifyPassword } from '../lib/security.js';
import { cookieOptions, getUserView, requireUser, SESSION_COOKIE, startSession } from '../lib/session.js';
import { createValidator } from '../lib/validate.js';

export const adminAuthRouter = Router();

const loginLimit = rateLimit({ windowMs: 15 * 60_000, max: 10 });
// Verifying against a dummy hash keeps response time the same whether or not the email exists.
const DUMMY_HASH = await hashPassword(crypto.randomUUID());

adminAuthRouter.post('/auth/login', loginLimit, async (req, res) => {
  const v = createValidator(req.body);
  const email = v.email('email', 'Email');
  const password = v.text('password', 'Password', { max: 200 });
  v.done();

  const { rows: [u] } = await q('SELECT id, password_hash, is_active FROM users WHERE email = $1', [email]);
  const valid = await verifyPassword(password, u?.password_hash ?? DUMMY_HASH);
  if (!u || !valid || !u.is_active) {
    await audit(req, 'auth.login', 'user', u?.id, 'FAILED');
    throw new HttpError(401, 'Email atau password salah.');
  }

  const token = newToken(); // a fresh token on every login, never reused
  await startSession(u.id, token);
  res.cookie(SESSION_COOKIE, token, cookieOptions);
  req.user = { id: u.id };
  await audit(req, 'auth.login', 'user', u.id);
  res.json(await getUserView(u.id));
});

adminAuthRouter.post('/auth/logout', async (req, res) => {
  if (req.sessionHash) {
    await q('DELETE FROM sessions WHERE token_hash = $1', [req.sessionHash]);
    await audit(req, 'auth.logout', 'user', req.user.id);
  }
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions, maxAge: undefined });
  res.status(204).end();
});

adminAuthRouter.get('/auth/me', requireUser, (req, res) => res.json(req.user));
