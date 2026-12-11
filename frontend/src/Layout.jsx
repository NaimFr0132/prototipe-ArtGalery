import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useApi } from './api.js';
import { useCart } from './cart.jsx';

const NAV = [
  ['/', 'Beranda'],
  ['/galeri', 'Galeri Karya'],
  ['/katalog', 'Katalog TEFA'],
  ['/tentang', 'Tentang TEFA'],
];

export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const cart = useCart();
  const site = useApi('/site');
  const toggleRef = useRef(null);

  function onHeaderKey(e) {
    if (e.key === 'Escape' && menuOpen) {
      setMenuOpen(false);
      toggleRef.current?.focus();
    }
  }

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  function onSearch(e) {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get('q').trim();
    navigate(q ? `/galeri?q=${encodeURIComponent(q)}` : '/galeri');
  }

  return (
    <>
      <a className="skip-link" href="#konten">Lewati ke konten utama</a>
      <header className="site-header" onKeyDown={onHeaderKey}>
        <div className="container header-inner">
          <Link to="/" className="wordmark" aria-label="RuangKarya, beranda">
            <span className="wordmark-name">RuangKarya</span>
            <span className="wordmark-sub">TEFA DKV · SMK Negeri 6 Surakarta</span>
          </Link>
          <button
            ref={toggleRef}
            type="button"
            className="btn btn-ghost menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="menu-utama"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? 'Tutup' : 'Menu'}
          </button>
          <div id="menu-utama" className={`header-menu${menuOpen ? ' is-open' : ''}`}>
            <nav aria-label="Navigasi utama">
              <ul className="nav-list">
                {NAV.map(([to, label]) => (
                  <li key={to}><NavLink to={to} end={to === '/'} className="nav-link">{label}</NavLink></li>
                ))}
              </ul>
            </nav>
            <form className="search" role="search" onSubmit={onSearch}>
              <label htmlFor="cari" className="visually-hidden">Cari karya atau nama pembuat</label>
              <input id="cari" name="q" type="search" placeholder="Cari karya" />
              <button type="submit" className="btn btn-ghost">Cari</button>
            </form>
            <div className="header-actions">
              <NavLink to="/cek-pesanan" className="nav-link">Cek Pesanan</NavLink>
              <NavLink to="/pesan" className="nav-link">Pesanan saya{cart.count > 0 && <span className="count" aria-label={`${cart.count} item`}>{cart.count}</span>}</NavLink>
              <Link to="/katalog" className="btn btn-primary">Pesan Sekarang</Link>
            </div>
          </div>
        </div>
      </header>

      <main id="konten" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <p className="wordmark-name">RuangKarya</p>
            <p className="muted">Galeri karya dan unit Teaching Factory Jurusan Desain Komunikasi Visual, SMK Negeri 6 Surakarta.</p>
          </div>
          <div>
            <p className="footer-heading">Kontak resmi</p>
            <p className="muted">{site.data?.contact ?? 'Memuat…'}</p>
          </div>
          <ul className="footer-links">
            <li><Link to="/tentang">Tentang TEFA</Link></li>
            <li><Link to="/cek-pesanan">Cek status pesanan</Link></li>
            <li><Link to="/privasi">Kebijakan privasi</Link></li>
          </ul>
        </div>
      </footer>
    </>
  );
}
