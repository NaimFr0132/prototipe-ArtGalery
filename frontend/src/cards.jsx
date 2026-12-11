import { Link } from 'react-router';
import { rupiah } from './api.js';
import { ITEM_TYPE, Picture, StatusBadge, WallLabel } from './ui.jsx';

export function ArtworkCard({ art }) {
  return (
    <Link to={`/galeri/${art.slug}`} className="card artwork-card">
      <Picture imageKey={art.image_key} alt={art.alt_text || art.title} focal={art.focal_point} width={480} height={360} />
      <WallLabel title={art.title} creator={art.creator} classLabel={art.class_label} category={art.category} />
    </Link>
  );
}

export const priceText = (price) => (price == null ? 'Hubungi pengelola' : rupiah(price));

export function CatalogCard({ item }) {
  return (
    <article className="card catalog-card">
      <Picture imageKey={item.image_key} alt={item.alt_text || item.name} width={480} height={360} />
      <div className="card-body">
        <p className="card-type">{ITEM_TYPE[item.item_type]} · {item.category}</p>
        <h3 className="card-title">{item.name}</h3>
        <p className="price">{priceText(item.price)}</p>
        {item.availability_status === 'UNAVAILABLE' && <StatusBadge status="UNAVAILABLE" />}
        <Link to={`/katalog/${item.id}`} className="btn btn-secondary card-cta" aria-label={`Lihat detail ${item.name}`}>Lihat Detail</Link>
      </div>
    </article>
  );
}
