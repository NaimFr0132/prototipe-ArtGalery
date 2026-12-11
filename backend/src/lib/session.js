import { config } from '../config.js';
import { q } from '../db.js';
import { audit } from './audit.js';
import { HttpError } from './http.js';
import { permissionsFor, sha256 } from './security.js';

export const SESSION_COOKIE = 'rk_sid';
const IDLE_MINUTES = 120;
const ABSOLUTE_HOURS = 12;
const SESSION_ALIVE = `s.last_seen_at > now() - interval '${IDLE_MINUTES} minutes' AND s.created_at > now() - interval '${ABSOLUTE_HOURS} hours'`;

export const cookieOptions = {
  httpOnly: true,
  secure: config.production,
  sameSite: 'strict',
  path: '/api/admin',
  maxAge: ABSOLUTE_HOURS * 3600_000,
};

function readCookie(header = '', name) {
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

const USER_FIELDS = `u.id, u.email, u.display_name,
  ARRAY(SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id ORDER BY r.code) AS roles`;

const toUser = (u) => ({ id: u.id, email: u.email, displayName: u.display_name, roles: u.roles, permissions: permissionsFor(u.roles) });

export async function loadUser(req, res, next) {
  const token = readCookie(req.headers.cookie, SESSION_COOKIE);
  if (!token) return next();
  const { rows: [u] } = await q(
    `UPDATE sessions s SET last_seen_at = now() FROM users u
     WHERE s.token_hash = $1 AND u.id = s.user_id AND u.is_active AND ${SESSION_ALIVE}
     RETURNING ${USER_FIELDS}, s.token_hash`,
    [sha256(token)],
  );
  if (u) {
    req.user = toUser(u);
    req.sessionHash = u.token_hash;
  }
  next();
}

export async function getUserView(id) {
  const { rows: [u] } = await q(`SELECT ${USER_FIELDS} FROM users u WHERE u.id = $1`, [id]);
  return toUser(u);
}

export async function startSession(userId, token) {
  await q(`DELETE FROM sessions s WHERE s.user_id = $1 AND NOT (${SESSION_ALIVE})`, [userId]);
  await q('INSERT INTO sessions (token_hash, user_id) VALUES ($1, $2)', [sha256(token), userId]);
}

export function requireUser(req, res, next) {
  if (!req.user) throw new HttpError(401, 'Sesi berakhir. Silakan masuk kembali.');
  next();
}

export const requirePerm = (permission) => async (req, res, next) => {
  if (!req.user) throw new HttpError(401, 'Sesi berakhir. Silakan masuk kembali.');
  if (!req.user.permissions.includes(permission)) {
    await audit(req, 'access.denied', 'permission', permission, 'DENIED');
    throw new HttpError(403, 'Akun Anda tidak memiliki izin untuk tindakan ini.');
  }
  next();
};
