import { useCallback, useEffect, useState } from 'react';
import { api, formatDate, rupiah, useApi } from '../api.js';
import { ErrorState, Field, FormAlert, ITEM_TYPE, Loading, StatusBadge, useTitle } from '../ui.jsx';

// The token travels in the URL fragment: browsers never send it to servers or in Referer headers.
export const orderLink = (code, token) => `${location.origin}/cek-pesanan#kode=${encodeURIComponent(code)}&token=${encodeURIComponent(token)}`;

export function OrderAccess({ orderCode, accessToken }) {
  const [copied, setCopied] = useState(false);
  const link = orderLink(orderCode, accessToken);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <section className="panel" aria-labelledby="akses-title">
      <h3 id="akses-title">Simpan akses pesanan Anda</h3>
      <p>Kode pesanan dan kode akses dibutuhkan untuk melihat status dan bukti transaksi. Simpan keduanya, kode akses tidak dapat ditampilkan ulang.</p>
      <dl className="specs">
        <dt>Kode pesanan</dt><dd className="code">{orderCode}</dd>
        <dt>Kode akses</dt><dd className="code">{accessToken}</dd>
      </dl>
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={copy}>Salin tautan pesanan</button>
        <a className="text-link" href={link}>Buka halaman pesanan</a>
      </div>
      <p className="small muted" role="status">{copied ? 'Tautan tersalin.' : ''}</p>
    </section>
  );
}

function PaymentForm({ orderCode, accessToken, total, onSubmitted }) {
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  async function onSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set('orderCode', orderCode);
    fd.set('accessToken', accessToken);
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      await api('/orders/payments', { method: 'POST', form: fd });
      onSubmitted();
    } catch (err) {
      setErrors(err.fields);
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <FormAlert message={message} />
      <Field label="Nominal yang ditransfer (Rp)" name="amountClaimed" error={errors.amountClaimed} hint={`Total pesanan ${rupiah(total)}`} required>
        <input type="number" min="1" inputMode="numeric" defaultValue={total} />
      </Field>
      <Field label="Nama pengirim di rekening" name="senderName" error={errors.senderName} required><input maxLength="120" /></Field>
      <Field label="Tanggal transfer" name="transferDate" error={errors.transferDate} required><input type="date" max={today} defaultValue={today} /></Field>
      <Field label="Nomor referensi transfer" name="transferReference" error={errors.transferReference}><input maxLength="100" /></Field>
      <Field label="Bukti pembayaran" name="proof" error={errors.proof} hint="Foto atau tangkapan layar JPG, PNG, atau WebP, maksimal 5 MB." required>
        <input type="file" accept="image/jpeg,image/png,image/webp" />
      </Field>
      <p className="note">Mengunggah bukti belum berarti pembayaran lunas. Pengelola TEFA akan memeriksa bukti terlebih dahulu.</p>
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Mengunggah…' : 'Kirim Bukti Pembayaran'}</button>
    </form>
  );
}

export function PaymentPanel({ orderCode, accessToken, total, rejection, onSubmitted }) {
  const site = useApi('/site');
  const [sent, setSent] = useState(false);
  if (sent) {
    return <div className="alert alert-ok" role="status">Bukti pembayaran berhasil dikirim dan sedang diperiksa pengelola TEFA.</div>;
  }
  return (
    <section className="panel" aria-labelledby="bayar-title">
      <h3 id="bayar-title">Konfirmasi pembayaran</h3>
      {rejection && (
        <div className="alert alert-error" role="note">
          Bukti pembayaran belum dapat diverifikasi. Catatan admin: {rejection}. Kirim ulang bukti yang sesuai.
        </div>
      )}
      <dl className="specs">
        <dt>Jumlah yang harus dibayar</dt><dd className="total">{rupiah(total)}</dd>
        <dt>Kanal pembayaran resmi</dt><dd>{site.data?.paymentChannel ?? '…'}</dd>
        <dt>Atas nama</dt><dd>{site.data?.paymentAccountName ?? '…'}</dd>
      </dl>
      <p className="small muted">Pengelola TEFA tidak pernah meminta PIN, OTP, atau password mobile banking Anda.</p>
      <PaymentForm orderCode={orderCode} accessToken={accessToken} total={total} onSubmitted={() => { setSent(true); onSubmitted?.(); }} />
    </section>
  );
}

