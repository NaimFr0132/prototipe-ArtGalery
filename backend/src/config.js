import path from 'node:path';

const env = process.env;
// Either a full DATABASE_URL, or the standard PG* variables that the pg driver reads by itself.
if (!env.DATABASE_URL && !env.PGDATABASE) throw new Error('Koneksi database belum diisi. Salin backend/.env.example menjadi backend/.env.');
if (env.DATABASE_URL && !/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) {
  throw new Error('DATABASE_URL harus diawali postgres://. Atau hapus baris itu dan pakai PGHOST, PGUSER, PGPASSWORD, PGDATABASE.');
}

export const config = {
  port: Number(env.PORT || 4000),
  databaseUrl: env.DATABASE_URL || undefined,
  production: env.NODE_ENV === 'production',
  trustProxy: env.TRUST_PROXY === 'true',
  storageDir: path.resolve(env.STORAGE_DIR || path.join(import.meta.dirname, '..', 'storage')),
  allowedOrigins: (env.ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:4000').split(',').map((s) => s.trim()),
  site: {
    paymentChannel: env.PAYMENT_CHANNEL || '[REKENING RESMI SEKOLAH]',
    paymentAccountName: env.PAYMENT_ACCOUNT_NAME || '[NAMA PEMILIK REKENING]',
    contact: env.CONTACT_INFO || '[KONTAK RESMI TEFA DKV]',
  },
};
