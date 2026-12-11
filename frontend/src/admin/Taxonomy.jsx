import { useState } from 'react';
import { api, useApi } from '../api.js';
import { Async, EmptyState, Field, FormAlert, StatusBadge, useTitle } from '../ui.jsx';
import { useCan } from './AdminApp.jsx';

const TYPE_LABEL = { ARTWORK: 'Karya', PRODUCT: 'Produk', SERVICE: 'Layanan' };

// One form for create and edit: picking a row loads it into the form.
function useEditor(endpoint, reload) {
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e, toBody) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      await api(editing ? `${endpoint}/${editing.id}` : endpoint, { method: editing ? 'PATCH' : 'POST', body: toBody(new FormData(form)) });
      form.reset();
      setEditing(null);
      reload();
    } catch (err) {
      setErrors(err.fields);
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }
  return { editing, setEditing, errors, message, busy, onSubmit };
}

function Categories() {
  const can = useCan();
  const list = useApi('/admin/categories');
  const ed = useEditor('/admin/categories', list.reload);
  const c = ed.editing ?? {};
  return (
    <section className="section" aria-labelledby="kat-title">
      <h2 id="kat-title">Kategori</h2>
      {can('content.manage') && (
        <form key={c.id ?? 'baru'} className="form form-row panel" noValidate
          onSubmit={(e) => ed.onSubmit(e, (fd) => ({ name: fd.get('name'), categoryType: fd.get('categoryType'), isActive: fd.get('isActive') === 'on' }))}>
          <FormAlert message={ed.message} />
          <Field label="Nama kategori" name="name" error={ed.errors.name} required><input defaultValue={c.name} maxLength="80" /></Field>
          <Field label="Jenis" name="categoryType" error={ed.errors.categoryType} required hint={ed.editing ? 'Jenis tidak dapat diubah.' : undefined}>
            <select defaultValue={c.category_type ?? 'ARTWORK'} disabled={!!ed.editing}>
              {Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          {ed.editing && <label className="check"><input type="checkbox" name="isActive" defaultChecked={c.is_active} /> Aktif</label>}
          <div className="actions">
            {ed.editing && <button type="button" className="btn btn-secondary" onClick={() => ed.setEditing(null)}>Batal</button>}
            <button type="submit" className="btn btn-primary" disabled={ed.busy}>{ed.editing ? 'Simpan Kategori' : 'Tambah Kategori'}</button>
          </div>
        </form>
      )}
      <Async state={list} isEmpty={(d) => d.length === 0} empty={<EmptyState title="Belum ada kategori" />}>
        {(rows) => (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Nama</th><th scope="col">Jenis</th><th scope="col">Status</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td><td>{TYPE_LABEL[r.category_type]}</td><td><StatusBadge status={r.is_active ? 'ACTIVE' : 'INACTIVE'} /></td>
                    <td>{can('content.manage') && <button type="button" className="btn btn-ghost" onClick={() => ed.setEditing(r)} aria-label={`Ubah kategori ${r.name}`}>Ubah</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Async>
    </section>
  );
}

function Students() {
  const can = useCan();
  const list = useApi('/admin/students');
  const ed = useEditor('/admin/students', list.reload);
  const s = ed.editing ?? {};
  return (
    <section className="section" aria-labelledby="siswa-title">
      <h2 id="siswa-title">Profil siswa</h2>
      <p className="muted">Hanya nama tampilan dan kelas. Jangan isi NIS, NISN, alamat, atau nomor pribadi.</p>
      {can('content.manage') && (
        <form key={s.id ?? 'baru'} className="form form-row panel" noValidate
          onSubmit={(e) => ed.onSubmit(e, (fd) => ({ displayName: fd.get('displayName'), classLabel: fd.get('classLabel'), publicationConsent: fd.get('publicationConsent') === 'on' }))}>
          <FormAlert message={ed.message} />
          <Field label="Nama tampilan" name="displayName" error={ed.errors.displayName} required><input defaultValue={s.display_name} maxLength="80" /></Field>
          <Field label="Kelas" name="classLabel" error={ed.errors.classLabel}><input defaultValue={s.class_label ?? ''} maxLength="40" placeholder="XI DKV 2" /></Field>
          <label className="check"><input type="checkbox" name="publicationConsent" defaultChecked={s.publication_consent} /> Sekolah dan siswa menyetujui publikasi nama dan karya</label>
          <div className="actions">
            {ed.editing && <button type="button" className="btn btn-secondary" onClick={() => ed.setEditing(null)}>Batal</button>}
            <button type="submit" className="btn btn-primary" disabled={ed.busy}>{ed.editing ? 'Simpan Profil' : 'Tambah Siswa'}</button>
          </div>
        </form>
      )}
      <Async state={list} isEmpty={(d) => d.length === 0} empty={<EmptyState title="Belum ada profil siswa" />}>
        {(rows) => (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Nama</th><th scope="col">Kelas</th><th scope="col">Izin publikasi</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.display_name}</td><td>{r.class_label ?? '-'}</td>
                    <td>{r.publication_consent ? <span className="badge badge-ok">Diizinkan</span> : <span className="badge badge-muted">Belum</span>}</td>
                    <td>{can('content.manage') && <button type="button" className="btn btn-ghost" onClick={() => ed.setEditing(r)} aria-label={`Ubah profil ${r.display_name}`}>Ubah</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Async>
    </section>
  );
}

export function Taxonomy() {
  useTitle('Kategori dan siswa');
  return (
    <>
      <h1>Kategori &amp; Siswa</h1>
      <Categories />
      <Students />
    </>
  );
}
