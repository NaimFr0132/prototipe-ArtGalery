import { createContext, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, Route, Routes } from 'react-router';
import { api, useApi } from '../api.js';
import { Async, EmptyState, ErrorState, Field, FormAlert, Loading, useTitle } from '../ui.jsx';
import { ArtworkForm, ArtworksAdmin, CatalogAdmin, CatalogForm } from './Content.jsx';
import { OrderAdminDetail, OrdersAdmin, PaymentsAdmin } from './Orders.jsx';
import { Taxonomy } from './Taxonomy.jsx';
import { UsersAdmin } from './Users.jsx';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
export const useCan = () => {
  const { user } = useAuth();
  return (permission) => user.permissions.includes(permission);
};

const NAV = [
  ['/admin', 'Dashboard', null],
  ['/admin/karya', 'Karya Siswa', 'content.read'],
  ['/admin/katalog', 'Produk & Layanan', 'content.read'],
  ['/admin/kategori', 'Kategori & Siswa', 'content.read'],
  ['/admin/pesanan', 'Pesanan', 'orders.read'],
  ['/admin/pembayaran', 'Verifikasi Pembayaran', 'payments.review'],
  ['/admin/akun', 'Akun Admin', 'users.manage'],
];

export const ROLE_LABELS = { SUPER_ADMIN: 'Super Admin', CONTENT_ADMIN: 'Content Admin', ORDER_ADMIN: 'Order Admin' };

function Login({ onLogin }) {
  useTitle('Masuk admin');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setErrors({});
    try {
      onLogin(await api('/admin/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(e.currentTarget)) }));
    } catch (err) {
      setErrors(err.fields);
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page" id="konten">
      <form className="form panel login-card" onSubmit={onSubmit} noValidate>
        <p className="wordmark-name">RuangKarya</p>
        <h1>Masuk pengelola</h1>
        <FormAlert message={message} />
        <Field label="Email" name="email" error={errors.email} required><input type="email" autoComplete="username" /></Field>
        <Field label="Password" name="password" error={errors.password} required><input type="password" autoComplete="current-password" /></Field>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Memeriksa…' : 'Masuk'}</button>
        <Link to="/" className="text-link">Kembali ke situs publik</Link>
      </form>
    </main>
  );
}

function Shell() {
  const { user, logout } = useAuth();
  const can = useCan();
  return (
    <div className="admin">
      <a className="skip-link" href="#konten">Lewati ke konten utama</a>
      <header className="admin-header">
        <Link to="/admin" className="wordmark"><span className="wordmark-name">RuangKarya</span><span className="wordmark-sub">Area pengelola</span></Link>
        <div className="admin-user">
          <span>{user.displayName} <span className="muted">({user.roles.map((r) => ROLE_LABELS[r]).join(', ')})</span></span>
          <button type="button" className="btn btn-ghost" onClick={logout}>Keluar</button>
        </div>
      </header>
      <div className="admin-body">
        <nav className="admin-nav" aria-label="Navigasi admin">
          <ul>
            {NAV.filter(([, , p]) => !p || can(p)).map(([to, label]) => (
              <li key={to}><NavLink to={to} end={to === '/admin'}>{label}</NavLink></li>
            ))}
          </ul>
        </nav>
        <main id="konten" tabIndex={-1} className="admin-main"><Outlet /></main>
      </div>
    </div>
  );
}

function Guard({ permission, children }) {
  const can = useCan();
  return can(permission) ? children : <EmptyState title="Akun Anda tidak memiliki akses ke halaman ini" />;
}

function Dashboard() {
  useTitle('Dashboard admin');
  const counts = useApi('/admin/dashboard');
  const can = useCan();
  const tiles = [
    ['published_artworks', 'Karya terbit', '/admin/karya', 'content.read'],
    ['active_items', 'Item katalog aktif', '/admin/katalog', 'content.read'],
    ['pending_orders', 'Pesanan menunggu pembayaran', '/admin/pesanan', 'orders.read'],
    ['submitted_payments', 'Bukti pembayaran menunggu verifikasi', '/admin/pembayaran', 'payments.review'],
  ].filter(([, , , p]) => can(p));
  return (
    <>
      <h1>Dashboard</h1>
      <Async state={counts}>
        {(c) => (
          <ul className="tiles">
            {tiles.map(([key, label, to]) => (
              <li key={key}><Link to={to} className="tile"><span className="tile-value">{c[key]}</span><span>{label}</span></Link></li>
            ))}
          </ul>
        )}
      </Async>
    </>
  );
}

export default function AdminApp() {
  const [state, setState] = useState({ checking: true, user: null, error: null });

  useEffect(() => {
    api('/admin/auth/me').then(
      (user) => setState({ checking: false, user, error: null }),
      (error) => setState({ checking: false, user: null, error: error.status === 401 ? null : error }),
    );
    const onUnauthorized = () => setState({ checking: false, user: null, error: null });
    window.addEventListener('rk:unauthorized', onUnauthorized);
    return () => window.removeEventListener('rk:unauthorized', onUnauthorized);
  }, []);

  if (state.checking) return <Loading label="Memeriksa sesi" />;
  if (state.error) return <main className="container page"><ErrorState error={state.error} onRetry={() => location.reload()} /></main>;
  if (!state.user) return <Login onLogin={(user) => setState({ checking: false, user, error: null })} />;

  async function logout() {
    await api('/admin/auth/logout', { method: 'POST' }).catch(() => {});
    setState({ checking: false, user: null, error: null });
  }

  return (
    <AuthContext.Provider value={{ user: state.user, logout }}>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Dashboard />} />
          <Route path="karya" element={<Guard permission="content.read"><ArtworksAdmin /></Guard>} />
          <Route path="karya/:id" element={<Guard permission="content.read"><ArtworkForm /></Guard>} />
          <Route path="katalog" element={<Guard permission="content.read"><CatalogAdmin /></Guard>} />
          <Route path="katalog/:id" element={<Guard permission="content.read"><CatalogForm /></Guard>} />
          <Route path="kategori" element={<Guard permission="content.read"><Taxonomy /></Guard>} />
          <Route path="pesanan" element={<Guard permission="orders.read"><OrdersAdmin /></Guard>} />
          <Route path="pesanan/:id" element={<Guard permission="orders.read"><OrderAdminDetail /></Guard>} />
          <Route path="pembayaran" element={<Guard permission="payments.review"><PaymentsAdmin /></Guard>} />
          <Route path="akun" element={<Guard permission="users.manage"><UsersAdmin /></Guard>} />
          <Route path="*" element={<EmptyState title="Halaman admin tidak ditemukan" />} />
        </Route>
      </Routes>
    </AuthContext.Provider>
  );
}
