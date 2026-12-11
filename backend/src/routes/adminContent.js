import { Router } from 'express';
import { q, tx } from '../db.js';
import { audit } from '../lib/audit.js';
import { likePattern, listResult, notFound, paging } from '../lib/http.js';
import { requirePerm } from '../lib/session.js';
import { removeFile, saveImage, upload } from '../lib/storage.js';
import { createValidator, isUuid, slugify } from '../lib/validate.js';

export const adminContentRouter = Router();

const FOCAL_POINTS = ['50% 50%', '50% 0%', '50% 100%', '0% 50%', '100% 50%'];

adminContentRouter.get('/dashboard', async (req, res) => {
  const { rows: [counts] } = await q(`SELECT
    (SELECT count(*) FROM artworks WHERE publication_status = 'PUBLISHED')::int AS published_artworks,
    (SELECT count(*) FROM catalog_items WHERE status = 'ACTIVE')::int AS active_items,
    (SELECT count(*) FROM orders WHERE order_status = 'PENDING_PAYMENT')::int AS pending_orders,
    (SELECT count(*) FROM payment_submissions WHERE status = 'SUBMITTED')::int AS submitted_payments`);
  res.json(counts);
});

async function uniqueSlug(client, table, base, excludeId = null) {
  const { rows } = await client.query(`SELECT 1 FROM ${table} WHERE slug = $1 AND id IS DISTINCT FROM $2`, [base, excludeId]);
  return rows.length ? `${base}-${crypto.randomUUID().slice(0, 4)}` : base;
}

async function categoryTypeIs(id, expected, v, field = 'categoryId') {
  if (!id) return;
  const { rows: [c] } = await q('SELECT category_type FROM categories WHERE id = $1', [id]);
  if (!c) v.fail(field, 'Kategori tidak ditemukan');
  else if (c.category_type !== expected) v.fail(field, 'Jenis kategori tidak cocok dengan item ini');
}

// ---- Categories ----
adminContentRouter.get('/categories', requirePerm('content.read'), async (req, res) => {
  const { rows } = await q('SELECT * FROM categories ORDER BY category_type, name');
  res.json(rows);
});

adminContentRouter.post('/categories', requirePerm('content.manage'), async (req, res) => {
  const v = createValidator(req.body);
  const name = v.text('name', 'Nama kategori', { max: 80 });
  const type = v.oneOf('categoryType', 'Jenis', ['ARTWORK', 'PRODUCT', 'SERVICE']);
  v.done();
  const row = await tx(async (c) => {
    const slug = await uniqueSlug(c, 'categories', slugify(name));
    const { rows: [r] } = await c.query('INSERT INTO categories (category_type, name, slug) VALUES ($1, $2, $3) RETURNING *', [type, name, slug]);
    await audit(req, 'category.create', 'category', r.id, 'SUCCESS', c);
    return r;
  });
  res.status(201).json(row);
});

// Category type is fixed after creation so existing items never end up in a mismatched category.
adminContentRouter.patch('/categories/:id', requirePerm('content.manage'), async (req, res) => {
  const v = createValidator(req.body);
  const name = v.text('name', 'Nama kategori', { max: 80 });
  const isActive = v.bool('isActive');
  v.done();
  const { rows: [r] } = await q('UPDATE categories SET name = $2, is_active = $3 WHERE id = $1 RETURNING *', [req.params.id, name, isActive]);
  if (!r) throw notFound('Kategori');
  await audit(req, 'category.update', 'category', r.id);
  res.json(r);
});

// ---- Students (credit profiles, no login) ----
adminContentRouter.get('/students', requirePerm('content.read'), async (req, res) => {
  const { rows } = await q('SELECT * FROM students ORDER BY display_name');
  res.json(rows);
});

function readStudent(body) {
  const v = createValidator(body);
  const data = [
    v.text('displayName', 'Nama tampilan', { max: 80 }),
    v.text('classLabel', 'Kelas', { required: false, max: 40 }),
    v.bool('publicationConsent'),
  ];
  v.done();
  return data;
}

adminContentRouter.post('/students', requirePerm('content.manage'), async (req, res) => {
  const { rows: [r] } = await q('INSERT INTO students (display_name, class_label, publication_consent) VALUES ($1, $2, $3) RETURNING *', readStudent(req.body));
  await audit(req, 'student.create', 'student', r.id);
  res.status(201).json(r);
});

adminContentRouter.patch('/students/:id', requirePerm('content.manage'), async (req, res) => {
  const { rows: [r] } = await q('UPDATE students SET display_name = $2, class_label = $3, publication_consent = $4 WHERE id = $1 RETURNING *', [req.params.id, ...readStudent(req.body)]);
  if (!r) throw notFound('Profil siswa');
  await audit(req, 'student.update', 'student', r.id);
  res.json(r);
});

