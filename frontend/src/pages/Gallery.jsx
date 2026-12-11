import { useSearchParams } from 'react-router';
import { qs, useApi } from '../api.js';
import { ArtworkCard } from '../cards.jsx';
import { Async, EmptyState, Pagination, useTitle } from '../ui.jsx';

export default function Gallery() {
  useTitle('Galeri Karya');
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const kategori = params.get('kategori') ?? '';
  const page = Number(params.get('page')) || 1;
  const artworks = useApi(`/artworks${qs({ q, kategori, page, pageSize: 24 })}`);
  const categories = useApi('/categories?type=ARTWORK');

  const set = (patch) => setParams(Object.fromEntries(Object.entries({ q, kategori, page: 1, ...patch }).filter(([, v]) => v && v !== 1)));
  const filtered = q || kategori;

  return (
    <div className="container page">
      <header className="page-head">
        <h1>Galeri Karya</h1>
        <p className="lead">Portofolio karya siswa Desain Komunikasi Visual SMK Negeri 6 Surakarta.</p>
      </header>

      <div className="filter-bar">
        <form role="search" className="search search-wide" onSubmit={(e) => { e.preventDefault(); set({ q: new FormData(e.currentTarget).get('q').trim() }); }}>
          <label htmlFor="cari-galeri" className="visually-hidden">Cari judul karya atau nama pembuat</label>
          <input id="cari-galeri" name="q" type="search" defaultValue={q} key={q} placeholder="Cari judul atau pembuat" />
          <button type="submit" className="btn btn-secondary">Cari</button>
        </form>
        {categories.data?.length > 0 && (
          <ul className="chips" aria-label="Filter kategori">
            <li><button type="button" className="chip" aria-pressed={!kategori} onClick={() => set({ kategori: '' })}>Semua</button></li>
            {categories.data.map((c) => (
              <li key={c.id}><button type="button" className="chip" aria-pressed={kategori === c.slug} onClick={() => set({ kategori: c.slug })}>{c.name}</button></li>
            ))}
          </ul>
        )}
      </div>

      <Async
        state={artworks}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyState title={filtered ? 'Karya tidak ditemukan' : 'Belum ada karya yang diterbitkan'}>
            {filtered && <button type="button" className="btn btn-secondary" onClick={() => setParams({})}>Hapus filter</button>}
          </EmptyState>
        }
      >
        {(d) => (
          <>
            <p className="result-count" aria-live="polite">{d.total} karya</p>
            <ul className="grid">
              {d.items.map((a) => <li key={a.id}><ArtworkCard art={a} /></li>)}
            </ul>
            <Pagination page={d.page} pageSize={d.pageSize} total={d.total} onPage={(p) => set({ page: p })} />
          </>
        )}
      </Async>
    </div>
  );
}
