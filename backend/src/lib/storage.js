import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from './http.js';
import { detectImageType, isStorageKey } from './images.js';

// shortcut: files live on local disk, so every app instance must share STORAGE_DIR; move this module to object storage (S3-compatible, private bucket) when running more than one server.
// shortcut: images are stored as uploaded, EXIF metadata included; add re-encoding (e.g. sharp) before real student photos go public.

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 20 },
});

const filePath = (visibility, key) => {
  if (!isStorageKey(key)) throw new Error(`kunci file tidak valid: ${key}`);
  return path.join(config.storageDir, visibility, key);
};

export async function saveImage(file, visibility, field) {
  const type = file && detectImageType(file.buffer);
  if (!type) throw new HttpError(400, 'Periksa kembali isian yang ditandai', { [field]: 'File harus berupa gambar JPG, PNG, atau WebP' });
  const key = `${crypto.randomUUID()}.${type}`;
  await fs.mkdir(path.join(config.storageDir, visibility), { recursive: true });
  await fs.writeFile(filePath(visibility, key), file.buffer, { flag: 'wx' });
  return key;
}

export async function removeFile(visibility, key) {
  if (key) await fs.rm(filePath(visibility, key), { force: true });
}

export const privateFilePath = (key) => filePath('private', key);
export const publicDir = () => path.join(config.storageDir, 'public');
