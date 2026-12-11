import { useRef } from 'react';
import { Link } from 'react-router';
import { useApi } from '../api.js';
import { ArtworkCard, CatalogCard } from '../cards.jsx';
import { Async, EmptyState, Loading, Picture, useTitle, WallLabel } from '../ui.jsx';

const STEPS = [
  ['01', 'Pilih item', 'Tambahkan produk atau layanan dari katalog TEFA.'],
  ['02', 'Data pemesan', 'Isi nama, kontak, dan kebutuhan Anda.'],
  ['03', 'Tinjau pesanan', 'Periksa rincian dan total sebelum mengirim.'],
  ['04', 'Konfirmasi pembayaran', 'Transfer ke rekening resmi lalu unggah buktinya.'],
];

function Rail({ title, to, linkLabel, state, render, empty }) {
  const track = useRef(null);
  const scroll = (dir) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section className="section container" aria-labelledby={`rail-${to}`}>
      <div className="section-head">
        <h2 id={`rail-${to}`}>{title}</h2>
        <div className="rail-controls">
          <button type="button" className="btn btn-ghost" onClick={() => scroll(-1)} aria-label={`Geser ${title} ke kiri`}>‹</button>
          <button type="button" className="btn btn-ghost" onClick={() => scroll(1)} aria-label={`Geser ${title} ke kanan`}>›</button>
          <Link to={to} className="text-link">{linkLabel}</Link>
        </div>
      </div>
      <Async state={state} isEmpty={(d) => d.items.length === 0} empty={empty} loading={<Loading rows={1} />}>
        {(d) => (
          <ul className="rail" ref={track} tabIndex={0} aria-label={title}>
            {d.items.map((it) => <li key={it.id}>{render(it)}</li>)}
          </ul>
        )}
      </Async>
    </section>
  );
}

export default function Home() {
  useTitle('Galeri karya dan katalog TEFA DKV');
  const artworks = useApi('/artworks?pageSize=12');
  const categories = useApi('/categories?type=ARTWORK');
  const products = useApi('/catalog?type=PRODUCT&pageSize=12');
  const services = useApi('/catalog?type=SERVICE&pageSize=12');
  const featured = artworks.data?.items[0];

  return (
    <>
      <section className={`hero container${featured ? '' : ' hero-text-only'}`}>
        <div className="hero-text">
          <h1>Karya Kreatif, <span className="accent-underline">Ide Tanpa Batas.</span></h1>
          <p className="lead">Jelajahi karya siswa DKV dan layanan kreatif Teaching Factory SMK Negeri 6 Surakarta.</p>
          <div className="actions">
            <Link className="btn btn-primary btn-lg" to="/galeri">Jelajahi Galeri</Link>
            <Link className="btn btn-secondary btn-lg" to="/katalog">Lihat Produk &amp; Layanan</Link>
          </div>
        </div>
        {artworks.loading && !featured && <div className="hero-art skeleton" aria-hidden="true" />}
        {featured && (
          <figure className="hero-art">
            <Link to={`/galeri/${featured.slug}`} className="hero-frame">
              <Picture imageKey={featured.image_key} alt={featured.alt_text || featured.title} focal={featured.focal_point} width={960} height={720} priority />
            </Link>
            <WallLabel as="figcaption" kicker="Pilihan DKV" title={featured.title} creator={featured.creator} classLabel={featured.class_label} category={featured.category} />
          </figure>
        )}
      </section>

      <Rail
        title="Karya Pilihan" to="/galeri" linkLabel="Semua karya" state={artworks}
        render={(a) => <ArtworkCard art={a} />}
        empty={<EmptyState title="Belum ada karya yang diterbitkan">Karya siswa akan tampil di sini setelah diterbitkan pengelola.</EmptyState>}
      />

      <section className="section container" aria-labelledby="kategori-title">
        <h2 id="kategori-title">Jelajahi Kategori</h2>
        <Async state={categories} isEmpty={(d) => d.length === 0} loading={<Loading rows={1} />}
          empty={<p className="muted">Kategori karya belum dibuat.</p>}>
          {(cats) => (
            <ul className="chips">
              {cats.map((c) => <li key={c.id}><Link className="chip" to={`/galeri?kategori=${c.slug}`}>{c.name}</Link></li>)}
            </ul>
          )}
        </Async>
      </section>

      <Rail
        title="Produk TEFA" to="/katalog?type=PRODUCT" linkLabel="Semua produk" state={products}
        render={(i) => <CatalogCard item={i} />}
        empty={<EmptyState title="Produk belum tersedia">Produk TEFA akan tampil setelah ditambahkan pengelola.</EmptyState>}
      />
      <Rail
        title="Layanan Kreatif" to="/katalog?type=SERVICE" linkLabel="Semua layanan" state={services}
        render={(i) => <CatalogCard item={i} />}
        empty={<EmptyState title="Layanan belum tersedia">Layanan kreatif akan tampil setelah ditambahkan pengelola.</EmptyState>}
      />

      <section className="section container steps-section" aria-labelledby="cara-pesan">
        <h2 id="cara-pesan">Cara Memesan</h2>
        <ol className="steps">
          {STEPS.map(([n, title, text]) => (
            <li key={n}><span className="step-no" aria-hidden="true">{n}</span><strong>{title}</strong><span className="muted">{text}</span></li>
          ))}
        </ol>
        <p className="muted">Pembayaran dinyatakan lunas setelah pengelola TEFA memeriksa bukti transfer. Bukti transaksi muncul di halaman <Link to="/cek-pesanan" className="text-link">Cek Pesanan</Link>.</p>
      </section>
    </>
  );
}
