export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export const notFound = (what = 'Data') => new HttpError(404, `${what} tidak ditemukan`);

export function paging(query, maxSize = 48) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(maxSize, Math.max(1, Number.parseInt(query.pageSize, 10) || 24));
  return { page, pageSize, limit: pageSize, offset: (page - 1) * pageSize };
}

export const listResult = (rows, { page, pageSize }) => ({
  items: rows.map(({ total_count, ...r }) => r),
  total: rows[0]?.total_count ?? 0,
  page,
  pageSize,
});

// Escapes LIKE wildcards so user search text is matched literally.
export const likePattern = (s) => (s ? `%${s.replace(/[\\%_]/g, '\\$&')}%` : null);

export const rupiah = (n) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);
