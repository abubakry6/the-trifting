# The TRifting - Web E-Commerce Thrifting 1-of-1

Aplikasi web toko thrifting pakaian & aksesoris vintage dengan konsep **1-of-1 item (hanya ada 1 pcs per barang)**, tampilan *modern dark streetwear* (mengacu pada gaya estetika URBANX), keranjang belanja anti-bentrok dengan penguncian server (`LockService`), checkout terintegrasi ke WhatsApp, dan dashboard admin terlindungi PIN untuk memantau omzet, laba bersih, serta status pesanan.

---

## ⚡ Arsitektur Sistem

- **Frontend:** HTML5, CSS3, dan Vanilla JavaScript (Tanpa framework, tanpa Node.js build step). Ultra ringan, mobile-first, hosted di **Vercel**.
- **Backend & API:** **Google Apps Script (GAS)** dideploy sebagai Web App. Menggunakan `Content-Type: text/plain` JSON untuk bypass CORS preflight.
- **Database:** **Google Sheets** dengan 4 lembar kerja: `Produk`, `Transaksi`, `Pembeli`, dan `Pengaturan`.

---

## 📁 Struktur Direktori

```text
The_trifting/
│
├── .gitignore               # Mengabaikan file cache & OS
├── vercel.json              # Konfigurasi rewrite hosting Vercel
├── README.md                # Panduan deploy lengkap untuk pemula
├── ZettBOT.md               # Gateway lisensi & pedoman rekayasa sistem
├── prd.md                   # Dokumen spesifikasi produk & living context
│
├── backend/                 # Script Google Apps Script
│   ├── setup.gs             # Inisialisasi tab sheet, header kolom & data dummy (Safe Migration)
│   └── Code.gs              # Controller API doGet, doPost, PIN Auth, LockService, Log Transaksi
│
└── frontend/                # Sumber file statis untuk hosting Vercel
    ├── index.html           # Halaman pembeli (Katalog Grid, Filter, Detail Ukuran, Cart, Drop Timer)
    ├── admin.html           # Dashboard Admin (Metrik 2-3 kolom, 1-Click Status, Alert 24h, Export CSV)
    ├── css/
    │   ├── style.css        # Tema Dark Streetwear (Anti-AI aesthetic, neon lime accent, mobile-first)
    │   └── admin.css        # Desain dashboard admin, fluid table typography, modal PIN
    └── js/
        ├── config.js        # Konfigurasi terpusat URL Web App Google Apps Script
        ├── app.js           # Logika pembeli (Filter in-memory, keranjang 1-of-1, hold lock WA checkout)
        └── admin.js         # Logika admin (Proteksi PIN, CRUD produk, pembukuan laba, alert booking)
```

---

## 🚀 PANDUAN DEPLOY LENGKAP UNTUK PEMULA

Ikuti 5 langkah sederhana berikut untuk membuat website toko online Anda aktif dan siap menerima pesanan:

---

### LANGKAH 1: Persiapan Database & Backend (Google Apps Script)

