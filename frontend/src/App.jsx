import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { CartProvider } from './cart.jsx';
import Layout from './Layout.jsx';
import ArtworkDetail from './pages/ArtworkDetail.jsx';
import Catalog from './pages/Catalog.jsx';
import CatalogDetail from './pages/CatalogDetail.jsx';
import Checkout from './pages/Checkout.jsx';
import Gallery from './pages/Gallery.jsx';
import Home from './pages/Home.jsx';
import { About, NotFound, Privacy } from './pages/Info.jsx';
import OrderLookup from './pages/OrderLookup.jsx';
import { Loading } from './ui.jsx';

// Visitors never download the admin bundle.
const Admin = lazy(() => import('./admin/AdminApp.jsx'));

export default function App() {
  return (
    <Routes>
      <Route path="admin/*" element={<Suspense fallback={<Loading label="Memuat halaman admin" />}><Admin /></Suspense>} />
      <Route element={<CartProvider><Layout /></CartProvider>}>
        <Route index element={<Home />} />
        <Route path="galeri" element={<Gallery />} />
        <Route path="galeri/:slug" element={<ArtworkDetail />} />
        <Route path="katalog" element={<Catalog />} />
        <Route path="katalog/:id" element={<CatalogDetail />} />
        <Route path="pesan" element={<Checkout />} />
        <Route path="cek-pesanan" element={<OrderLookup />} />
        <Route path="tentang" element={<About />} />
        <Route path="privasi" element={<Privacy />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
