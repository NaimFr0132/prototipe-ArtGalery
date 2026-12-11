import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectImageType } from '../src/lib/images.js';
import { buildOrderLines, canTransition, maskEmail, maskPhone, newOrderCode } from '../src/lib/orders.js';
import { hashPassword, permissionsFor, verifyPassword } from '../src/lib/security.js';
import { createValidator, slugify } from '../src/lib/validate.js';

test('order status follows flowchart.md: PAID only via approval, no skipping', () => {
  assert.ok(canTransition('PAID', 'IN_PROGRESS'));
  assert.ok(canTransition('IN_PROGRESS', 'COMPLETED'));
  assert.ok(canTransition('WAITING_VERIFICATION', 'CANCELLED'));
  assert.ok(!canTransition('PENDING_PAYMENT', 'PAID'));
  assert.ok(!canTransition('PAID', 'CANCELLED'));
  assert.ok(!canTransition('COMPLETED', 'IN_PROGRESS'));
});

const item = (over) => ({ id: 'a', item_type: 'PRODUCT', name: 'Kaos', price: 75000, availability_status: 'AVAILABLE', status: 'ACTIVE', ...over });

test('order total is computed from database prices', () => {
  const { lines, total } = buildOrderLines(
    [{ catalogItemId: 'a', quantity: 2 }, { catalogItemId: 'b', quantity: 1, note: 'A3' }],
    new Map([['a', item()], ['b', item({ id: 'b', item_type: 'SERVICE', name: 'Poster', price: 150000 })]]),
  );
  assert.equal(total, 300000);
  assert.equal(lines[0].subtotal, 150000);
  assert.equal(lines[1].note, 'A3');
});

test('unavailable, inactive, missing or unpriced items cannot be ordered', () => {
  for (const bad of [item({ availability_status: 'UNAVAILABLE' }), item({ status: 'INACTIVE' }), item({ price: null })]) {
    assert.throws(() => buildOrderLines([{ catalogItemId: 'a', quantity: 1 }], new Map([['a', bad]])), { status: 409 });
  }
  assert.throws(() => buildOrderLines([{ catalogItemId: 'x', quantity: 1 }], new Map()), { status: 409 });
});

test('validator reports every field error at once', () => {
  const v = createValidator({ customerName: ' ', customerEmail: 'bukan-email', customerPhone: '0812-3456-7890', qty: '2.5' });
  v.text('customerName', 'Nama');
  v.email('customerEmail', 'Email');
  assert.equal(v.phone('customerPhone', 'Nomor kontak'), '0812-3456-7890');
  v.int('qty', 'Jumlah', { min: 1 });
  assert.deepEqual(Object.keys(v.errors).sort(), ['customerEmail', 'customerName', 'qty']);
  assert.throws(() => v.done(), (e) => e.status === 400 && e.fields.customerName === 'Nama wajib diisi');
});

test('transfer date cannot be in the future', () => {
  const v = createValidator({ d: '2999-01-01', ok: '2026-01-05' });
  assert.equal(v.pastDate('ok', 'Tanggal'), '2026-01-05');
  v.pastDate('d', 'Tanggal');
  assert.ok(v.errors.d);
});

test('image type comes from magic bytes, not the file name', () => {
  assert.equal(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
  assert.equal(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png');
  assert.equal(detectImageType(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1')), 'webp');
  assert.equal(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
  assert.equal(detectImageType(Buffer.from('%PDF-1.7')), null);
});

test('passwords hash and verify; wrong password fails', async () => {
  const hash = await hashPassword('rahasia-yang-panjang');
  assert.ok(await verifyPassword('rahasia-yang-panjang', hash));
  assert.ok(!(await verifyPassword('salah', hash)));
});

test('roles map to security.md permissions', () => {
  assert.ok(!permissionsFor(['CONTENT_ADMIN']).includes('payments.review'));
  assert.ok(!permissionsFor(['ORDER_ADMIN']).includes('catalog.manage'));
  assert.ok(permissionsFor(['SUPER_ADMIN']).includes('users.manage'));
});

test('helpers: slug, codes and masking', () => {
  assert.equal(slugify('Poster Batik Solo: Edisi 2!'), 'poster-batik-solo-edisi-2');
  assert.match(newOrderCode(), /^RK-[A-HJ-NP-Z2-9]{8}$/);
  assert.equal(maskEmail('budi@contoh.id'), 'bu**@contoh.id');
  assert.equal(maskPhone('081234567890'), '********7890');
});
