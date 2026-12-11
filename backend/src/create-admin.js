// Creates the first Super Admin. Usage:
//   PowerShell: $env:ADMIN_PASSWORD="password-panjang-anda"; npm run admin:create -- admin@sekolah.sch.id "Nama Admin"
import { pool, tx } from './db.js';
import { hashPassword } from './lib/security.js';

const [email, ...nameParts] = process.argv.slice(2);
const name = nameParts.join(' ').trim();
const password = process.env.ADMIN_PASSWORD ?? '';

if (!email?.includes('@') || !name || password.length < 12) {
  console.error('Pemakaian: set ADMIN_PASSWORD (minimal 12 karakter), lalu npm run admin:create -- <email> "<nama>"');
  process.exit(1);
}

const hash = await hashPassword(password);
await tx(async (c) => {
  const { rows: [u] } = await c.query('INSERT INTO users (email, display_name, password_hash) VALUES ($1, $2, $3) RETURNING id', [email.toLowerCase(), name, hash]);
  await c.query(`INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = 'SUPER_ADMIN'`, [u.id]);
});
console.log(`Super Admin ${email} dibuat.`);
await pool.end();
