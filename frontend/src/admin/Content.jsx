import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { api, formatDate, qs, rupiah, useApi } from '../api.js';
import { Async, EmptyState, Field, FormAlert, ITEM_TYPE, Pagination, Picture, StatusBadge, useTitle } from '../ui.jsx';
import { useCan } from './AdminApp.jsx';

const FOCAL = [['50% 50%', 'Tengah'], ['50% 0%', 'Atas'], ['50% 100%', 'Bawah'], ['0% 50%', 'Kiri'], ['100% 50%', 'Kanan']];

function Flash() {
  const { state } = useLocation();
  return state?.flash ? <div className="alert alert-ok" role="status">{state.flash}</div> : null;
}

function ListFilters({ q, onSearch, children }) {
  return (
    <div className="filter-bar">
      <form role="search" className="search" onSubmit={(e) => { e.preventDefault(); onSearch(new FormData(e.currentTarget).get('q').trim()); }}>
        <label htmlFor="cari-admin" className="visually-hidden">Cari</label>
        <input id="cari-admin" name="q" type="search" defaultValue={q} key={q} placeholder="Cari nama atau judul" />
        <button type="submit" className="btn btn-secondary">Cari</button>
      </form>
      {children}
    </div>
  );
}

function useListParams(keys) {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(keys.map((k) => [k, params.get(k) ?? '']));
  const page = Number(params.get('page')) || 1;
  const set = (patch) => setParams(Object.fromEntries(Object.entries({ ...values, page: 1, ...patch }).filter(([k, v]) => v && !(k === 'page' && v === 1))));
  return { ...values, page, set };
}

// Submits a multipart form, keeps typed values on error, and returns to the list on success.
function useSaveForm(endpoint, method, backTo, flash) {
  const navigate = useNavigate();
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (!fd.get('image')?.size) fd.delete('image');
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      await api(endpoint, { method, form: fd });
      navigate(backTo, { state: { flash } });
    } catch (err) {
      setErrors(err.fields);
      setMessage(err.message);
      window.scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  }
  return { errors, message, busy, onSubmit };
}

