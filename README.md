# POS Retail — RoboKasir

Prototipe web POS statis untuk toko retail, siap diterbitkan dengan **GitHub Pages** dan dibuka melalui Chrome desktop maupun mobile. Aplikasi tidak memakai backend atau library eksternal; data contoh dan perubahan pengguna disimpan di `localStorage` browser.

## Cara menjalankan lokal

Buka `index.html` langsung, atau jalankan server statis dari folder ini:

```bash
python3 -m http.server 8000
```

Lalu buka `http://localhost:8000`.

## Cara menerbitkan ke GitHub Pages

1. Unggah `index.html`, `styles.css`, `app.js`, dan `README.md` ke root repository.
2. Buka **Settings → Pages** di GitHub.
3. Pada **Build and deployment**, pilih **Deploy from a branch**.
4. Pilih branch utama dan folder `/ (root)`, lalu simpan.
5. Buka URL GitHub Pages yang diberikan melalui Chrome.

## Data contoh

Klik **Gunakan Data Contoh** pada pengaturan awal.

- Password Kepala Outlet contoh: `admin123`
- PIN Budi: `1234`
- PIN Anggi: `2345`
- PIN Rena: `3456`

Data contoh mencakup Cabang Jakarta dan Bandung, tiga outlet, produk per outlet, karyawan, dan member.

## Fitur prototipe

- Pengaturan awal Cabang → Outlet → Kepala Outlet + password; tambah cabang/outlet lewat pengaturan awal lagi.
- Login Cabang → Outlet sesuai cabang → Kepala Outlet + password; akses Admin terkunci pada outlet aktif.
- Sidebar final Admin outlet dan mode Kasir terbatas.
- Dashboard Admin dan Dashboard Kasir, termasuk Saldo Awal, Saldo Tunai, Saldo Non-Tunai, 10 Stok yang Harus Dijual, dan popup Stok yang Harus Di Order (<20).
- Master Nama Barang per outlet: No, Nama Barang, Kode Produk, Harga Modal, Harga Jual, Stok, Kategori, Status.
- Kode Produk wajib dan boleh duplikat, Harga Jual boleh Rp0, stok outlet boleh minus, tanpa scan kode.
- Tambah/edit/hapus produk, kategori bersama semua outlet, hapus kategori memindahkan produk ke Tanpa Kategori.
- Edit massal semua produk dan Edit Harga Jual Massal berdasarkan Kode Produk atau Kode Produk + Kategori, dengan pembulatan tingkat harga sesuai spesifikasi.
- Import CSV yang mengganti master outlet aktif; satu baris error membatalkan seluruh import.
- Kasir: pencarian mengandung teks, hasil hilang setelah produk diklik, keranjang persisten setelah refresh, QTY klik kosong, nominal item menghitung QTY bulat ke bawah, hapus item, diskon persen/nominal.
- Karyawan berstatus Masuk wajib dipilih pada setiap transaksi; member opsional.
- Pembayaran Tunai dengan Uang Pas/5.000/10.000/20.000/50.000/100.000 yang menambah uang diterima.
- Non-tunai EDC-BRI, EDC-BCA, QR-SPAY, QR-GOPAY.
- Split payment tunai dahulu, sisa non-tunai, tanpa kembalian.
- Setelah Bayar: Kirim Digital atau Cetak Struk 80 mm; kode transaksi acak 6 huruf-angka.
- Member Silver 5%, Gold 10%, Platinum 30%; 1 poin = Rp1; tukar hanya kelipatan 25.000; transaksi diskon/tukar poin tidak mendapat poin baru; reset poin tahunan.
- Riwayat transaksi dan Void hanya pada shift serta hari yang sama.
- Pengeluaran memiliki pilihan Nama Karyawan berstatus Masuk dan mengikuti kolom Accurate POS Indonesia: Kategori Biaya, Nominal Pembayaran, Biaya/keterangan, Lampiran. Tombol Lihat Kategori membuka pop-up 12 kategori biaya beserta contoh pengeluaran dan tombol Pilih. Kasir dapat menambah Kategori Biaya untuk semua outlet; pengeluaran tunai mengurangi Saldo Tunai.
- Shift manual dengan modal awal wajib, Tutup Kasir nominal tunai/non-tunai, Cetak Penjualan Produk, Cetak Omset, lalu Absensi Karyawan Pulang dengan PIN sampai semua Masuk menjadi Libur.
- Master karyawan Shift 1, Nama Karyawan, Cabang, Outlet, PIN, Status; absensi masuk/pulang.
- Laporan Penjualan, Pembayaran, Barang & Laba, Member & Poin, dan Void dengan filter dasar serta ekspor CSV/cetak.
- Tanya Admin AI berbasis data lokal: stok terbanyak, kode transaksi, omset sekarang/minggu 7 hari sampai kemarin/bulan, pengeluaran terbaru, Void, absensi, saldo; mode Kasir dibatasi.
- Briefing hari ini sekali saat mode Kasir pertama dibuka pada/setelah 09.00.
- RoboKasir robot kasir beranimasi tanpa suara; klik untuk Tanya Admin AI dan Mode Cepat untuk menyembunyikannya.

## Keterbatasan

Ini prototipe frontend. Password/PIN contoh dan data tersimpan di browser, belum ada autentikasi server, sinkronisasi antarperangkat, pembayaran nyata, printer khusus, atau keamanan produksi. Lampiran pengeluaran hanya menyimpan nama file, bukan isi file. Kirim Digital menyediakan salin teks dan tautan WhatsApp generik.
