# SPESIFIKASI KEBUTUHAN PRODUK (PRD) - THE TRIFTING WEBAPP
================================================================================
DOKUMEN ARSITEKTUR SISTEM & BLUEPRINT RESMI (ZettBOT by Zettbos)
STATUS DOKUMEN: MENUNGGU PERSETUJUAN PENGGUNA (PENDING APPROVAL)
================================================================================

================================================================================
ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)
================================================================================

## 1. NAMA PROJEK & PROBLEM STATEMENT
- **Nama Aplikasi:** The TRifting (Web E-Commerce Thrifting & Admin Management)
- **Problem Statement:** 
  Toko thrift pakaian dan aksesoris memiliki karakteristik unik: **stok barang bersifat 1-of-1 (hanya 1 pcs per barang)**. Jika pembeli terlambat atau terjadi double order bersamaan, pembeli akan kecewa. Transaksi dan closing dilakukan via WhatsApp, namun pencatatan manual via chat sering menimbulkan stok ganda, hitungan omzet/laba berantakan, dan barang yang dibooking tanpa kepastian bayar.
- **Solusi:**
  Aplikasi Web statis (HTML/CSS/JS murni) yang ultra-ringan, berpenampilan modern streetwear dark-mode (mengacu pada referensi visual URBANX), terintegrasi dengan Google Apps Script Web App dan Google Sheets sebagai database real-time. Dilengkapi mekanisme atomic lock (`LockService`) untuk menjamin stok 1-pcs tidak dibooking ganda, checkout otomatis via WhatsApp, serta dashboard admin terlindungi PIN untuk mengelola stok, status, dan analitik profit toko.

---

## 2. PERAN PENGGUNA (USER ROLES)
1. **Pembeli (Guest / Customer):**
   - Mengakses katalog produk via HP/PC tanpa perlu login/registrasi akun.
   - Filter & pencarian instan (kategori, ukuran, kondisi, harga, keyword).
   - Melihat detail ukuran presisi (lebar dada, panjang) dan foto multi-angle serta catatan minus.
   - Memasukkan ke keranjang dan checkout via WhatsApp dengan verifikasi real-time ke server.
   - Melihat jadwal drop barang baru ("Next Drop Countdown").
2. **Admin Toko (Owner / Staff):**
   - Dilindungi autentikasi PIN di sisi server (backend Apps Script).
   - Mengelola katalog: Tambah, edit, hapus, ubah status (Tersedia / Dibooking / Terjual).
   - Otomatis mencatat penjualan ke sheet `Transaksi` saat status diubah menjadi "Terjual" (mencatat laba bersih otomatis).
   - Memantau ringkasan metrik: Stok aktif, penjualan hari ini/bulan ini, omzet, laba bersih, barang paling cepat laku.
   - Memantau peringatan barang dibooking > 24 jam untuk follow-up/cancel booking.
   - Kelola direktori pembeli & riwayat belanja.
   - Ekspor data transaksi/stok ke CSV/Spreadsheet.

---

## 3. ARSITEKTUR & LINGKUNGAN KERJA
- **Frontend:**
  - HTML5, CSS3 murni, dan Vanilla JavaScript (ES6+).
  - Tanpa framework (No React/Vue), tanpa Node.js build step (No Webpack/Vite).
  - Hosting: Vercel (Gratis, HTTPS otomatis, CDN global ultra cepat).
- **Backend & API:**
  - Google Apps Script (GAS) dideploy sebagai Web App dengan izin akses `Execute as: Me` dan `Who has access: Anyone`.
  - Berkomunikasi lewat protokol HTTP `doGet` dan `doPost`.
  - Menggunakan header `Content-Type: text/plain` pada `fetch` POST untuk bypass CORS preflight restriction bawaan Google Apps Script.
  - Dilindungi `LockService.getScriptLock()` untuk menangani *race condition* (2 pembeli checkout barang 1 pcs bersamaan).
