import { cloneElement, useEffect, useRef } from 'react';
import { mediaUrl } from './api.js';

export function useTitle(title) {
  useEffect(() => {
    document.title = `${title} · RuangKarya`;
  }, [title]);
}

const STATUS = {
  PENDING_PAYMENT: ['Menunggu pembayaran', 'warn'],
  WAITING_VERIFICATION: ['Menunggu verifikasi admin', 'warn'],
  PAID: ['Lunas', 'ok'],
  IN_PROGRESS: ['Diproses', 'info'],
  COMPLETED: ['Selesai', 'ok'],
  CANCELLED: ['Dibatalkan', 'muted'],
  SUBMITTED: ['Menunggu verifikasi', 'warn'],
  APPROVED: ['Disetujui', 'ok'],
  REJECTED: ['Ditolak', 'danger'],
  DRAFT: ['Draf', 'muted'],
  PUBLISHED: ['Terbit', 'ok'],
  ARCHIVED: ['Diarsipkan', 'muted'],
  ACTIVE: ['Aktif', 'ok'],
  INACTIVE: ['Nonaktif', 'muted'],
  AVAILABLE: ['Tersedia', 'ok'],
  UNAVAILABLE: ['Tidak tersedia', 'danger'],
};
export const statusLabel = (s) => STATUS[s]?.[0] ?? s;

// Status is always spelled out in text; color only reinforces it.
export function StatusBadge({ status }) {
  const [label, tone] = STATUS[status] ?? [status, 'muted'];
  return <span className={`badge badge-${tone}`}>{label}</span>;
}

export const ITEM_TYPE = { PRODUCT: 'Produk', SERVICE: 'Layanan' };

export function Loading({ label = 'Memuat data', rows = 3 }) {
  return (
    <div className="skeleton-group" role="status" aria-live="polite">
      <span className="visually-hidden">{label}…</span>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" aria-hidden="true" />)}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="state state-error" role="alert">
      <p className="state-title">Data belum bisa dimuat</p>
      <p>{error?.message}</p>
      {onRetry && <button type="button" className="btn btn-secondary" onClick={onRetry}>Muat ulang</button>}
    </div>
  );
}

export function EmptyState({ title, children }) {
  return (
    <div className="state">
      <p className="state-title">{title}</p>
      {children}
    </div>
  );
}

// Renders loading / error / empty / content from a useApi() result.
export function Async({ state, isEmpty, empty, loading, children }) {
  if (state.loading && !state.data) return loading ?? <Loading />;
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (!state.data) return null;
  if (isEmpty?.(state.data)) return empty;
  return children(state.data);
}

export function Field({ label, name, error, hint, required, children }) {
  const id = `f-${name}`;
  const describedBy = [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field${error ? ' field-invalid' : ''}`}>
      <label htmlFor={id}>
        {label}
        {required ? <span className="req" aria-hidden="true"> *</span> : <span className="optional"> (opsional)</span>}
      </label>
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
      {cloneElement(children, { id, name, required, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {error && <p id={`${id}-err`} className="field-error">{error}</p>}
    </div>
  );
}

export function FormAlert({ message }) {
  if (!message) return null;
  return <div className="alert alert-error" role="alert">{message}</div>;
}

export function Picture({ imageKey, alt, focal = '50% 50%', fit = 'cover', width = 800, height = 600, priority = false, className = '' }) {
  if (!imageKey) {
    return <div className={`img-missing ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>Gambar belum tersedia</div>;
  }
  return (
    <img
      className={className}
      src={mediaUrl(imageKey)}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      style={{ objectFit: fit, objectPosition: focal }}
    />
  );
}

// The identity motif: every artwork carries a museum-style wall label.
export function WallLabel({ kicker, title, creator, classLabel, category, as: Tag = 'div', titleAs: TitleTag = 'span' }) {
  return (
    <Tag className="wall-label">
      {kicker && <span className="wall-kicker">{kicker}</span>}
      <TitleTag className="wall-title">{title}</TitleTag>
      {creator && <span className="wall-meta">{creator}{classLabel ? `, ${classLabel}` : ''}</span>}
      {category && <span className="wall-meta wall-category">{category}</span>}
    </Tag>
  );
}

export function Pagination({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Halaman">
      <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>Sebelumnya</button>
      <span>Halaman {page} dari {pages}</span>
      <button type="button" className="btn btn-secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>Berikutnya</button>
    </nav>
  );
}

// Native <dialog>: Escape closes it and focus returns to the trigger.
export function ConfirmDialog({ open, title, children, confirmLabel, destructive, busy, onConfirm, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="dialog-title">
      <h2 id="dialog-title">{title}</h2>
      <div className="dialog-body">{children}</div>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Batal</button>
        <button type="button" className={`btn ${destructive ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={onConfirm}>
          {busy ? 'Memproses…' : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
