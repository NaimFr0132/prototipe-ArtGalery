import { useState } from 'react';
import { api, useApi } from '../api.js';
import { Async, Field, FormAlert, StatusBadge, useTitle } from '../ui.jsx';
import { ROLE_LABELS, useAuth } from './AdminApp.jsx';

function RoleChecks({ name, selected = [], error }) {
  return (
    <fieldset className="field">
      <legend>Peran</legend>
      {Object.entries(ROLE_LABELS).map(([code, label]) => (
        <label key={code} className="check"><input type="checkbox" name={name} value={code} defaultChecked={selected.includes(code)} /> {label}</label>
      ))}
      {error && <p className="field-error">{error}</p>}
    </fieldset>
  );
}

function UserRow({ u, me, onSaved }) {
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setMessage(null);
    try {
      await api(`/admin/users/${u.id}`, { method: 'PATCH', body: { roles: fd.getAll('roles'), isActive: fd.get('isActive') === 'on' } });
      onSaved();
    } catch (err) {
      setMessage(err.fields?.roles ?? err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className="panel">
      <form className="form-row" onSubmit={onSubmit}>
        <div>
          <p className="cart-name">{u.display_name}{u.id === me && <span className="muted"> (Anda)</span>}</p>
          <p className="muted">{u.email}</p>
          <StatusBadge status={u.is_active ? 'ACTIVE' : 'INACTIVE'} />
        </div>
        <RoleChecks name="roles" selected={u.roles} />
        <label className="check"><input type="checkbox" name="isActive" defaultChecked={u.is_active} /> Akun aktif</label>
        <button type="submit" className="btn btn-secondary" disabled={busy}>Simpan</button>
      </form>
      <FormAlert message={message} />
    </li>
  );
}

export function UsersAdmin() {
  useTitle('Akun admin');
  const { user } = useAuth();
  const list = useApi('/admin/users');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onCreate(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      await api('/admin/users', { method: 'POST', body: { email: fd.get('email'), displayName: fd.get('displayName'), password: fd.get('password'), roles: fd.getAll('roles') } });
      form.reset();
      list.reload();
    } catch (err) {
      setErrors(err.fields);
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Akun Admin</h1>
      <p className="muted">Setiap pengelola memakai akun sendiri. Perubahan peran atau status langsung mengakhiri sesi akun tersebut.</p>
      <Async state={list}>
        {(users) => <ul className="stack">{users.map((u) => <UserRow key={`${u.id}-${u.roles}-${u.is_active}`} u={u} me={user.id} onSaved={list.reload} />)}</ul>}
      </Async>
      <section className="section" aria-labelledby="akun-baru">
        <h2 id="akun-baru">Tambah akun</h2>
        <form className="form form-narrow panel" onSubmit={onCreate} noValidate>
          <FormAlert message={message} />
          <Field label="Nama" name="displayName" error={errors.displayName} required><input maxLength="80" /></Field>
          <Field label="Email" name="email" error={errors.email} required><input type="email" autoComplete="off" /></Field>
          <Field label="Password awal" name="password" error={errors.password} hint="Minimal 12 karakter. Sampaikan secara pribadi, bukan lewat grup." required>
            <input type="password" autoComplete="new-password" minLength="12" />
          </Field>
          <RoleChecks name="roles" error={errors.roles} />
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Tambah Akun'}</button>
        </form>
      </section>
    </>
  );
}