// ---- Artworks ----
adminContentRouter.get('/artworks', requirePerm('content.read'), async (req, res) => {
  const p = paging(req.query, 50);
  const status = ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(req.query.status) ? req.query.status : null;
  const { rows } = await q(
    `SELECT a.id, a.title, a.slug, a.image_key, a.alt_text, a.focal_point, a.publication_status, a.updated_at,
       c.name AS category, s.display_name AS creator, count(*) OVER()::int AS total_count
     FROM artworks a JOIN categories c ON c.id = a.category_id LEFT JOIN students s ON s.id = a.student_id
     WHERE ($1::text IS NULL OR a.publication_status = $1) AND ($2::text IS NULL OR a.title ILIKE $2)
     ORDER BY a.updated_at DESC LIMIT $3 OFFSET $4`,
    [status, likePattern(req.query.q?.trim()), p.limit, p.offset],
  );
  res.json(listResult(rows, p));
});

adminContentRouter.get('/artworks/:id', requirePerm('content.read'), async (req, res) => {
  const { rows: [r] } = await q('SELECT * FROM artworks WHERE id = $1', [req.params.id]);
  if (!r) throw notFound('Karya');
  res.json(r);
});

async function saveArtwork(req, id) {
  const existing = id ? (await q('SELECT * FROM artworks WHERE id = $1', [id])).rows[0] : null;
  if (id && !existing) throw notFound('Karya');

  const v = createValidator(req.body);
  const d = {
    title: v.text('title', 'Judul', { max: 150 }),
    description: v.text('description', 'Deskripsi', { required: false, max: 5000 }) ?? '',
    categoryId: v.uuid('categoryId', 'Kategori'),
    studentId: v.uuid('studentId', 'Pembuat', { required: false }),
    altText: v.text('altText', 'Teks alternatif', { required: false, max: 300 }) ?? '',
    focalPoint: v.oneOf('focalPoint', 'Titik fokus', FOCAL_POINTS, { required: false }) ?? '50% 50%',
    status: v.oneOf('publicationStatus', 'Status publikasi', ['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  };
  if ((req.file || existing?.image_key) && !d.altText) v.fail('altText', 'Jelaskan isi gambar untuk pembaca layar');
  await categoryTypeIs(d.categoryId, 'ARTWORK', v);
  if (d.studentId && d.status === 'PUBLISHED') {
    const { rows: [s] } = await q('SELECT publication_consent FROM students WHERE id = $1', [d.studentId]);
    if (!s) v.fail('studentId', 'Profil siswa tidak ditemukan');
    else if (!s.publication_consent) v.fail('publicationStatus', 'Siswa belum memberi izin publikasi. Simpan sebagai draf dulu.');
  }
  v.done();

  const newKey = req.file ? await saveImage(req.file, 'public', 'image') : null;
  try {
    const row = await tx(async (c) => {
      const imageKey = newKey ?? existing?.image_key ?? null;
      let r;
      if (existing) {
        ({ rows: [r] } = await c.query(
          `UPDATE artworks SET title = $2, description = $3, category_id = $4, student_id = $5, alt_text = $6, focal_point = $7,
             publication_status = $8, image_key = $9, updated_at = now(),
             published_at = CASE WHEN $8 = 'PUBLISHED' THEN COALESCE(published_at, now()) ELSE published_at END
           WHERE id = $1 RETURNING *`,
          [id, d.title, d.description, d.categoryId, d.studentId, d.altText, d.focalPoint, d.status, imageKey],
        ));
      } else {
        const slug = await uniqueSlug(c, 'artworks', slugify(d.title));
        ({ rows: [r] } = await c.query(
          `INSERT INTO artworks (title, slug, description, category_id, student_id, alt_text, focal_point, publication_status, image_key, created_by_user_id, published_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $8 = 'PUBLISHED' THEN now() END) RETURNING *`,
          [d.title, slug, d.description, d.categoryId, d.studentId, d.altText, d.focalPoint, d.status, imageKey, req.user.id],
        ));
      }
      await audit(req, existing ? 'artwork.update' : 'artwork.create', 'artwork', r.id, 'SUCCESS', c);
      return r;
    });
    if (newKey && existing?.image_key) await removeFile('public', existing.image_key);
    return row;
  } catch (err) {
    await removeFile('public', newKey);
    throw err;
  }
}

adminContentRouter.post('/artworks', requirePerm('content.manage'), upload.single('image'), async (req, res) => {
  res.status(201).json(await saveArtwork(req, null));
});
adminContentRouter.patch('/artworks/:id', requirePerm('content.manage'), upload.single('image'), async (req, res) => {
  if (!isUuid(req.params.id)) throw notFound('Karya');
  res.json(await saveArtwork(req, req.params.id));
});

// ---- Catalog items ----
adminContentRouter.get('/catalog', requirePerm('content.read'), async (req, res) => {
  const p = paging(req.query, 50);
  const type = ['PRODUCT', 'SERVICE'].includes(req.query.type) ? req.query.type : null;
  const { rows } = await q(
    `SELECT i.id, i.name, i.item_type, i.price, i.availability_status, i.status, i.image_key, i.updated_at,
       c.name AS category, count(*) OVER()::int AS total_count
     FROM catalog_items i JOIN categories c ON c.id = i.category_id
     WHERE ($1::text IS NULL OR i.item_type = $1) AND ($2::text IS NULL OR i.name ILIKE $2)
     ORDER BY i.updated_at DESC LIMIT $3 OFFSET $4`,
    [type, likePattern(req.query.q?.trim()), p.limit, p.offset],
  );
  res.json(listResult(rows, p));
});

adminContentRouter.get('/catalog/:id', requirePerm('content.read'), async (req, res) => {
  const { rows: [r] } = await q('SELECT * FROM catalog_items WHERE id = $1', [req.params.id]);
  if (!r) throw notFound('Item katalog');
  res.json(r);
});

async function saveCatalogItem(req, id) {
  const existing = id ? (await q('SELECT * FROM catalog_items WHERE id = $1', [id])).rows[0] : null;
  if (id && !existing) throw notFound('Item katalog');

  const v = createValidator(req.body);
  const d = {
    name: v.text('name', 'Nama', { max: 150 }),
    itemType: v.oneOf('itemType', 'Jenis', ['PRODUCT', 'SERVICE']),
    categoryId: v.uuid('categoryId', 'Kategori'),
    description: v.text('description', 'Deskripsi', { required: false, max: 5000 }) ?? '',
    price: v.int('price', 'Harga', { required: false, min: 0, max: 1e12 }),
    leadTime: v.text('leadTime', 'Lama pengerjaan', { required: false, max: 120 }),
    terms: v.text('terms', 'Syarat pemesanan', { required: false, max: 2000 }),
    availability: v.oneOf('availabilityStatus', 'Ketersediaan', ['AVAILABLE', 'UNAVAILABLE']),
    status: v.oneOf('status', 'Status', ['ACTIVE', 'INACTIVE']),
    altText: v.text('altText', 'Teks alternatif', { required: false, max: 300 }) ?? '',
  };
  if ((req.file || existing?.image_key) && !d.altText) v.fail('altText', 'Jelaskan isi gambar untuk pembaca layar');
  await categoryTypeIs(d.categoryId, d.itemType, v);
  v.done();

  const newKey = req.file ? await saveImage(req.file, 'public', 'image') : null;
  const params = [d.name, d.itemType, d.categoryId, d.description, d.price, d.leadTime, d.terms, d.availability, d.status, d.altText, newKey ?? existing?.image_key ?? null];
  try {
    const row = await tx(async (c) => {
      const { rows: [r] } = existing
        ? await c.query(
          `UPDATE catalog_items SET name = $1, item_type = $2, category_id = $3, description = $4, price = $5, lead_time = $6, terms = $7,
             availability_status = $8, status = $9, alt_text = $10, image_key = $11, updated_at = now()
           WHERE id = $12 RETURNING *`, [...params, id])
        : await c.query(
          `INSERT INTO catalog_items (name, item_type, category_id, description, price, lead_time, terms, availability_status, status, alt_text, image_key, created_by_user_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`, [...params, req.user.id]);
      await audit(req, existing ? 'catalog.update' : 'catalog.create', 'catalog_item', r.id, 'SUCCESS', c);
      return r;
    });
    if (newKey && existing?.image_key) await removeFile('public', existing.image_key);
    return row;
  } catch (err) {
    await removeFile('public', newKey);
    throw err;
  }
}

adminContentRouter.post('/catalog', requirePerm('catalog.manage'), upload.single('image'), async (req, res) => {
  res.status(201).json(await saveCatalogItem(req, null));
});
adminContentRouter.patch('/catalog/:id', requirePerm('catalog.manage'), upload.single('image'), async (req, res) => {
  if (!isUuid(req.params.id)) throw notFound('Item katalog');
  res.json(await saveCatalogItem(req, req.params.id));
});