- **Database:**
  - Google Sheets sebagai relational database spreadsheet.
  - Skema lembar kerja tanpa underscore: `Produk`, `Transaksi`, `Pembeli`, `Pengaturan`.
  - Pembacaan backend berbasis indeks kolom (*Index-Based Mapping*), aman dari perubahan nama label header.
- **Penyimpanan Gambar:**
  - Link eksternal (URL publik dari Vercel `/assets/products/`, ImgBB, Cloudinary, atau Google Drive direct link).

---

## 4. DESAIN BASIS DATA (GOOGLE SHEETS)
Dilarang menggunakan karakter underscore (`_`) pada nama tab sheet. 

### A. Sheet: `Produk`
Menyimpan master data barang thrift (1 barang = 1 pcs).
| Kolom | Indeks | Nama Header | Tipe Data | Contoh Nilai | Keterangan |
|---|:---:|---|---|---|---|
| A | 0 | ID Produk | String | `TRF-202611-001` | Kode unik sekuensial otomatis |
| B | 1 | Nama Produk | String | `Vintage Carhartt Detroit Jacket` | Nama produk lengkap |
| C | 2 | Kategori | String | `Jackets` | T-Shirts, Hoodies, Jackets, Pants, Accessories |
| D | 3 | Ukuran | String | `L (P: 68, LD: 116)` | Ukuran tag dan detail cm |
| E | 4 | Lebar Dada | Number | `58` | Ukuran cm (setengah lingkar dada) |
| F | 5 | Panjang | Number | `68` | Ukuran panjang cm |
| G | 6 | Kondisi | String | `Like New` | Like New / Good / Ada Minus |
| H | 7 | Catatan Minus | String | `Pudar tipis di kerah, kancing aman` | Deskripsi minus jika ada |
| I | 8 | Harga Modal | Number | `250000` | Rahasia admin (HPP) |
| J | 9 | Harga Jual | Number | `450000` | Harga tampil ke pembeli |
| K | 10 | Foto Utama | String | `https://domain.com/img1.jpg` | URL foto cover |
| L | 11 | Foto Tambahan | String | `https://img2.jpg,https://img3.jpg` | Koma terpisah untuk galeri detail |
| M | 12 | Deskripsi | String | `Original 90s vintage, heavyweight canvas` | Detail bahan, tag, dll |
| N | 13 | Status | String | `Tersedia` | Tersedia / Dibooking / Terjual |
| O | 14 | Tanggal Masuk | Date/String | `2026-11-20 14:00` | Waktu barang diinput |
| P | 15 | Tanggal Update | Date/String | `2026-11-22 10:30` | Waktu status terakhir berubah |
| Q | 16 | Booking Oleh | String | `Budi (08123456789)` | Nama & WA jika sedang dibooking |
| R | 17 | Waktu Booking | Date/String | `2026-11-21 09:00` | Penanda hitung 24 jam |

### B. Sheet: `Transaksi`
Mencatat riwayat barang terjual dan rekap keuangan.
| Kolom | Indeks | Nama Header | Tipe Data | Contoh Nilai | Keterangan |
|---|:---:|---|---|---|---|
| A | 0 | ID Transaksi | String | `TRX-202611-001` | Kode unik transaksi otomatis |
| B | 1 | Tanggal Transaksi | Date/String | `2026-11-22 15:30` | Waktu barang laku |
| C | 2 | ID Produk | String | `TRF-202611-001` | Referensi ke Sheet Produk |
| D | 3 | Nama Produk | String | `Vintage Carhartt Detroit Jacket` | Snapshot nama barang |
| E | 4 | Harga Modal | Number | `250000` | HPP saat barang terjual |
| F | 5 | Harga Jual | Number | `450000` | Nominal penjualan riil |
| G | 6 | Laba Bersih | Number | `200000` | Rumus: Harga Jual - Modal |
| H | 7 | Nama Pembeli | String | `Ahmad Rizky` | Nama pelanggan |
| I | 8 | No WhatsApp | String | `081298765432` | Nomor WA pembeli |
| J | 9 | Kota Alamat | String | `Jakarta Selatan` | Info alamat pengiriman |
| K | 10 | Durasi Terjual Jam | Number | `18.5` | Jam tempuh dari masuk s.d laku |

