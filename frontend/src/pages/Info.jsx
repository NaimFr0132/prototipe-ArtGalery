import { Link } from 'react-router';
import { useApi } from '../api.js';
import { EmptyState, useTitle } from '../ui.jsx';

export function About() {
  useTitle('Tentang TEFA');
  return (
    <div className="container page prose-page">
      <h1>Tentang Teaching Factory DKV</h1>
      <p className="lead">Teaching Factory (TEFA) adalah model pembelajaran kejuruan yang menggabungkan kegiatan belajar dengan praktik produksi nyata, dalam suasana yang menyerupai dunia kerja.</p>
      <h2>Apa yang ada di RuangKarya</h2>
      <ul className="prose-list">
        <li><Link to="/galeri" className="text-link">Galeri Karya</Link>: portofolio digital karya siswa Desain Komunikasi Visual, lengkap dengan judul, kategori, deskripsi, dan nama pembuat yang telah mengizinkan publikasi.</li>
        <li><Link to="/katalog" className="text-link">Katalog TEFA</Link>: produk dan layanan kreatif yang dikerjakan siswa bersama guru, dengan harga dan ketersediaan yang jelas.</li>
        <li>Pemesanan daring: pilih item, kirim data pesanan, lalu konfirmasi pembayaran ke rekening resmi sekolah. Bukti transaksi terbit setelah pengelola memeriksa pembayaran.</li>
      </ul>
      <h2>Mengapa ada platform ini</h2>
      <p>Sebelumnya karya siswa serta produk dan layanan TEFA belum terhimpun dalam satu media. RuangKarya menyatukan publikasi karya, katalog, dan pemesanan agar informasi mudah ditemukan dan alur pemesanan jelas dari awal sampai bukti transaksi.</p>
    </div>
  );
}

export function Privacy() {
  useTitle('Kebijakan Privasi');
  const site = useApi('/site');
  return (
    <div className="container page prose-page">
      <h1>Kebijakan Privasi</h1>
      <h2>Data yang kami kumpulkan</h2>
      <p>Saat memesan: nama, email, nomor kontak, alamat pengiriman (bila diisi), catatan pesanan, serta data dan bukti pembayaran yang Anda unggah.</p>
      <h2>Tujuan</h2>
      <p>Data hanya dipakai untuk memproses pesanan, memverifikasi pembayaran, dan menghubungi Anda tentang pesanan tersebut.</p>
      <h2>Siapa yang dapat mengakses</h2>
      <p>Hanya pengelola TEFA yang berwenang. Bukti pembayaran disimpan secara privat dan tidak pernah tampil di halaman publik. Halaman status pesanan hanya dapat dibuka dengan kode akses milik Anda.</p>
      <h2>Lama penyimpanan</h2>
      <p>[KEBIJAKAN RETENSI DATA SEKOLAH]</p>
      <h2>Karya dan identitas siswa</h2>
      <p>Karya dan nama siswa hanya ditampilkan setelah ada izin publikasi. Kami tidak menampilkan NIS, NISN, alamat, atau nomor pribadi siswa.</p>
      <h2>Kontak</h2>
      <p>{site.data?.contact ?? '…'}</p>
    </div>
  );
}

export function NotFound() {
  useTitle('Halaman tidak ditemukan');
  return (
    <div className="container page">
      <EmptyState title="Halaman tidak ditemukan">
        <Link to="/" className="btn btn-secondary">Kembali ke Beranda</Link>
      </EmptyState>
    </div>
  );
}
