import { Router } from 'express';
import { config } from '../config.js';
import { q, tx } from '../db.js';
import { audit } from '../lib/audit.js';
import { HttpError } from '../lib/http.js';
import { buildOrderLines, maskEmail, maskPhone, newOrderCode } from '../lib/orders.js';
import { rateLimit } from '../lib/rateLimit.js';
import { newToken, sameHash, sha256 } from '../lib/security.js';
import { removeFile, saveImage, upload } from '../lib/storage.js';
import { createValidator, isUuid } from '../lib/validate.js';

export const ordersRouter = Router();

const createLimit = rateLimit({ windowMs: 10 * 60_000, max: 10 });
const lookupLimit = rateLimit({ windowMs: 10 * 60_000, max: 30 });
const uploadLimit = rateLimit({ windowMs: 10 * 60_000, max: 10 });

function readItems(body) {
  const items = Array.isArray(body?.items) ? body.items : [];
  if (items.length < 1 || items.length > 20) throw new HttpError(400, 'Pilih 1 sampai 20 item untuk dipesan', { items: 'Daftar item tidak valid' });
  const seen = new Set();
  return items.map((it) => {
    const v = createValidator(it);
    const quantity = v.int('quantity', 'Jumlah', { min: 1, max: 999 });
    const note = v.text('note', 'Catatan item', { required: false, max: 1000 });
    if (!isUuid(it?.catalogItemId) || seen.has(it.catalogItemId)) v.fail('items', 'Daftar item tidak valid');
    seen.add(it?.catalogItemId);
    v.done();
    return { catalogItemId: it.catalogItemId.toLowerCase(), quantity, note };
  });
}

async function priceItems(client, requested, lock) {
  const { rows } = await client.query(
    `SELECT id, item_type, name, price, availability_status, status FROM catalog_items WHERE id = ANY($1::uuid[]) ${lock ? 'FOR SHARE' : ''}`,
    [requested.map((r) => r.catalogItemId)],
  );
  return buildOrderLines(requested, new Map(rows.map((r) => [r.id, r])));
}

// Step 3 of checkout: the review screen shows the server's prices, not the cart's.
ordersRouter.post('/orders/quote', async (req, res) => {
  const requested = readItems(req.body);
  res.json(await priceItems({ query: q }, requested, false));
});