### C. Sheet: `Pembeli`
Direktori pelanggan untuk loyalty dan riwayat belanja.
| Kolom | Indeks | Nama Header | Tipe Data | Contoh Nilai | Keterangan |
|---|:---:|---|---|---|---|
| A | 0 | No WhatsApp | String (PK) | `081298765432` | Identifier unik pembeli |
| B | 1 | Nama Pembeli | String | `Ahmad Rizky` | Nama pelanggan |
| C | 2 | Alamat Pengiriman | String | `Jl. Kemang Raya No. 12, Jaksel` | Alamat lengkap |
| D | 3 | Total Transaksi | Number | `3` | Jumlah order yang selesai |
| E | 4 | Total Belanja | Number | `1250000` | Akumulasi nilai belanja |
| F | 5 | Terakhir Belanja | Date/String | `2026-11-22` | Tanggal transaksi terbaru |

### D. Sheet: `Pengaturan`
Konfigurasi operasional toko, nomor WhatsApp, PIN admin, dan jadwal drop.
| Kolom | Indeks | Nama Header | Tipe Data | Contoh Nilai | Keterangan |
|---|:---:|---|---|---|---|
| A | 0 | Kunci (Key) | String | `NAMA_TOKO` | Identifier setting |
| B | 1 | Nilai (Value) | String | `The TRifting` | Nilai konfigurasi |
| C | 2 | Keterangan | String | `Nama identitas toko` | Deskripsi pengaturan |

*Daftar Baris di Sheet `Pengaturan`:*
1. `NAMA_TOKO` : "The TRifting"
2. `NO_WHATSAPP` : "6281234567890" (format internasional tanpa tanda + atau 0 di depan)
3. `PIN_ADMIN` : "778899" (disimpan di server, diverifikasi backend)
4. `JAM_OPERASIONAL` : "10:00 - 21:00 WIB"
5. `PESAN_PEMBUKA_WA` : "Halo The TRifting, saya mau order barang thrift berikut:"
6. `JADWAL_DROP_BERIKUTNYA` : "2026-11-25 19:00" (ISO/Datetime untuk countdown timer)
7. `INFO_DROP_BANNER` : "NEW DROP: DROP #07 WINTER & WORKWEAR EDITION"

---

## 5. DAFTAR ENDPOINT API (GOOGLE APPS SCRIPT)

Semua request menggunakan standard URL Web App GAS.
- `GET` : Mengambil data katalog publik, ringkasan admin, dan cek ketersediaan.
- `POST` : Dilakukan dengan `Content-Type: text/plain` (isi JSON stringified), mengembalikan JSON.

### Endpoint GET (`doGet(e)`):
1. `?action=getKatalog`
   - **Tujuan:** Mengambil data katalog produk yang aktif (Tersedia, Dibooking, dan Terjual baru-baru ini) serta info toko publik (`NAMA_TOKO`, `NO_WHATSAPP`, `JADWAL_DROP_BERIKUTNYA`, `INFO_DROP_BANNER`).
   - **Keamanan:** Publik. Data `Harga Modal` disensor (dihilangkan dari response JSON).
   - **Response:**
     ```json
     {
       "success": true,
       "settings": { "storeName": "The TRifting", "waNumber": "628...", "nextDrop": "2026-11-25 19:00", ... },
       "products": [ { "id": "TRF-...", "name": "...", "price": 450000, "status": "Tersedia", ... } ]
     }
     ```
2. `?action=checkAvailability&ids=TRF-001,TRF-002`
   - **Tujuan:** Verifikasi cepat sebelum checkout ke WhatsApp apakah barang di keranjang masih `Tersedia`.
   - **Response:**
     ```json
     {
       "success": true,
       "available": true,
       "itemsStatus": { "TRF-001": "Tersedia", "TRF-002": "Tersedia" }
     }
     ```