function Receipt({ order }) {
  return (
    <section className="receipt panel" aria-labelledby="receipt-title">
      <div className="receipt-head">
        <div>
          <p className="wordmark-name">RuangKarya</p>
          <p className="muted small">Teaching Factory DKV · SMK Negeri 6 Surakarta</p>
        </div>
        <StatusBadge status="PAID" />
      </div>
      <h3 id="receipt-title">Bukti Transaksi</h3>
      <dl className="specs">
        <dt>Nomor</dt><dd className="code">{order.receipt.receipt_number}</dd>
        <dt>Diterbitkan</dt><dd>{formatDate(order.receipt.issued_at, true)}</dd>
        <dt>Kode pesanan</dt><dd className="code">{order.orderCode}</dd>
        <dt>Pemesan</dt><dd>{order.customerName}</dd>
      </dl>
      <ItemsTable order={order} />
      <button type="button" className="btn btn-secondary no-print" onClick={() => window.print()}>Cetak atau simpan PDF</button>
    </section>
  );
}

function ItemsTable({ order }) {
  return (
    <table className="table">
      <caption className="visually-hidden">Rincian item</caption>
      <thead><tr><th scope="col">Item</th><th scope="col">Jumlah</th><th scope="col" className="num">Subtotal</th></tr></thead>
      <tbody>
        {order.items.map((i, n) => (
          <tr key={n}>
            <td>{i.name} <span className="muted">({ITEM_TYPE[i.item_type]}, {rupiah(i.unit_price)})</span>{i.item_note && <span className="muted block">{i.item_note}</span>}</td>
            <td>{i.quantity}</td>
            <td className="num">{rupiah(i.subtotal)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot><tr><th scope="row" colSpan="2">Total</th><td className="num total">{rupiah(order.total)}</td></tr></tfoot>
    </table>
  );
}

export default function OrderLookup() {
  useTitle('Cek Pesanan');
  const initial = new URLSearchParams(location.hash.slice(1));
  const [creds, setCreds] = useState({ orderCode: initial.get('kode') ?? '', accessToken: initial.get('token') ?? '' });
  const [state, setState] = useState({ loading: false, data: null, error: null });

  const lookup = useCallback(async (c) => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      setState({ loading: false, data: await api('/orders/lookup', { method: 'POST', body: c }), error: null });
    } catch (error) {
      setState({ loading: false, data: null, error });
    }
  }, []);

  useEffect(() => {
    if (creds.orderCode && creds.accessToken) lookup(creds);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- run once for links opened from the order page

  function onSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const c = { orderCode: fd.get('orderCode').trim(), accessToken: fd.get('accessToken').trim() };
    setCreds(c);
    lookup(c);
  }

  const order = state.data;
  const latest = order?.submissions[0]; // newest first

  return (
    <div className="container page">
      <header className="page-head no-print">
        <h1>Cek Pesanan</h1>
        <p className="lead">Masukkan kode pesanan dan kode akses yang Anda terima saat memesan.</p>
      </header>

      <form className="form form-inline no-print" onSubmit={onSubmit}>
        <Field label="Kode pesanan" name="orderCode" required><input defaultValue={creds.orderCode} autoComplete="off" placeholder="RK-XXXXXXXX" /></Field>
        <Field label="Kode akses" name="accessToken" required><input defaultValue={creds.accessToken} autoComplete="off" /></Field>
        <button type="submit" className="btn btn-primary" disabled={state.loading}>Lihat pesanan</button>
      </form>

      {state.loading && <Loading label="Mencari pesanan" />}
      {state.error && (state.error.status === 404 || state.error.status === 429
        ? <div className="alert alert-error" role="alert">{state.error.message}</div>
        : <ErrorState error={state.error} onRetry={() => lookup(creds)} />)}

      {order && (
        <div className="order-view">
          <section className="panel no-print" aria-labelledby="ringkasan-title">
            <div className="receipt-head">
              <h2 id="ringkasan-title">Pesanan <span className="code">{order.orderCode}</span></h2>
              <StatusBadge status={order.status} />
            </div>
            <p className="muted">Dibuat {formatDate(order.createdAt, true)} oleh {order.customerName} ({order.customerEmail}, {order.customerPhone})</p>
            <ItemsTable order={order} />
          </section>

          {order.status === 'PENDING_PAYMENT' && (
            <PaymentPanel
              orderCode={order.orderCode}
              accessToken={creds.accessToken}
              total={order.total}
              rejection={latest?.status === 'REJECTED' ? latest.review_note : null}
              onSubmitted={() => lookup(creds)}
            />
          )}
          {order.status === 'WAITING_VERIFICATION' && (
            <div className="alert alert-warn" role="status">Bukti pembayaran sedang diperiksa pengelola TEFA. Bukti transaksi terbit setelah pembayaran disetujui.</div>
          )}
          {order.receipt && <Receipt order={order} />}
        </div>
      )}
    </div>
  );
}
