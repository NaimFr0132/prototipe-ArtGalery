import { HttpError } from './http.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Collects every field error so the form can show each message next to its field.
export function createValidator(input = {}) {
  const errors = {};
  const fail = (name, message) => {
    errors[name] ??= message;
    return undefined;
  };
  const raw = (name) => {
    const v = input[name];
    return v == null ? '' : String(v).trim();
  };

  const v = {
    errors,
    fail,
    text(name, label, { required = true, min = 0, max = 200 } = {}) {
      const s = raw(name);
      if (!s) return required ? fail(name, `${label} wajib diisi`) : null;
      if (s.length < min) return fail(name, `${label} minimal ${min} karakter`);
      if (s.length > max) return fail(name, `${label} maksimal ${max} karakter`);
      return s;
    },
    email(name, label) {
      const s = v.text(name, label, { max: 254 });
      if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return fail(name, `${label} tidak valid`);
      return s?.toLowerCase();
    },
    phone(name, label) {
      const s = v.text(name, label, { max: 20 });
      if (s && !/^\+?[0-9][0-9 -]{7,18}$/.test(s)) return fail(name, `${label} tidak valid, contoh 081234567890`);
      return s;
    },
    int(name, label, { required = true, min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
      const s = raw(name);
      if (!s) return required ? fail(name, `${label} wajib diisi`) : null;
      const n = Number(s);
      if (!Number.isInteger(n)) return fail(name, `${label} harus berupa bilangan bulat`);
      if (n < min || n > max) return fail(name, `${label} harus antara ${min} dan ${max}`);
      return n;
    },
    oneOf(name, label, values, { required = true } = {}) {
      const s = raw(name);
      if (!s) return required ? fail(name, `${label} wajib dipilih`) : null;
      return values.includes(s) ? s : fail(name, `${label} tidak valid`);
    },
    uuid(name, label, { required = true } = {}) {
      const s = raw(name);
      if (!s) return required ? fail(name, `${label} wajib dipilih`) : null;
      return UUID.test(s) ? s.toLowerCase() : fail(name, `${label} tidak valid`);
    },
    bool(name) {
      const r = input[name];
      return r === true || r === 'true' || r === 'on';
    },
    pastDate(name, label) {
      const s = v.text(name, label, { max: 10 });
      if (!s) return s;
      const d = new Date(`${s}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime())) return fail(name, `${label} tidak valid`);
      if (d.getTime() > Date.now() + 86_400_000) return fail(name, `${label} tidak boleh di masa depan`);
      return s;
    },
    done() {
      if (Object.keys(errors).length) throw new HttpError(400, 'Periksa kembali isian yang ditandai', errors);
    },
  };
  return v;
}

export const isUuid = (s) => typeof s === 'string' && UUID.test(s);

export const slugify = (s) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