3. `?action=getAdminDashboard&pin=XXXXXX`
   - **Tujuan:** Mengambil seluruh data lengkap (Produk + Harga Modal, Transaksi, Pembeli, Peringatan Booking > 24 jam, Ringkasan Omzet & Laba).
   - **Keamanan:** Wajib menyertakan parameter `pin` valid. Jika salah, return HTTP 403 / `{ "success": false, "message": "PIN Admin Salah" }`.

### Endpoint POST (`doPost(e)`):
Body request dikirim sebagai raw string JSON: `{ "action": "...", "pin": "...", ... }`.

1. `action: "checkoutHold"` (Publik)
   - **Tujuan:** Mengubah status barang di keranjang menjadi `Dibooking` sementara pembeli diarahkan ke WhatsApp, mencatat nama & nomor WA pembeli ke produk.
   - **Lock:** Menggunakan `LockService.getScriptLock()` selama 10 detik. Jika barang sudah tidak `Tersedia`, tolak transaksi dengan pesan ramah.
2. `action: "addProduct"` (Admin)
   - **Payload:** `{ "pin": "...", "data": { "name": "...", "category": "...", "size": "...", "modal": 200000, "price": 350000, ... } }`
   - Otomatis men-generate ID produk baru (`TRF-YYYYMM-XXX`).
3. `action: "updateProduct"` (Admin)
   - **Payload:** `{ "pin": "...", "id": "TRF-...", "data": { ... } }`
4. `action: "updateStatus"` (Admin - 1-Click Status)
   - **Payload:** `{ "pin": "...", "id": "TRF-...", "newStatus": "Terjual", "buyerName": "...", "buyerPhone": "...", "buyerAddress": "..." }`
   - **Logika Otomatis:**
     - Jika status diubah ke `Terjual`: Backend membaca harga modal & harga jual, menghitung laba bersih, lalu otomatis menulis baris baru ke sheet `Transaksi` dan memperbarui/menambah rekap di sheet `Pembeli`.
     - Jika status diubah ke `Tersedia`: Menghapus data booking yang menempel.
5. `action: "deleteProduct"` (Admin)
   - **Payload:** `{ "pin": "...", "id": "TRF-..." }`
6. `action: "updateSettings"` (Admin)
   - **Payload:** `{ "pin": "...", "settings": { "NO_WHATSAPP": "...", "JADWAL_DROP_BERIKUTNYA": "...", ... } }`

---

## 6. STRUKTUR FOLDER PROJEK
Projek didesain modular, bersih, tanpa build tool, siap upload ke GitHub & Vercel:

```text
d:\The_trifting\
│
├── .gitignore                   # Mengabaikan file sistem OS & temporary
├── README.md                    # Dokumentasi lengkap & panduan penggunaan
├── ZettBOT.md                   # Sakelar lisensi & gateway ZettBOT (Active)
├── prd.md                       # Blueprint spesifikasi & living context
│
├── frontend\                    # Folder source frontend statis untuk Vercel
│   ├── index.html               # Halaman utama Pembeli (Katalog, Filter, Detail Modal, Cart, Drop Info)
│   ├── admin.html               # Dashboard Admin (Kelola Stok, 1-Click Status, Metrik Laba, Direktori Pembeli)
│   ├── css\
│   │   ├── style.css            # Desain Dark Streetwear, mobile-first, grid responsif, typography tegas
│   │   └── admin.css            # Style dashboard admin yang padat, rapi, metrik 2-3 kolom
│   ├── js\
│   │   ├── config.js            # Tempat 1 variabel API_URL Google Apps Script & data konfigurasi
│   │   ├── app.js               # Logic pembeli: in-memory search/filter, modal carousel, keranjang, WA checkout
│   │   └── admin.js             # Logic admin: PIN auth, load metrics, CRUD produk, log transaksi, export
│   └── assets\
│       ├── favicon.ico          # Ikon browser
│       └── images\              # Tempat menyimpan foto produk lokal jika dihosting di Vercel
│
└── backend\                     # Script Google Apps Script
    ├── Code.gs                  # Backend utama: Controller doGet, doPost, Auth PIN, LockService, Transaksi
    └── setup.gs                 # Inisialisasi otomatis tab Sheets, header kolom, data dummy, Safe Migrate
```

