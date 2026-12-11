import { useEffect, useReducer, useState } from 'react';

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || 'Terjadi kesalahan. Coba lagi.');
    this.status = status;
    this.fields = body?.fields || {};
  }
}

export async function api(path, { method = 'GET', body, form } = {}) {
  const init = { method, headers: {} };
  if (form) init.body = form;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['Content-Type'] = 'application/json';
  }
  let res;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError(0, { error: 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.' });
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  // Expired admin session: the admin shell listens for this and shows the login form.
  if (res.status === 401 && path.startsWith('/admin')) window.dispatchEvent(new Event('rk:unauthorized'));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

// Loads `path` and reloads whenever it changes; pass null to skip.
export function useApi(path) {
  const [state, setState] = useState({ loading: path != null, data: null, error: null });
  const [version, reload] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    if (path == null) return;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api(path).then(
      (data) => live && setState({ loading: false, data, error: null }),
      (error) => live && setState({ loading: false, data: null, error }),
    );
    return () => {
      live = false;
    };
  }, [path, version]);
  return { ...state, reload };
}

export const mediaUrl = (key) => `/media/${key}`;

export const rupiah = (n) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

export const formatDate = (d, withTime = false) =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', ...(withTime && { timeStyle: 'short' }) }).format(new Date(d));

export const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
  return s ? `?${s}` : '';
};
