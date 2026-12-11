import { Router } from 'express';
import { config } from '../config.js';
import { q } from '../db.js';
import { likePattern, listResult, notFound, paging } from '../lib/http.js';
import { isUuid } from '../lib/validate.js';

export const publicRouter = Router();

// erd.md rule 3: public only when PUBLISHED and the credited student agreed to publication.
const PUBLIC_ARTWORK = `a.publication_status = 'PUBLISHED' AND (a.student_id IS NULL OR s.publication_consent)`;
const ARTWORK_CARD = `a.id, a.title, a.slug, a.image_key, a.alt_text, a.focal_point, a.published_at,
  c.name AS category, c.slug AS category_slug, s.display_name AS creator, s.class_label`;

publicRouter.get('/site', (req, res) => res.json(config.site));

publicRouter.get('/categories', async (req, res) => {
  const type = ['ARTWORK', 'PRODUCT', 'SERVICE'].includes(req.query.type) ? req.query.type : null;
  const { rows } = await q(
    `SELECT id, category_type, name, slug FROM categories
     WHERE is_active AND ($1::text IS NULL OR category_type = $1) ORDER BY name`,
    [type],
  );
  res.json(rows);
});

publicRouter.get('/artworks', async (req, res) => {
  const p = paging(req.query);
  const { rows } = await q(
    `SELECT ${ARTWORK_CARD}, count(*) OVER()::int AS total_count
     FROM artworks a JOIN categories c ON c.id = a.category_id LEFT JOIN students s ON s.id = a.student_id
     WHERE ${PUBLIC_ARTWORK}
       AND ($1::text IS NULL OR a.title ILIKE $1 OR s.display_name ILIKE $1)
       AND ($2::text IS NULL OR c.slug = $2)
     ORDER BY a.published_at DESC NULLS LAST, a.id LIMIT $3 OFFSET $4`,
    [likePattern(req.query.q?.trim().slice(0, 100)), req.query.kategori || null, p.limit, p.offset],
  );
  res.json(listResult(rows, p));
});

publicRouter.get('/artworks/:slug', async (req, res) => {
  const { rows: [art] } = await q(
    `SELECT ${ARTWORK_CARD}, a.description, a.category_id
     FROM artworks a JOIN categories c ON c.id = a.category_id LEFT JOIN students s ON s.id = a.student_id
     WHERE a.slug = $1 AND ${PUBLIC_ARTWORK}`,
    [req.params.slug],
  );
  if (!art) throw notFound('Karya');
  const { rows: related } = await q(
    `SELECT ${ARTWORK_CARD}
     FROM artworks a JOIN categories c ON c.id = a.category_id LEFT JOIN students s ON s.id = a.student_id
     WHERE ${PUBLIC_ARTWORK} AND a.category_id = $1 AND a.id <> $2
     ORDER BY a.published_at DESC LIMIT 4`,
    [art.category_id, art.id],
  );
  res.json({ ...art, related });
});

const SORTS = {
  terbaru: 'i.created_at DESC',
  'harga-terendah': 'i.price ASC NULLS LAST',
  'harga-tertinggi': 'i.price DESC NULLS LAST',
};
const CATALOG_CARD = `i.id, i.item_type, i.name, i.description, i.image_key, i.alt_text, i.price, i.availability_status,
  c.name AS category, c.slug AS category_slug`;

publicRouter.get('/catalog', async (req, res) => {
  const p = paging(req.query);
  const type = ['PRODUCT', 'SERVICE'].includes(req.query.type) ? req.query.type : null;
  const order = SORTS[req.query.urut] ?? SORTS.terbaru;
  const { rows } = await q(
    `SELECT ${CATALOG_CARD}, count(*) OVER()::int AS total_count
     FROM catalog_items i JOIN categories c ON c.id = i.category_id
     WHERE i.status = 'ACTIVE' AND ($1::text IS NULL OR i.item_type = $1) AND ($2::text IS NULL OR c.slug = $2)
     ORDER BY ${order}, i.id LIMIT $3 OFFSET $4`,
    [type, req.query.kategori || null, p.limit, p.offset],
  );
  res.json(listResult(rows, p));
});

publicRouter.get('/catalog/:id', async (req, res) => {
  if (!isUuid(req.params.id)) throw notFound('Item katalog');
  const { rows: [item] } = await q(
    `SELECT ${CATALOG_CARD}, i.lead_time, i.terms
     FROM catalog_items i JOIN categories c ON c.id = i.category_id
     WHERE i.id = $1 AND i.status = 'ACTIVE'`,
    [req.params.id],
  );
  if (!item) throw notFound('Item katalog');
  res.json(item);
});
