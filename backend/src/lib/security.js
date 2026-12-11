import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

// scrypt is a memory-hard adaptive hash built into Node; parameters are stored with the hash so they can be raised later.
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64, SCRYPT);
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password, stored) {
  const [alg, N, r, p, salt, key] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, { N: +N, r: +r, p: +p, maxmem: SCRYPT.maxmem });
  return crypto.timingSafeEqual(actual, expected);
}

export const newToken = () => crypto.randomBytes(32).toString('base64url');
export const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Permission names follow security.md section 4.
export const ROLE_PERMISSIONS = {
  SUPER_ADMIN: ['content.read', 'content.manage', 'catalog.manage', 'orders.read', 'orders.manage', 'payments.review', 'receipts.read', 'users.manage'],
  CONTENT_ADMIN: ['content.read', 'content.manage', 'catalog.manage'],
  ORDER_ADMIN: ['content.read', 'orders.read', 'orders.manage', 'payments.review', 'receipts.read'],
};
export const ROLE_CODES = Object.keys(ROLE_PERMISSIONS);
export const permissionsFor = (roles) => [...new Set(roles.flatMap((r) => ROLE_PERMISSIONS[r] ?? []))];
