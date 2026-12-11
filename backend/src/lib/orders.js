import crypto from 'node:crypto';
import { HttpError } from './http.js';

// Order state machine from flowchart.md section 4. PAID is only reached through payment approval.
export const ORDER_TRANSITIONS = {
  PENDING_PAYMENT: ['CANCELLED'],
  WAITING_VERIFICATION: ['CANCELLED'],
  PAID: ['IN_PROGRESS'],
  IN_PROGRESS: ['COMPLETED'],
};
export const canTransition = (from, to) => ORDER_TRANSITIONS[from]?.includes(to) ?? false;

// Prices always come from the database, never from the browser.
export function buildOrderLines(requested, itemsById) {
  const lines = [];
  let total = 0;
  for (const r of requested) {
    const item = itemsById.get(r.catalogItemId);
    if (!item || item.status !== 'ACTIVE' || item.availability_status !== 'AVAILABLE') {
      throw new HttpError(409, `${item ? `"${item.name}"` : 'Salah satu item'} sudah tidak tersedia. Hapus dari daftar pesanan lalu coba lagi.`, { items: r.catalogItemId });
    }
    if (item.price == null) {
      throw new HttpError(409, `Harga "${item.name}" belum ditetapkan. Hubungi pengelola TEFA untuk item ini.`, { items: r.catalogItemId });
    }
    const subtotal = item.price * r.quantity;
    lines.push({
      catalogItemId: item.id,
      itemType: item.item_type,
      itemName: item.name,
      unitPrice: item.price,
      quantity: r.quantity,
      subtotal,
      note: r.note ?? null,
    });
    total += subtotal;
  }
  return { lines, total };
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I, easier to read aloud
const randomCode = (len) => Array.from(crypto.randomBytes(len), (b) => ALPHABET[b % ALPHABET.length]).join('');

export const newOrderCode = () => `RK-${randomCode(8)}`;
export const newReceiptNumber = (date = new Date()) => `BT-${date.toISOString().slice(0, 10).replaceAll('-', '')}-${randomCode(6)}`;

export function maskEmail(email) {
  const [user, domain] = email.split('@');
  return `${user.slice(0, 2)}${'*'.repeat(Math.max(1, user.length - 2))}@${domain}`;
}
export const maskPhone = (phone) => `${'*'.repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}`;
