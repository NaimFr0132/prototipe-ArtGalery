import { useSearchParams } from 'react-router';
import { qs, useApi } from '../api.js';
import { CatalogCard } from '../cards.jsx';
import { Async, EmptyState, Pagination, useTitle } from '../ui.jsx';

const TABS = [['', 'Semua'], ['PRODUCT', 'Produk'], ['SERVICE', 'Layanan']];

export default function Catalog() {
  useTitle('Katalog TEFA');
  const [params, setParams] = useSearchParams();
  const type = params.get('type') ?? '';
  const kategori = params.get('kategori') ?? '';
  const urut = params.get('urut') ?? 'terbaru';
  const page = Number(params.get('page')) || 1;
  const items = useApi(`/catalog${qs({ type, kategori, urut, page, pageSize: 24 })}`);
  const categories = useApi(type ? `/categories?type=${type}` : null);

  const set = (patch) => setParams(Object.fromEntries(Object.entries({ type, kategori, urut, page: 1, ...patch }).filter(([k, v]) => v && !(k === 'page' && v === 1) && !(k === 'urut' && v === 'terbaru'))));

  return (
    <div className="container page">
      <header className="page-head">
        <h1>Katalog TEFA</h1>
        <p className="lead">Produk dan layanan kreatif hasil Teaching Factory DKV. Harga tertera adalah harga per unit.</p>
      </header>

      <div className="filter-bar">
        <div className="segmented" role="group" aria-label="Jenis item">
          {TABS.map(([v, label]) => (
            <button key={label} type="button" aria-pressed={type === v} onClick={() => set({ type: v, kategori: '' })}>{label}</button>
          ))}
        </div>
        {type && categories.data?.length > 0 && (
          <div className="field field-inline">
            <label htmlFor="kategori">Kategori</label>
            <select id="kategori" value={kategori} onChange={(e) => set({ kategori: e.target.value })}>
              <option value="">Semua kategori</option>
              {categories.data.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
            </select>
          </div>
        )}
        <div className="field field-inline">
          <label htmlFor="urut">Urutkan</label>
          <select id="urut" value={urut} onChange={(e) => set({ urut: e.target.value })}>
            <option value="terbaru">Terbaru</option>
            <option value="harga-terendah">Harga terendah</option>
            <option value="harga-tertinggi">Harga tertinggi</option>
          </select>
        </div>
      </div>

      <Async
        state={items}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyState title={type || kategori ? 'Tidak ada item untuk filter ini' : 'Katalog belum berisi item'}>
            {(type || kategori) && <button type="button" className="btn btn-secondary" onClick={() => setParams({})}>Tampilkan semua</button>}
          </EmptyState>
        }
      >
        {(d) => (
          <>
            <p className="result-count" aria-live="polite">{d.total} item</p>
            <ul className="grid">
              {d.items.map((i) => <li key={i.id}><CatalogCard item={i} /></li>)}
            </ul>
            <Pagination page={d.page} pageSize={d.pageSize} total={d.total} onPage={(p) => set({ page: p })} />
          </>
        )}
      </Async>
    </div>
  );
}