ordersRouter.post('/orders', createLimit, async (req, res) => {
  const v = createValidator(req.body);
  const customer = {
    name: v.text('customerName', 'Nama', { min: 2, max: 120 }),
    email: v.email('customerEmail', 'Email'),
    phone: v.phone('customerPhone', 'Nomor kontak'),
    address: v.text('shippingAddress', 'Alamat', { required: false, max: 500 }),
    note: v.text('customerNote', 'Catatan', { required: false, max: 2000 }),
  };
  v.done();
  const requested = readItems(req.body);
  const accessToken = newToken();

  const order = await tx(async (c) => {
    const { lines, total } = await priceItems(c, requested, true);
    const { rows: [o] } = await c.query(
      `INSERT INTO orders (order_code, access_token_hash, customer_name, customer_email, customer_phone, shipping_address, customer_note, total_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, order_code, total_amount`,
      [newOrderCode(), sha256(accessToken), customer.name, customer.email, customer.phone, customer.address, customer.note, total],
    );
    for (const l of lines) {
      await c.query(
        `INSERT INTO order_items (order_id, catalog_item_id, item_type_snapshot, item_name_snapshot, unit_price_snapshot, quantity, subtotal, item_note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [o.id, l.catalogItemId, l.itemType, l.itemName, l.unitPrice, l.quantity, l.subtotal, l.note],
      );
    }
    await audit(req, 'order.create', 'order', o.id, 'SUCCESS', c);
    return o;
  });

  res.status(201).json({ orderCode: order.order_code, accessToken, total: order.total_amount });
});

// Same message for "no such order" and "wrong token" so codes cannot be probed (use-case.md UC-08).
async function findOrder(client, orderCode, accessToken, lock = false) {
  const code = String(orderCode ?? '').trim().toUpperCase();
  const token = String(accessToken ?? '').trim();
  const { rows: [o] } = await client.query(`SELECT * FROM orders WHERE order_code = $1 ${lock ? 'FOR UPDATE' : ''}`, [code]);
  if (!o || !token || !sameHash(o.access_token_hash, sha256(token))) {
    throw new HttpError(404, 'Kode pesanan atau kode akses tidak cocok. Periksa kembali keduanya.');
  }
  return o;
}

ordersRouter.post('/orders/lookup', lookupLimit, async (req, res) => {
  const o = await findOrder({ query: q }, req.body?.orderCode, req.body?.accessToken);
  const [items, submissions, receipt] = await Promise.all([
    q(`SELECT item_type_snapshot AS item_type, item_name_snapshot AS name, unit_price_snapshot AS unit_price, quantity, subtotal, item_note
       FROM order_items WHERE order_id = $1 ORDER BY item_name_snapshot`, [o.id]),
    q(`SELECT id, amount_claimed, status, review_note, submitted_at, reviewed_at
       FROM payment_submissions WHERE order_id = $1 ORDER BY submitted_at DESC`, [o.id]),
    q('SELECT receipt_number, issued_at FROM receipts WHERE order_id = $1', [o.id]),
  ]);
  res.json({
    orderCode: o.order_code,
    status: o.order_status,
    createdAt: o.created_at,
    customerName: o.customer_name,
    customerEmail: maskEmail(o.customer_email),
    customerPhone: maskPhone(o.customer_phone),
    total: o.total_amount,
    items: items.rows,
    submissions: submissions.rows,
    receipt: receipt.rows[0] ?? null,
    payment: { channel: config.site.paymentChannel, accountName: config.site.paymentAccountName },
  });
});

ordersRouter.post('/orders/payments', uploadLimit, upload.single('proof'), async (req, res) => {
  const v = createValidator(req.body);
  const data = {
    amount: v.int('amountClaimed', 'Nominal transfer', { min: 1, max: 1e12 }),
    senderName: v.text('senderName', 'Nama pengirim', { min: 2, max: 120 }),
    transferDate: v.pastDate('transferDate', 'Tanggal transfer'),
    reference: v.text('transferReference', 'Nomor referensi', { required: false, max: 100 }),
  };
  if (!req.file) v.fail('proof', 'Unggah foto atau tangkapan layar bukti pembayaran');
  v.done();

  // Check access before touching storage so a wrong token never writes files.
  const current = await findOrder({ query: q }, req.body.orderCode, req.body.accessToken);
  if (current.order_status !== 'PENDING_PAYMENT') {
    throw new HttpError(409, current.order_status === 'WAITING_VERIFICATION'
      ? 'Bukti pembayaran sebelumnya masih diperiksa pengelola TEFA.'
      : 'Pesanan ini tidak sedang menunggu pembayaran.');
  }

  const key = await saveImage(req.file, 'private', 'proof');
  try {
    await tx(async (c) => {
      const o = await findOrder(c, req.body.orderCode, req.body.accessToken, true);
      if (o.order_status !== 'PENDING_PAYMENT') throw new HttpError(409, 'Pesanan ini tidak sedang menunggu pembayaran.');
      const { rows: [p] } = await c.query(
        `INSERT INTO payment_submissions (order_id, amount_claimed, payment_channel, sender_name, transfer_date, transfer_reference, proof_file_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [o.id, data.amount, config.site.paymentChannel, data.senderName, data.transferDate, data.reference, key],
      );
      await c.query(`UPDATE orders SET order_status = 'WAITING_VERIFICATION', updated_at = now() WHERE id = $1`, [o.id]);
      await audit(req, 'payment.submit', 'payment_submission', p.id, 'SUCCESS', c);
    });
  } catch (err) {
    await removeFile('private', key); // upload failed: never leave an orphan proof or change the status
    throw err;
  }
  res.status(201).json({ status: 'WAITING_VERIFICATION' });
});