---

## 7. FITUR & LOGIKA BISNIS SPESIFIK
1. **Aturan 1-of-1 Thrift:**
   - Tidak ada kuantitas stok bertingkat (tidak ada tombol + / - kuantitas). Kuantitas per produk selalu bernilai 1.
   - Tombol "Tambah ke Keranjang" dinonaktifkan jika status bukan "Tersedia".
   - Overlay badge tegas: `SOLD OUT` (merah monokrom / grayscale) jika Terjual, `RESERVED` (kuning mustard / amber) jika Dibooking.
2. **Pencegahan Double-Booking (Concurrency Lock):**
   - Saat pembeli mengklik "Checkout via WhatsApp", frontend mengirimkan trigger `checkoutHold`.
   - Backend memanggil `LockService.getScriptLock().waitLock(10000)` untuk mengunci pembacaan.
   - Jika barang masih `Tersedia`, status diubah menjadi `Dibooking` dengan timestamp waktu sekarang, lalu return sukses.
   - Frontend lalu membuka link `https://wa.me/...` dengan format pesan otomatis terisi rapi.
3. **Peringatan Booking > 24 Jam:**
   - Di dashboard admin, script mengecek kolom `Waktu Booking`. Jika `Status == 'Dibooking'` dan `(Sekarang - WaktuBooking) > 24 jam`, kartu produk/tabel diberi tanda peringatan mencolok (Amber/Red pulse) dengan tombol 1-klik: "Lepas Booking (Kembalikan ke Tersedia)" atau "Tandai Terjual".
4. **Format Otomatis Pesan WhatsApp:**
   ```text
   Halo The TRifting!
   Saya ingin memesan barang berikut:

   📦 DAFTAR PESANAN:
   1. Vintage Carhartt Detroit Jacket (L) - Rp 450.000
   
   💰 TOTAL: Rp 450.000 (belum ongkir)

   👤 DATA PEMBELI:
   - Nama: Budi Santoso
   - No. HP: 08123456789
   - Alamat Lengkap: Jl. Kemang Timur No. 4, Mampang Prapatan, Jakarta Selatan

   Apakah barang ini masih aman? Mohon info total transfer dan ongkos kirimnya. Terima kasih!
   ```
5. **Desain Visual "URBANX / Dark Streetwear" (Anti-AI Aesthetic):**
   - Mengacu pada referensi gambar `media_1795359715688_d96cbcca.png`:
   - Dark Slate & Jet Black background (`#0d0d0f`, `#16161a`).
   - High-contrast text & Clean Sharp Typography (Inter / Oswald / Bebas Neue style headings).
   - Aksen tegas Neon Lime / Electric Yellow (`#ccff00` / `#e2f952`) pada badge diskon/drop dan tombol utama.
   - Card produk padat dengan foto proporsional, label kondisi minimalis, dan transisi hover yang halus.
   - Ikon vektor SVG tajam (tas belanja, filter, search, love/wishlist, chevron, shield).

---

## 8. KRITERIA PENGUJIAN (ACCEPTANCE CRITERIA)
1. Pembeli dapat membuka web di HP dengan rendering instan (< 1 detik).
2. Filter kategori, ukuran, kondisi, dan rentang harga bekerja seketika tanpa reload halaman.
3. Modal detail menampilkan foto, deskripsi, panjang (cm), lebar dada (cm), dan catatan minus.
4. Barang yang berstatus "Terjual" memiliki label `SOLD` dan tidak bisa diklik beli.
5. Saat checkout, sistem memvalidasi ketersediaan barang dan menyusun teks WhatsApp otomatis dengan format rapi.
6. Halaman admin meminta PIN saat dibuka; jika PIN salah, data tidak pernah dikirim oleh backend.
7. Admin dapat menambah produk baru, mengedit, dan mengubah status menjadi "Terjual" dalam 1 kali klik.
8. Status "Terjual" otomatis masuk ke sheet `Transaksi`, menghitung laba kotor & bersih, serta menambah riwayat pembeli.
9. Barang booking > 24 jam memunculkan peringatan di dashboard admin.

