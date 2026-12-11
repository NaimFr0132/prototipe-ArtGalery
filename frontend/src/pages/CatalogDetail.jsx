import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useApi } from '../api.js';
import { useCart } from '../cart.jsx';
import { priceText } from '../cards.jsx';
import { Async, EmptyState, Field, ITEM_TYPE, Picture, StatusBadge, useTitle } from '../ui.jsx';

export default function CatalogDetail() {
  const { id } = useParams();
  const item = useApi(`/catalog/${encodeURIComponent(id)}`);
  const site = useApi('/site');
  const cart = useCart();
  const navigate = useNavigate();
  const [added, setAdded] = useState(false);
  useTitle(item.data?.name ?? 'Detail item');

  if (item.error?.status === 404) {
    return (
      <div className="container page">
        <EmptyState title="Item tidak tersedia">
          <Link to="/katalog" className="btn btn-secondary">Kembali ke Katalog</Link>
        </EmptyState>
      </div>
    );
  }

  function add(e, goToCheckout) {
    const form = e.currentTarget.form;
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    cart.add(item.data, Number(fd.get('quantity')), fd.get('note').trim());
    if (goToCheckout) navigate('/pesan');
    else setAdded(true);
  }

  return (
    <div className="container page">
      <Link to="/katalog" className="text-link back-link">Katalog TEFA</Link>
      <Async state={item}>
        {(i) => {
          const orderable = i.availability_status === 'AVAILABLE' && i.price != null;
          return (
            <article className="item-detail">
              <div className="artwork-stage">
                <Picture imageKey={i.image_key} alt={i.alt_text || i.name} fit="contain" width={1200} height={900} priority />
              </div>
              <div className="item-info">
                <p className="card-type">{ITEM_TYPE[i.item_type]} · {i.category}</p>
                <h1>{i.name}</h1>
                <p className="price price-lg">{priceText(i.price)}</p>
                <StatusBadge status={i.availability_status} />
                <dl className="specs">
                  {i.lead_time && <><dt>Lama pengerjaan</dt><dd>{i.lead_time}</dd></>}
                  {i.terms && <><dt>Syarat pemesanan</dt><dd className="prose">{i.terms}</dd></>}
                </dl>
                {i.description && <p className="prose">{i.description}</p>}

                {orderable ? (
                  <form className="form order-box" onSubmit={(e) => e.preventDefault()}>
                    <Field label="Jumlah" name="quantity" required>
                      <input type="number" min="1" max="999" defaultValue="1" inputMode="numeric" />
                    </Field>
                    <Field label={i.item_type === 'SERVICE' ? 'Brief kebutuhan' : 'Catatan'} name="note"
                      hint={i.item_type === 'SERVICE' ? 'Misalnya ukuran, format, tenggat, dan referensi.' : undefined}>
                      <textarea rows="3" maxLength="1000" />
                    </Field>
                    <div className="actions">
                      <button type="button" className="btn btn-primary" onClick={(e) => add(e, true)}>Pesan Item Ini</button>
                      <button type="button" className="btn btn-secondary" onClick={(e) => add(e, false)}>Tambah ke daftar pesanan</button>
                    </div>
                    {added && <p className="alert alert-ok" role="status">Ditambahkan. <Link to="/pesan" className="text-link">Lanjut ke pemesanan</Link></p>}
                  </form>
                ) : (
                  <div className="alert alert-warn" role="note">
                    {i.price == null
                      ? <>Harga item ini belum ditetapkan. Hubungi pengelola TEFA: {site.data?.contact ?? '…'}</>
                      : 'Item ini sedang tidak tersedia untuk dipesan.'}
                  </div>
                )}
              </div>
            </article>
          );
        }}
      </Async>
    </div>
  );
}