1. Buka browser dan login ke akun Google Anda.
2. Buka [Google Sheets](https://sheets.new) untuk membuat spreadsheet baru.
3. Beri nama spreadsheet Anda, misalnya: **Database The TRifting**.
4. Di bilah menu atas, klik **Ekstensi** > **Apps Script**.
5. Jendela editor Google Apps Script akan terbuka:
   - Hapus kode bawaan di file `Code.gs`.
   - Buka file [backend/Code.gs](file:///d:/The_trifting/backend/Code.gs) di projek ini, salin seluruh kodenya, lalu tempel (*paste*) ke file `Code.gs` di Apps Script.
6. Buat file baru di Apps Script:
   - Klik ikon **+** di samping menu Berkas (Files), pilih **Script**.
   - Beri nama file: `setup.gs`.
   - Buka file [backend/setup.gs](file:///d:/The_trifting/backend/setup.gs) di projek ini, salin seluruh isinya, lalu tempel ke file `setup.gs` di Apps Script.
7. Jalankan Inisialisasi Database:
   - Di bagian atas editor Apps Script, cari menu dropdown fungsi (sebelah tombol 'Debug').
   - Pilih fungsi: **`setupDatabase`**.
   - Klik tombol **Jalankan** (*Run*).
   - Akan muncul jendela otorisasi *"Authorization Required"*:
     - Klik **Tinjau Izin** (*Review Permissions*).
     - Pilih akun Google Anda.
     - Jika muncul peringatan *"Google hasn't verified this app"*, klik **Advanced** (Lanjutan) lalu klik **Go to Untitled project (unsafe)**.
     - Klik **Allow** (Izinkan).
8. Buka kembali tab Google Sheets Anda:
   - Anda akan melihat 4 tab sheet telah dibuat secara otomatis: `Produk`, `Transaksi`, `Pembeli`, dan `Pengaturan` lengkap dengan data contoh awal!

---

### LANGKAH 2: Publikasikan Web App Google Apps Script

1. Kembali ke tab editor Google Apps Script.
2. Di pojok kanan atas, klik tombol biru **Terapkan** (*Deploy*) > **Penerapan baru** (*New deployment*).
3. Klik ikon gerigi ⚙️ di sebelah kiri *Pilih jenis* (*Select type*), lalu pilih **Aplikasi Web** (*Web app*).
4. Isi form pengaturan berikut:
   - **Deskripsi:** `The TRifting Web App v1`
   - **Jalankan sebagai** (*Execute as*): **Saya** (*Me - email anda*)
   - **Yang memiliki akses** (*Who has access*): **Siapa saja** (*Anyone*) *(PENTING: Wajib pilih Anyone agar pembeli dan admin bisa mengakses API tanpa login Google)*.
5. Klik **Terapkan** (*Deploy*).
6. Salin **URL Aplikasi Web** (*Web App URL*) yang berawalan:
   `https://script.google.com/macros/s/AKfycb.../exec`

> [!TIP]
> Simpan URL ini baik-baik. Jika di kemudian hari Anda mengedit kode di Apps Script, lakukan **Deploy > Manage deployments > Edit > New version > Deploy** agar perubahan script langsung berlaku.

---

### LANGKAH 3: Hubungkan Frontend ke URL Apps Script

1. Buka berkas [frontend/js/config.js](file:///d:/The_trifting/frontend/js/config.js) di komputer Anda.
2. Ganti nilai `CONFIG.API_URL` dengan URL Web App yang baru saja Anda salin di Langkah 2:
   ```javascript
   const CONFIG = {
     API_URL: 'https://script.google.com/macros/s/AKfycb.../exec', // Tempel URL Anda di sini
     STORE_NAME: 'The TRifting',
     DEFAULT_WA: '6281234567890'
   };
   ```
3. Simpan berkas (`Ctrl + S`).

---

### LANGKAH 4: Unggah ke GitHub

Jika Anda belum memasang Git, Anda bisa menggunakan [GitHub Desktop](https://desktop.github.com/) atau menjalankan perintah terminal di folder `d:\The_trifting`:

1. Buka [GitHub.com](https://github.com) dan buat repositori baru (misal: `the-trifting`). Pilih **Public** atau **Private**.
2. Jalankan perintah berikut di terminal / PowerShell:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: The TRifting 1-of-1 thrift webapp"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/the-trifting.git
   git push -u origin main
   ```

---

### LANGKAH 5: Hosting Gratis di Vercel

1. Buka [Vercel.com](https://vercel.com) dan login menggunakan akun GitHub Anda.
2. Klik tombol **Add New...** > **Project**.
3. Cari dan pilih repositori `the-trifting` yang baru Anda unggah ke GitHub, lalu klik **Import**.
4. Pada bagian **Configure Project**:
   - **Framework Preset:** Pilih `Other`.
   - **Root Directory:** Biarkan `./` (karena file `vercel.json` otomatis mengarahkan rute ke folder `frontend`).
5. Klik tombol **Deploy**.
6. Tunggu sekitar 20-30 detik hingga selesai. Vercel akan memberikan link website publik Anda (contoh: `https://the-trifting.vercel.app`).
7. **Selesai!** Website toko thrifting Anda kini sudah live dan siap digunakan di seluruh dunia.

---

## 🔐 Panduan Operasional & Dashboard Admin

- **Membuka Dashboard Admin:**
  Buka URL toko Anda dan tambahkan `/admin` di belakangnya (contoh: `https://the-trifting.vercel.app/admin` atau buka file `admin.html`).
- **PIN Default:** `778899`
  *(Anda dapat mengganti PIN kapan saja melalui Tab Pengaturan di dalam Dashboard Admin).*
- **1-Click Ubah Status & Pembukuan Laba:**
  Saat barang thrift laku dibeli pelanggan, cukup klik tombol **Sold** pada baris barang tersebut. Masukkan nama dan nomor WA pembeli. Sistem secara otomatis:
  1. Mengubah status barang menjadi `Terjual` dan memunculkan stempel `SOLD OUT` di katalog pembeli.
  2. Menghitung laba bersih (`Harga Jual - Harga Modal`).
  3. Memasukkan data transaksi ke Sheet `Transaksi`.
  4. Memperbarui riwayat belanja pembeli di Sheet `Pembeli`.
- **Peringatan Booking > 24 Jam:**
  Jika ada pembeli yang memesan barang namun belum melunasi transfer dalam 24 jam, kartu peringatan otomatis muncul di dashboard admin lengkap dengan tombol 1-klik untuk mengirim pesan follow-up via WhatsApp atau membatalkan booking agar barang kembali tersedia.

---

## 🛡️ Kebijakan Lisensi & Dukungan

Dikembangkan secara resmi dengan standar rekayasa sistem **ZettBOT by Zettbos**.
Hak cipta dilindungi undang-undang.