================================================================================
ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)
================================================================================
- **Status Arsitektur:** TERHUBUNG KE LIVE GOOGLE APPS SCRIPT (PRODUCTION READY).
- **Versi Rilis:** v1.0.1 (Frontend di Vercel + Backend Web App di Google Apps Script + Google Sheets DB).
- **Live Backend URL:** `https://script.google.com/macros/s/AKfycbzoBg5cSqBcDCxXM9MJuw3g8sZbV2PrBMHXDSWn4JPkI8Fui71BMzsq16MVR_9YekGq/exec`
- **Tab Sheets Resmi:**
  1. `Produk` (18 Kolom: ID, Nama, Kategori, Ukuran, LD, Panjang, Kondisi, Minus, Modal, Jual, Foto Utama, Foto Tambahan, Deskripsi, Status, Tgl Masuk, Tgl Update, Booking Oleh, Waktu Booking).
  2. `Transaksi` (11 Kolom: ID Transaksi, Tanggal, ID Produk, Nama Produk, Modal, Jual, Laba Bersih, Nama Pembeli, No WhatsApp, Kota Alamat, Durasi Jam Terjual).
  3. `Pembeli` (6 Kolom: No WhatsApp, Nama Pembeli, Alamat Pengiriman, Total Transaksi, Total Belanja, Terakhir Belanja).
  4. `Pengaturan` (3 Kolom: Kunci, Nilai, Keterangan).
- **Logika Bisnis & Proteksi Concurrency:** 
  - `Laba Bersih = Harga Jual - Harga Modal` (Dihitung otomatis saat status Terjual).
  - `LockService.getScriptLock().waitLock(10000)` melindungi checkout 1-of-1 agar tidak bisa dibooking 2 pembeli bersamaan.
  - Verifikasi PIN di backend untuk seluruh aksi admin (PIN default: `778899`).
  - Alert booking > 24 jam dihitung real-time dari kolom `Waktu Booking`.
- **Daftar Berkas Terpasang:**
  - `backend/Code.gs` & `backend/setup.gs`
  - `frontend/index.html` & `frontend/admin.html`
  - `frontend/css/style.css` & `frontend/css/admin.css`
  - `frontend/js/config.js`, `frontend/js/app.js`, `frontend/js/admin.js`
  - `vercel.json`, `.gitignore`, `README.md`
- **Riwayat Perubahan:**
  - [2026-11-22] Inisialisasi arsitektur sistem, penyusunan seluruh komponen kode, dan panduan deploy lengkap untuk pemula.
  - [2026-11-22] Integrasi logo resmi brand TRIFTING OFFICIAL (transparan dark-mode & favicon).
  - [2026-11-22] Penambahan fitur upload foto produk langsung dari kamera/galeri HP ke Google Drive dengan kompresi Canvas otomatis (v1.0.2).
  - [2026-11-23] Redesain tampilan dan warna profesional (v1.0.3): Luxury Dark Emerald & Deep Slate (#0b0d13, #131622), tipografi modern Plus Jakarta Sans, dan penyelarasan aksen warna dengan logo resmi TRIFTING OFFICIAL.
  - [2026-11-30] Implementasi Zero-Spreadsheet Auto Cloud Image Upload (v1.0.4): Foto produk dari kamera/galeri diunggah otomatis ke cloud storage permanen melalui Vercel Serverless Function (/api/upload) dan FreeImage fallback. Pengguna 100% tidak perlu membuka Google Sheets atau Apps Script untuk upload foto produk baru.