export function ArtworksAdmin() {
  useTitle('Karya siswa');
  const can = useCan();
  const { q, status, page, set } = useListParams(['q', 'status']);
  const list = useApi(`/admin/artworks${qs({ q, status, page })}`);
  return (
    <>
      <div className="admin-head">
        <h1>Karya Siswa</h1>
        {can('content.manage') && <Link to="/admin/karya/baru" className="btn btn-primary">Tambah Karya</Link>}
      </div>
      <Flash />
      <ListFilters q={q} onSearch={(v) => set({ q: v })}>
        <div className="field field-inline">
          <label htmlFor="status">Status</label>
          <select id="status" value={status} onChange={(e) => set({ status: e.target.value })}>
            <option value="">Semua</option><option value="DRAFT">Draf</option><option value="PUBLISHED">Terbit</option><option value="ARCHIVED">Diarsipkan</option>
          </select>
        </div>
      </ListFilters>
      <Async state={list} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={q || status ? 'Tidak ada karya untuk filter ini' : 'Belum ada karya'} />}>
        {(d) => (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">Karya</th><th scope="col">Kategori</th><th scope="col">Pembuat</th><th scope="col">Status</th><th scope="col">Diperbarui</th></tr></thead>
                <tbody>
                  {d.items.map((a) => (
                    <tr key={a.id}>
                      <td className="cell-media">
                        <Picture imageKey={a.image_key} alt="" focal={a.focal_point} width={64} height={48} className="thumb" />
                        <Link to={`/admin/karya/${a.id}`} className="text-link">{a.title}</Link>
                      </td>
                      <td>{a.category}</td>
                      <td>{a.creator ?? <span className="muted">Tanpa kredit</span>}</td>
                      <td><StatusBadge status={a.publication_status} /></td>
                      <td>{formatDate(a.updated_at)}</td>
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

export function ArtworkForm() {
  const { id } = useParams();
  const isNew = id === 'baru';
  useTitle(isNew ? 'Tambah karya' : 'Ubah karya');
  const can = useCan();
  const record = useApi(isNew ? null : `/admin/artworks/${id}`);
  const categories = useApi('/admin/categories');
  const students = useApi('/admin/students');
  const form = useSaveForm(isNew ? '/admin/artworks' : `/admin/artworks/${id}`, isNew ? 'POST' : 'PATCH', '/admin/karya', 'Karya disimpan.');

  const render = (a) => (
    <form className="form form-narrow" onSubmit={form.onSubmit} noValidate>
      <FormAlert message={form.message} />
      <fieldset disabled={!can('content.manage') || form.busy}>
        <Field label="Judul" name="title" error={form.errors.title} required><input defaultValue={a.title} maxLength="150" /></Field>
        <Field label="Kategori" name="categoryId" error={form.errors.categoryId} required>
          <select defaultValue={a.category_id ?? ''}>
            <option value="" disabled>Pilih kategori karya</option>
            {categories.data?.filter((c) => c.category_type === 'ARTWORK').map((c) => <option key={c.id} value={c.id}>{c.name}{c.is_active ? '' : ' (nonaktif)'}</option>)}
          </select>
        </Field>
        <Field label="Pembuat" name="studentId" error={form.errors.studentId} hint="Hanya siswa dengan izin publikasi yang karyanya dapat diterbitkan.">
          <select defaultValue={a.student_id ?? ''}>
            <option value="">Tanpa kredit siswa</option>
            {students.data?.map((s) => <option key={s.id} value={s.id}>{s.display_name}{s.class_label ? `, ${s.class_label}` : ''}{s.publication_consent ? '' : ' (belum izin publikasi)'}</option>)}
          </select>
        </Field>
        <Field label="Deskripsi" name="description" error={form.errors.description}><textarea rows="5" maxLength="5000" defaultValue={a.description} /></Field>
        {a.image_key && <div className="current-image"><Picture imageKey={a.image_key} alt={a.alt_text} fit="contain" width={320} height={240} /><p className="small muted">Gambar saat ini</p></div>}
        <Field label={a.image_key ? 'Ganti gambar' : 'Gambar karya'} name="image" error={form.errors.image} hint="JPG, PNG, atau WebP, maksimal 5 MB.">
          <input type="file" accept="image/jpeg,image/png,image/webp" />
        </Field>
        <Field label="Teks alternatif gambar" name="altText" error={form.errors.altText} hint="Jelaskan isi gambar untuk pengguna pembaca layar. Wajib bila ada gambar.">
          <input defaultValue={a.alt_text} maxLength="300" />
        </Field>
        <Field label="Titik fokus thumbnail" name="focalPoint" error={form.errors.focalPoint} hint="Bagian gambar yang tetap terlihat saat thumbnail dipotong. Halaman detail selalu menampilkan gambar utuh.">
          <select defaultValue={a.focal_point ?? '50% 50%'}>{FOCAL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </Field>
        <Field label="Status publikasi" name="publicationStatus" error={form.errors.publicationStatus} required>
          <select defaultValue={a.publication_status ?? 'DRAFT'}>
            <option value="DRAFT">Draf</option><option value="PUBLISHED">Terbit</option><option value="ARCHIVED">Diarsipkan</option>
          </select>
        </Field>
        <div className="actions">
          <Link to="/admin/karya" className="btn btn-secondary">Batal</Link>
          <button type="submit" className="btn btn-primary">{form.busy ? 'Menyimpan…' : 'Simpan Karya'}</button>
        </div>
      </fieldset>
    </form>
  );

  return (
    <>
      <h1>{isNew ? 'Tambah Karya' : 'Ubah Karya'}</h1>
      {isNew ? render({}) : <Async state={record}>{render}</Async>}
    </>
  );
}

export function CatalogAdmin() {
  useTitle('Produk dan layanan');
  const can = useCan();
  const { q, type, page, set } = useListParams(['q', 'type']);
  const list = useApi(`/admin/catalog${qs({ q, type, page })}`);
  return (
    <>
      <div className="admin-head">
        <h1>Produk &amp; Layanan</h1>
        {can('catalog.manage') && <Link to="/admin/katalog/baru" className="btn btn-primary">Tambah Item</Link>}
      </div>
      <Flash />
      <ListFilters q={q} onSearch={(v) => set({ q: v })}>
        <div className="field field-inline">
          <label htmlFor="jenis">Jenis</label>
          <select id="jenis" value={type} onChange={(e) => set({ type: e.target.value })}>
            <option value="">Semua</option><option value="PRODUCT">Produk</option><option value="SERVICE">Layanan</option>
          </select>
        </div>
      </ListFilters>
      <Async state={list} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={q || type ? 'Tidak ada item untuk filter ini' : 'Belum ada item katalog'} />}>
        {(d) => (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">Item</th><th scope="col">Jenis</th><th scope="col" className="num">Harga</th><th scope="col">Ketersediaan</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {d.items.map((i) => (
                    <tr key={i.id}>
                      <td className="cell-media">
                        <Picture imageKey={i.image_key} alt="" width={64} height={48} className="thumb" />
                        <Link to={`/admin/katalog/${i.id}`} className="text-link">{i.name}</Link>
                      </td>
                      <td>{ITEM_TYPE[i.item_type]} · {i.category}</td>
                      <td className="num">{i.price == null ? <span className="muted">Belum ditetapkan</span> : rupiah(i.price)}</td>
                      <td><StatusBadge status={i.availability_status} /></td>
                      <td><StatusBadge status={i.status} /></td>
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

export function CatalogForm() {
  const { id } = useParams();
  const isNew = id === 'baru';
  useTitle(isNew ? 'Tambah item katalog' : 'Ubah item katalog');
  const can = useCan();
  const record = useApi(isNew ? null : `/admin/catalog/${id}`);
  const categories = useApi('/admin/categories');
  const form = useSaveForm(isNew ? '/admin/catalog' : `/admin/catalog/${id}`, isNew ? 'POST' : 'PATCH', '/admin/katalog', 'Item katalog disimpan.');
  const [itemType, setItemType] = useState(null);

  const render = (i) => {
    const type = itemType ?? i.item_type ?? 'PRODUCT';
    return (
      <form className="form form-narrow" onSubmit={form.onSubmit} noValidate>
        <FormAlert message={form.message} />
        <fieldset disabled={!can('catalog.manage') || form.busy}>
          <Field label="Nama" name="name" error={form.errors.name} required><input defaultValue={i.name} maxLength="150" /></Field>
          <Field label="Jenis" name="itemType" error={form.errors.itemType} required>
            <select value={type} onChange={(e) => setItemType(e.target.value)}><option value="PRODUCT">Produk</option><option value="SERVICE">Layanan</option></select>
          </Field>
          <Field label="Kategori" name="categoryId" error={form.errors.categoryId} required>
            <select defaultValue={i.category_id ?? ''} key={type}>
              <option value="" disabled>Pilih kategori {ITEM_TYPE[type].toLowerCase()}</option>
              {categories.data?.filter((c) => c.category_type === type).map((c) => <option key={c.id} value={c.id}>{c.name}{c.is_active ? '' : ' (nonaktif)'}</option>)}
            </select>
          </Field>
          <Field label="Harga (Rp)" name="price" error={form.errors.price} hint="Kosongkan bila harga belum ditetapkan. Item tanpa harga tampil sebagai 'Hubungi pengelola' dan belum dapat dipesan.">
            <input type="number" min="0" inputMode="numeric" defaultValue={i.price ?? ''} />
          </Field>
          <Field label="Deskripsi" name="description" error={form.errors.description}><textarea rows="5" maxLength="5000" defaultValue={i.description} /></Field>
          <Field label="Lama pengerjaan" name="leadTime" error={form.errors.leadTime} hint="Contoh: 3 sampai 5 hari kerja."><input defaultValue={i.lead_time ?? ''} maxLength="120" /></Field>
          <Field label="Syarat pemesanan" name="terms" error={form.errors.terms}><textarea rows="3" maxLength="2000" defaultValue={i.terms ?? ''} /></Field>
          {i.image_key && <div className="current-image"><Picture imageKey={i.image_key} alt={i.alt_text} fit="contain" width={320} height={240} /><p className="small muted">Gambar saat ini</p></div>}
          <Field label={i.image_key ? 'Ganti gambar' : 'Gambar'} name="image" error={form.errors.image} hint="JPG, PNG, atau WebP, maksimal 5 MB.">
            <input type="file" accept="image/jpeg,image/png,image/webp" />
          </Field>
          <Field label="Teks alternatif gambar" name="altText" error={form.errors.altText} hint="Wajib bila ada gambar."><input defaultValue={i.alt_text} maxLength="300" /></Field>
          <Field label="Ketersediaan" name="availabilityStatus" error={form.errors.availabilityStatus} required>
            <select defaultValue={i.availability_status ?? 'AVAILABLE'}><option value="AVAILABLE">Tersedia</option><option value="UNAVAILABLE">Tidak tersedia</option></select>
          </Field>
          <Field label="Status" name="status" error={form.errors.status} required hint="Nonaktifkan item lama alih-alih menghapus, agar riwayat pesanan tetap utuh.">
            <select defaultValue={i.status ?? 'ACTIVE'}><option value="ACTIVE">Aktif (tampil di katalog)</option><option value="INACTIVE">Nonaktif</option></select>
          </Field>
          <div className="actions">
            <Link to="/admin/katalog" className="btn btn-secondary">Batal</Link>
            <button type="submit" className="btn btn-primary">{form.busy ? 'Menyimpan…' : 'Simpan Item'}</button>
          </div>
        </fieldset>
      </form>
    );
  };

  return (
    <>
      <h1>{isNew ? 'Tambah Item Katalog' : 'Ubah Item Katalog'}</h1>
      {isNew ? render({}) : <Async state={record}>{render}</Async>}
    </>
  );
}
