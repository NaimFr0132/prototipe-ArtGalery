import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { api, formatDate, qs, rupiah, useApi } from '../api.js';
import { Async, ConfirmDialog, EmptyState, Field, FormAlert, ITEM_TYPE, Pagination, StatusBadge, statusLabel, useTitle } from '../ui.jsx';
import { useCan } from './AdminApp.jsx';

const ORDER_STATUSES = ['PENDING_PAYMENT', 'WAITING_VERIFICATION', 'PAID', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
const NEXT_LABEL = { IN_PROGRESS: 'Mulai Proses', COMPLETED: 'Tandai Selesai', CANCELLED: 'Batalkan Pesanan' };

export function OrdersAdmin() {
  useTitle('Pesanan');
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const page = Number(params.get('page')) || 1;
  const list = useApi(`/admin/orders${qs({ q, status, page })}`);
  const set = (patch) => setParams(Object.fromEntries(Object.entries({ q, status, page: 1, ...patch }).filter(([k, v]) => v && !(k === 'page' && v === 1))));

  return (
    <>
      <h1>Pesanan</h1>
      <div className="filter-bar">
        <form role="search" className="search" onSubmit={(e) => { e.preventDefault(); set({ q: new FormData(e.currentTarget).get('q').trim() }); }}>
          <label htmlFor="cari-pesanan" className="visually-hidden">Cari kode pesanan atau nama pemesan</label>
          <input id="cari-pesanan" name="q" type="search" defaultValue={q} key={q} placeholder="Kode pesanan atau nama" />
          <button type="submit" className="btn btn-secondary">Cari</button>
        </form>
        <div className="field field-inline">
          <label htmlFor="status-pesanan">Status</label>
          <select id="status-pesanan" value={status} onChange={(e) => set({ status: e.target.value })}>
            <option value="">Semua</option>
            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
          </select>
        </div>
      </div>
      <Async state={list} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={q || status ? 'Tidak ada pesanan untuk filter ini' : 'Belum ada pesanan'} />}>
        {(d) => (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">Kode</th><th scope="col">Pemesan</th><th scope="col" className="num">Total</th><th scope="col">Status</th><th scope="col">Dibuat</th></tr></thead>
                <tbody>
                  {d.items.map((o) => (
                    <tr key={o.id}>
                      <td><Link to={`/admin/pesanan/${o.id}`} className="text-link code">{o.order_code}</Link></td>
                      <td>{o.customer_name}</td>
                      <td className="num">{rupiah(o.total_amount)}</td>
                      <td><StatusBadge status={o.order_status} /></td>
                      <td>{formatDate(o.created_at, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={d.page} pageSize={d.pageSize} total={d.total} onPage={(p) => set({ page: p })} />
          </>
        )}
      </Async>
    </>
  );
}

export function OrderAdminDetail() {
  const { id } = useParams();
  const can = useCan();
  const order = useApi(`/admin/orders/${id}`);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  useTitle(order.data ? `Pesanan ${order.data.order_code}` : 'Detail pesanan');

  async function changeStatus() {
    setBusy(true);
    setMessage(null);
    try {
      await api(`/admin/orders/${id}/status`, { method: 'PATCH', body: { status: pending } });
      setPending(null);
      order.reload();
    } catch (err) {
      setPending(null);
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Link to="/admin/pesanan" className="text-link back-link">Pesanan</Link>
      <Async state={order}>
        {(o) => (
          <>
            <div className="admin-head">
              <h1>Pesanan <span className="code">{o.order_code}</span></h1>
              <StatusBadge status={o.order_status} />
            </div>
            <FormAlert message={message} />
            {can('orders.manage') && o.nextStatuses.length > 0 && (
              <div className="actions">
                {o.nextStatuses.map((s) => (
                  <button key={s} type="button" className={`btn ${s === 'CANCELLED' ? 'btn-danger' : 'btn-primary'}`} onClick={() => setPending(s)}>{NEXT_LABEL[s]}</button>
                ))}
              </div>
            )}
            {o.order_status === 'WAITING_VERIFICATION' && can('payments.review') && (
              <p className="alert alert-warn">Ada bukti pembayaran menunggu. Periksa di <Link to="/admin/pembayaran" className="text-link">Verifikasi Pembayaran</Link>.</p>
            )}
            <div className="detail-grid">
              <section className="panel" aria-labelledby="pemesan">
                <h2 id="pemesan">Pemesan</h2>
                <dl className="specs">
                  <dt>Nama</dt><dd>{o.customer_name}</dd>
                  <dt>Email</dt><dd>{o.customer_email}</dd>
                  <dt>Kontak</dt><dd>{o.customer_phone}</dd>
                  <dt>Alamat</dt><dd>{o.shipping_address ?? <span className="muted">Tidak diisi</span>}</dd>
                  <dt>Catatan</dt><dd className="prose">{o.customer_note ?? <span className="muted">Tidak ada</span>}</dd>
                  <dt>Dibuat</dt><dd>{formatDate(o.created_at, true)}</dd>
                  {o.receipt && <><dt>Bukti transaksi</dt><dd className="code">{o.receipt.receipt_number}</dd></>}
                </dl>
              </section>
              <section className="panel" aria-labelledby="item">
                <h2 id="item">Item (snapshot saat checkout)</h2>
                <table className="table">
                  <thead><tr><th scope="col">Item</th><th scope="col">Jumlah</th><th scope="col" className="num">Subtotal</th></tr></thead>
                  <tbody>
                    {o.items.map((i) => (
                      <tr key={i.id}>
                        <td>{i.item_name_snapshot} <span className="muted">({ITEM_TYPE[i.item_type_snapshot]}, {rupiah(i.unit_price_snapshot)})</span>{i.item_note && <span className="muted block">{i.item_note}</span>}</td>
                        <td>{i.quantity}</td>
                        <td className="num">{rupiah(i.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><th scope="row" colSpan="2">Total</th><td className="num total">{rupiah(o.total_amount)}</td></tr></tfoot>
                </table>
              </section>
            </div>
            <section className="section" aria-labelledby="riwayat-bayar">
              <h2 id="riwayat-bayar">Riwayat konfirmasi pembayaran</h2>
              {o.submissions.length === 0 ? <p className="muted">Belum ada bukti pembayaran.</p> : (
                <ul className="history">
                  {o.submissions.map((s) => (
                    <li key={s.id} className="panel">
                      <StatusBadge status={s.status} /> {rupiah(s.amount_claimed)} dari {s.sender_name}, transfer {formatDate(s.transfer_date)}
                      {s.transfer_reference && <>, ref. <span className="code">{s.transfer_reference}</span></>}
                      <span className="muted block">Dikirim {formatDate(s.submitted_at, true)}{s.reviewer && `, diperiksa ${s.reviewer}`}{s.review_note && `. Catatan: ${s.review_note}`}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <ConfirmDialog
              open={!!pending}
              title={pending ? NEXT_LABEL[pending] : ''}
              confirmLabel={pending ? NEXT_LABEL[pending] : ''}
              destructive={pending === 'CANCELLED'}
              busy={busy}
              onConfirm={changeStatus}
              onClose={() => setPending(null)}
            >
              <p>Ubah status pesanan {o.order_code} menjadi <strong>{statusLabel(pending)}</strong>?{pending === 'CANCELLED' && ' Bukti pembayaran yang masih menunggu akan ditolak otomatis.'}</p>
            </ConfirmDialog>
          </>
        )}
      </Async>
    </>
  );
}

function PaymentReview({ p, onDone }) {
  const [mode, setMode] = useState(null); // 'approve' | 'reject'
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [errors, setErrors] = useState({});
  const [note, setNote] = useState('');
  const match = p.amount_claimed === p.total_amount;

  async function decide() {
    setBusy(true);
    setMessage(null);
    setErrors({});
    try {
      await api(`/admin/payments/${p.id}/${mode}`, { method: 'POST', body: mode === 'reject' ? { note } : {} });
      setMode(null);
      onDone();
    } catch (err) {
      setErrors(err.fields);
      setMessage(err.message);
      if (!Object.keys(err.fields).length) setMode(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="panel payment-review">
      <a href={`/api/admin/payments/${p.id}/proof`} target="_blank" rel="noopener" className="proof-link" aria-label={`Buka bukti pembayaran ${p.order_code} ukuran penuh`}>
        <img src={`/api/admin/payments/${p.id}/proof`} alt={`Bukti pembayaran pesanan ${p.order_code}`} width="320" height="240" loading="lazy" />
      </a>
      <div>
        <h2 className="h3"><Link to={`/admin/pesanan/${p.order_id}`} className="text-link code">{p.order_code}</Link> · {p.customer_name}</h2>
        <dl className="specs">
          <dt>Total pesanan</dt><dd>{rupiah(p.total_amount)}</dd>
          <dt>Nominal diklaim</dt><dd>{rupiah(p.amount_claimed)} {match ? <span className="badge badge-ok">Sesuai</span> : <span className="badge badge-danger">Berbeda</span>}</dd>
          <dt>Pengirim</dt><dd>{p.sender_name}</dd>
          <dt>Tanggal transfer</dt><dd>{formatDate(p.transfer_date)}</dd>
          <dt>Referensi</dt><dd>{p.transfer_reference ?? <span className="muted">Tidak diisi</span>}</dd>
          <dt>Dikirim</dt><dd>{formatDate(p.submitted_at, true)}</dd>
          {p.review_note && <><dt>Catatan</dt><dd>{p.review_note}</dd></>}
        </dl>
        <FormAlert message={message} />
        {p.status === 'SUBMITTED' && (
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => setMode('approve')} disabled={!match} title={match ? undefined : 'Nominal berbeda dari total pesanan'}>Setujui Pembayaran</button>
            <button type="button" className="btn btn-danger" onClick={() => setMode('reject')}>Tolak</button>
          </div>
        )}
        {!match && p.status === 'SUBMITTED' && <p className="small muted">Nominal berbeda dari total pesanan, jadi pembayaran hanya dapat ditolak dengan catatan.</p>}
      </div>
      <ConfirmDialog
        open={!!mode}
        title={mode === 'approve' ? 'Setujui pembayaran' : 'Tolak bukti pembayaran'}
        confirmLabel={mode === 'approve' ? 'Setujui dan Terbitkan Bukti' : 'Tolak Bukti'}
        destructive={mode === 'reject'}
        busy={busy}
        onConfirm={decide}
        onClose={() => setMode(null)}
      >
        {mode === 'approve'
          ? <p>Pesanan {p.order_code} akan berstatus Lunas dan bukti transaksi diterbitkan. Keputusan ini tidak dapat dibatalkan.</p>
          : (
            <Field label="Alasan penolakan" name="note" error={errors.note} hint="Catatan ini terlihat oleh pemesan." required>
              <textarea rows="3" maxLength="1000" value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          )}
      </ConfirmDialog>
    </article>
  );
}

export function PaymentsAdmin() {
  useTitle('Verifikasi pembayaran');
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'SUBMITTED';
  const page = Number(params.get('page')) || 1;
  const list = useApi(`/admin/payments${qs({ status, page })}`);
  return (
    <>
      <h1>Verifikasi Pembayaran</h1>
      <div className="segmented" role="group" aria-label="Status bukti">
        {['SUBMITTED', 'APPROVED', 'REJECTED'].map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setParams(s === 'SUBMITTED' ? {} : { status: s })}>{statusLabel(s)}</button>
        ))}
      </div>
      <Async state={list} isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState title={status === 'SUBMITTED' ? 'Tidak ada bukti yang menunggu verifikasi' : 'Belum ada data'} />}>
        {(d) => (
          <>
            <ul className="stack">
              {d.items.map((p) => <li key={p.id}><PaymentReview p={p} onDone={list.reload} /></li>)}
            </ul>
            <Pagination page={d.page} pageSize={d.pageSize} total={d.total} onPage={(n) => setParams({ ...(status !== 'SUBMITTED' && { status }), page: n })} />
          </>
        )}
      </Async>
    </>
  );
}
