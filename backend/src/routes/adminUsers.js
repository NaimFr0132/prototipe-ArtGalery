import { Router } from 'express';
import { q, tx } from '../db.js';
import { audit } from '../lib/audit.js';
import { HttpError, notFound } from '../lib/http.js';
import { hashPassword, ROLE_CODES } from '../lib/security.js';
import { requirePerm } from '../lib/session.js';
import { createValidator, isUuid } from '../lib/validate.js';

export const adminUsersRouter = Router();
adminUsersRouter.use('/users', requirePerm('users.manage'));

adminUsersRouter.get('/users', async (req, res) => {
  const { rows } = await q(`SELECT u.id, u.email, u.display_name, u.is_active, u.created_at,
      ARRAY(SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id ORDER BY r.code) AS roles
    FROM users u ORDER BY u.display_name`);
  res.json(rows);
});

function readRoles(body, v) {
  const roles = Array.isArray(body?.roles) ? [...new Set(body.roles)] : [];
  if (!roles.length || roles.some((r) => !ROLE_CODES.includes(r))) v.fail('roles', 'Pilih minimal satu peran');
  return roles;
}

async function setRoles(c, userId, roles) {
  await c.query('DELETE FROM user_roles WHERE user_id = $1', [userId]);
  await c.query('INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = ANY($2::text[])', [userId, roles]);
}

adminUsersRouter.post('/users', async (req, res) => {
  const v = createValidator(req.body);
  const email = v.email('email', 'Email');
  const name = v.text('displayName', 'Nama', { max: 80 });
  const password = v.text('password', 'Password awal', { min: 12, max: 200 });
  const roles = readRoles(req.body, v);
  v.done();
  const hash = await hashPassword(password);
  const user = await tx(async (c) => {
    const { rows: [u] } = await c.query('INSERT INTO users (email, display_name, password_hash) VALUES ($1, $2, $3) RETURNING id, email, display_name, is_active', [email, name, hash]);
    await setRoles(c, u.id, roles);
    await audit(req, 'user.create', 'user', u.id, 'SUCCESS', c);
    return { ...u, roles };
  });
  res.status(201).json(user);
});

// Any role or status change ends that user's sessions, so new privileges apply at next login.
adminUsersRouter.patch('/users/:id', async (req, res) => {
  if (!isUuid(req.params.id)) throw notFound('Akun');
  const v = createValidator(req.body);
  const roles = readRoles(req.body, v);
  const isActive = v.bool('isActive');
  v.done();
  if (req.params.id === req.user.id && (!isActive || !roles.includes('SUPER_ADMIN'))) {
    throw new HttpError(409, 'Anda tidak dapat menonaktifkan atau menurunkan peran akun sendiri.');
  }
  await tx(async (c) => {
    await c.query('LOCK TABLE user_roles IN SHARE ROW EXCLUSIVE MODE');
    const { rowCount } = await c.query('UPDATE users SET is_active = $2 WHERE id = $1', [req.params.id, isActive]);
    if (!rowCount) throw notFound('Akun');
    await setRoles(c, req.params.id, roles);
    const { rows: [{ n }] } = await c.query(`SELECT count(*)::int AS n FROM users u JOIN user_roles ur ON ur.user_id = u.id
      JOIN roles r ON r.id = ur.role_id WHERE r.code = 'SUPER_ADMIN' AND u.is_active`);
    if (n === 0) throw new HttpError(409, 'Harus ada minimal satu Super Admin aktif.');
    await c.query('DELETE FROM sessions WHERE user_id = $1', [req.params.id]);
    await audit(req, 'user.update', 'user', req.params.id, 'SUCCESS', c);
  });
  res.status(204).end();
});
