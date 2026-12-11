import fs from 'node:fs';
import { Router } from 'express';
import { q, tx } from '../db.js';
import { audit } from '../lib/audit.js';
import { HttpError, likePattern, listResult, notFound, paging, rupiah } from '../lib/http.js';
import { IMAGE_MIME } from '../lib/images.js';
import { canTransition, newReceiptNumber } from '../lib/orders.js';
import { requirePerm } from '../lib/session.js';
import { privateFilePath } from '../lib/storage.js';
import { createValidator, isUuid } from '../lib/validate.js';

export const adminOrdersRouter = Router();

const ORDER_STATUSES = ['PENDING_PAYMENT', 'WAITING_VERIFICATION', 'PAID', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

adminOrdersRouter.get('/orders', requirePerm('orders.read'), async (req, res) => {
  const p = paging(req.query, 50);
  const status = ORDER_STATUSES.includes(req.query.status) ? req.query.status : null;
  const search = likePattern(req.query.q?.trim());
  const { rows } = await q(
    `SELECT id, order_code, customer_name, total_amount, order_status, created_at, count(*) OVER()::int AS total_count
     FROM orders
     WHERE ($1::text IS NULL OR order_status = $1) AND ($2::text IS NULL OR order_code ILIKE $2 OR customer_name ILIKE $2)
     ORDER BY created_at DESC LIMIT $3 OFFSET $4`,
    [status, search, p.limit, p.offset],
  );
  res.json(listResult(rows, p));
});

adminOrdersRouter.get('/orders/:id', requirePerm('orders.read'), async (req, res) => {
  if (!isUuid(req.params.id)) throw notFound('Pesanan');
  const { rows: [o] } = await q(
    `SELECT id, order_code, customer_name, customer_email, customer_phone, shipping_address, customer_note,
       total_amount, order_status, created_at, updated_at FROM orders WHERE id = $1`,
    [req.params.id],
  );
  if (!o) throw notFound('Pesanan');
  const [items, submissions, receipt] = await Promise.all([
    q('SELECT * FROM order_items WHERE order_id = $1 ORDER BY item_name_snapshot', [o.id]),
    q(`SELECT p.id, p.amount_claimed, p.sender_name, p.transfer_date, p.transfer_reference, p.status, p.review_note,
         p.submitted_at, p.reviewed_at, u.display_name AS reviewer
       FROM payment_submissions p LEFT JOIN users u ON u.id = p.reviewed_by_user_id
       WHERE p.order_id = $1 ORDER BY p.submitted_at DESC`, [o.id]),
    q('SELECT receipt_number, issued_at FROM receipts WHERE order_id = $1', [o.id]),
  ]);
  res.json({ ...o, items: items.rows, submissions: submissions.rows, receipt: receipt.rows[0] ?? null, nextStatuses: ORDER_STATUSES.filter((s) => canTransition(o.order_status, s)) });
});

adminOrdersRouter.patch('/orders/:id/status', requirePerm('orders.manage'), async (req, res) => {
  if (!isUuid(req.params.id)) throw notFound('Pesanan');
  const v = createValidator(req.body);
  const to = v.oneOf('status', 'Status', ORDER_STATUSES);
  v.done();
  const updated = await tx(async (c) => {
    const { rows: [o] } = await c.query('SELECT id, order_status FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!o) throw notFound('Pesanan');
    if (!canTransition(o.order_status, to)) throw new HttpError(409, 'Perubahan status ini tidak diizinkan.');
    if (to === 'CANCELLED') {
      await c.query(
        `UPDATE payment_submissions SET status = 'REJECTED', review_note = 'Pesanan dibatalkan', reviewed_by_user_id = $2, reviewed_at = now()
         WHERE order_id = $1 AND status = 'SUBMITTED'`,
        [o.id, req.user.id],
      );
    }
    const { rows: [r] } = await c.query('UPDATE orders SET order_status = $2, updated_at = now() WHERE id = $1 RETURNING id, order_status', [o.id, to]);
    await audit(req, `order.status.${to}`, 'order', o.id, 'SUCCESS', c);
    return r;
  });
  res.json(updated);
});

adminOrdersRouter.get('/payments', requirePerm('payments.review'), async (req, res) => {
  const p = paging(req.query, 50);
  const status = ['SUBMITTED', 'APPROVED', 'REJECTED'].includes(req.query.status) ? req.query.status : 'SUBMITTED';
  const { rows } = await q(
    `SELECT p.id, p.amount_claimed, p.sender_name, p.transfer_date, p.transfer_reference, p.status, p.review_note, p.submitted_at,
       o.id AS order_id, o.order_code, o.total_amount, o.customer_name, count(*) OVER()::int AS total_count
     FROM payment_submissions p JOIN orders o ON o.id = p.order_id
     WHERE p.status = $1 ORDER BY p.submitted_at ${status === 'SUBMITTED' ? 'ASC' : 'DESC'} LIMIT $2 OFFSET $3`,
    [status, p.limit, p.offset],
  );
  res.json(listResult(rows, p));
});

// Proofs are private: served only here, behind the permission check, never cached.
adminOrdersRouter.get('/payments/:id/proof', requirePerm('payments.review'), async (req, res) => {
  if (!isUuid(req.params.id)) throw notFound('Bukti pembayaran');
  const { rows: [p] } = await q('SELECT id, proof_file_key FROM payment_submissions WHERE id = $1', [req.params.id]);
  if (!p) throw notFound('Bukti pembayaran');
  await audit(req, 'payment.proof_view', 'payment_submission', p.id);
  res.set({ 'Content-Type': IMAGE_MIME[p.proof_file_key.split('.').pop()], 'Cache-Control': 'no-store', 'Content-Disposition': 'inline' });
  fs.createReadStream(privateFilePath(p.proof_file_key))
    .on('error', () => res.headersSent ? res.end() : res.status(404).json({ error: 'File bukti tidak ditemukan' }))
    .pipe(res);
});

async function lockSubmission(c, id) {
  if (!isUuid(id)) throw notFound('Pengajuan pembayaran');
  const { rows: [p] } = await c.query('SELECT * FROM payment_submissions WHERE id = $1 FOR UPDATE', [id]);
  if (!p) throw notFound('Pengajuan pembayaran');
  if (p.status !== 'SUBMITTED') throw new HttpError(409, 'Pengajuan ini sudah diputuskan sebelumnya.');
  const { rows: [o] } = await c.query('SELECT id, total_amount, order_status FROM orders WHERE id = $1 FOR UPDATE', [p.order_id]);
  if (o.order_status !== 'WAITING_VERIFICATION') throw new HttpError(409, 'Pesanan ini tidak sedang menunggu verifikasi.');
  return { p, o };
}

// Approval, PAID status and the receipt are one transaction (erd.md rule 10): never PAID without a receipt.
adminOrdersRouter.post('/payments/:id/approve', requirePerm('payments.review'), async (req, res) => {
  const receipt = await tx(async (c) => {
    const { p, o } = await lockSubmission(c, req.params.id);
    if (p.amount_claimed !== o.total_amount) {
      throw new HttpError(409, `Nominal yang diklaim (${rupiah(p.amount_claimed)}) tidak sama dengan total pesanan (${rupiah(o.total_amount)}). Tolak dengan catatan bila memang tidak sesuai.`);
    }
    await c.query(`UPDATE payment_submissions SET status = 'APPROVED', reviewed_by_user_id = $2, reviewed_at = now() WHERE id = $1`, [p.id, req.user.id]);
    await c.query(`UPDATE orders SET order_status = 'PAID', updated_at = now() WHERE id = $1`, [o.id]);
    const { rows: [r] } = await c.query(
      'INSERT INTO receipts (order_id, payment_submission_id, receipt_number) VALUES ($1, $2, $3) RETURNING receipt_number, issued_at',
      [o.id, p.id, newReceiptNumber()],
    );
    await audit(req, 'payment.approve', 'payment_submission', p.id, 'SUCCESS', c);
    await audit(req, 'receipt.issue', 'order', o.id, 'SUCCESS', c);
    return r;
  });
  res.json(receipt);
});

adminOrdersRouter.post('/payments/:id/reject', requirePerm('payments.review'), async (req, res) => {
  const v = createValidator(req.body);
  const note = v.text('note', 'Alasan penolakan', { min: 5, max: 1000 });
  v.done();
  await tx(async (c) => {
    const { p, o } = await lockSubmission(c, req.params.id);
    await c.query(`UPDATE payment_submissions SET status = 'REJECTED', review_note = $2, reviewed_by_user_id = $3, reviewed_at = now() WHERE id = $1`, [p.id, note, req.user.id]);
    await c.query(`UPDATE orders SET order_status = 'PENDING_PAYMENT', updated_at = now() WHERE id = $1`, [o.id]);
    await audit(req, 'payment.reject', 'payment_submission', p.id, 'SUCCESS', c);
  });
  res.status(204).end();
});
