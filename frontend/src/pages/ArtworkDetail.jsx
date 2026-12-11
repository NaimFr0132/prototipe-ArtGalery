import { Link, useParams } from 'react-router';
import { useApi } from '../api.js';
import { ArtworkCard } from '../cards.jsx';
import { Async, EmptyState, Picture, useTitle, WallLabel } from '../ui.jsx';

export default function ArtworkDetail() {
  const { slug } = useParams();
  const art = useApi(`/artworks/${encodeURIComponent(slug)}`);
  useTitle(art.data?.title ?? 'Detail karya');

  if (art.error?.status === 404) {
    return (
      <div className="container page">
        <EmptyState title="Karya tidak tersedia">
          <p>Karya ini mungkin sudah diarsipkan.</p>
          <Link to="/galeri" className="btn btn-secondary">Kembali ke Galeri</Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="container page">
      <Link to="/galeri" className="text-link back-link">Galeri Karya</Link>
      <Async state={art}>
        {(a) => (
          <>
            <article className="artwork-detail">
              {/* Detail never crops the work (design 7.2): contain, not cover. */}
              <div className="artwork-stage">
                <Picture imageKey={a.image_key} alt={a.alt_text || a.title} fit="contain" width={1200} height={900} priority />
              </div>
              <div className="artwork-info">
                <WallLabel titleAs="h1" title={a.title} creator={a.creator} classLabel={a.class_label} category={a.category} />
                {a.description && <p className="prose">{a.description}</p>}
              </div>
            </article>
            {a.related.length > 0 && (
              <section className="section" aria-labelledby="terkait">
                <h2 id="terkait">Karya terkait</h2>
                <ul className="grid">
                  {a.related.map((r) => <li key={r.id}><ArtworkCard art={r} /></li>)}
                </ul>
              </section>
            )}
          </>
        )}
      </Async>
    </div>
  );
}
