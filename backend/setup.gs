/**
 * ============================================================================
 * [The TRifting] - setup.gs
 * Skrip Inisialisasi Database Google Sheets & Safe Migration
 * Arsitektur: ZettBOT by Zettbos
 * ============================================================================
 * Petunjuk Penggunaan:
 * 1. Buka Google Sheets baru di browser Anda.
 * 2. Klik menu 'Ekstensi' > 'Apps Script'.
 * 3. Buat file baru bernama 'setup.gs' dan tempel kode ini.
 * 4. Pilih fungsi 'setupDatabase' di dropdown atas, lalu klik 'Jalankan' (Run).
 * 5. Berikan izin otorisasi Google jika diminta.
 * ============================================================================
 */

// Nama-nama Sheet resmi tanpa karakter underscore (_)
var SHEET_NAMES = {
  PRODUK: 'Produk',
  TRANSAKSI: 'Transaksi',
  PEMBELI: 'Pembeli',
  PENGATURAN: 'Pengaturan'
};

// Header kolom resmi untuk masing-masing tab sheet
var HEADERS = {
  PRODUK: [
    'ID Produk',        // 0
    'Nama Produk',      // 1
    'Kategori',         // 2
    'Ukuran',           // 3
    'Lebar Dada',       // 4 (cm)
    'Panjang',          // 5 (cm)
    'Kondisi',          // 6 (Like New / Good / Ada Minus)
    'Catatan Minus',    // 7
    'Harga Modal',      // 8 (HPP - Rahasia)
    'Harga Jual',       // 9
    'Foto Utama',       // 10
    'Foto Tambahan',    // 11 (URL dipisah koma)
    'Deskripsi',        // 12
    'Status',           // 13 (Tersedia / Dibooking / Terjual)
    'Tanggal Masuk',    // 14
    'Tanggal Update',   // 15
    'Booking Oleh',     // 16
    'Waktu Booking'     // 17
  ],
  TRANSAKSI: [
    'ID Transaksi',       // 0
    'Tanggal Transaksi',  // 1
    'ID Produk',          // 2
    'Nama Produk',        // 3
    'Harga Modal',        // 4
    'Harga Jual',         // 5
    'Laba Bersih',        // 6 (Jual - Modal)
    'Nama Pembeli',       // 7
    'No WhatsApp',        // 8
    'Kota Alamat',        // 9
    'Durasi Jam Terjual'  // 10
  ],
  PEMBELI: [
    'No WhatsApp',        // 0 (Primary Key)
    'Nama Pembeli',       // 1
    'Alamat Pengiriman',  // 2
    'Total Transaksi',    // 3
    'Total Belanja',      // 4
    'Terakhir Belanja'    // 5
  ],
  PENGATURAN: [
    'Kunci',              // 0
    'Nilai',              // 1
    'Keterangan'          // 2
  ]
};

// Data default untuk tab Pengaturan
var DEFAULT_SETTINGS = [
  ['NAMA_TOKO', 'The TRifting', 'Nama identitas toko thrifting'],
  ['NO_WHATSAPP', '6281234567890', 'Nomor WhatsApp admin toko (format internasional 628...)'],
  ['PIN_ADMIN', '778899', 'PIN keamanan akses dashboard admin (default: 778899)'],
  ['JAM_OPERASIONAL', '10:00 - 21:00 WIB', 'Waktu pelayanan chat WhatsApp'],
  ['PESAN_PEMBUKA_WA', 'Halo The TRifting, saya mau order barang thrift berikut:', 'Teks pembuka template pesanan WhatsApp'],
  ['JADWAL_DROP_BERIKUTNYA', '2026-11-25 19:00', 'Waktu rilis koleksi baru (format: YYYY-MM-DD HH:mm)'],
  ['INFO_DROP_BANNER', 'DROP #07: WINTER & WORKWEAR EDITION', 'Judul banner promosi drop terbaru']
];

// Data contoh/dummy awal untuk tab Produk (hanya diisi jika sheet baru kosong)
var SAMPLE_PRODUCTS = [
  [
    'TRF-202611-001',
    'Vintage Carhartt Detroit Jacket',
    'Jackets',
    'L (Tag L, Fit L/XL)',
    58,
    68,
    'Like New',
    'Pudar tipis di lipatan kerah, zipper mulus original',
    250000,
    520000,
    'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1548883354-7622d03aca27?w=800&auto=format&fit=crop&q=80',
    'Original 90s vintage workwear. Heavyweight duck canvas dengan selimut puring bergaris. Kondisi sangat terawat, no hole, kancing tembus.',
    'Tersedia',
    '2026-11-20 10:00',
    '2026-11-20 10:00',
    '',
    ''
  ],
  [
    'TRF-202611-002',
    'Stussy 8-Ball Washed Heavyweight Hoodie',
    'Hoodies',
    'XL (Fit Relaxed)',
    62,
    72,
    'Good',
    'Ada noda pudar tipis dekat saku kanguru (hampir tidak terlihat)',
    180000,
    380000,
    'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=800&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1509967419530-da38b4704bc6?w=800&auto=format&fit=crop&q=80',
    'Streetwear grail legendaris. Gramasi 450 gsm super tebal dan nyaman. Karet rib lengan masih kencang dan elastis.',
    'Tersedia',
    '2026-11-21 11:30',
    '2026-11-21 11:30',
    '',
    ''
  ],
  [
    'TRF-202611-003',
    'Nirvana In Utero 1993 Re-Print Tee',
    'T-Shirts',
    'M (Boxy Cut)',
    54,
    66,
    'Like New',
    'Minus: Tidak ada (Kondisi kolektor)',
    120000,
    275000,
    'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=800&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?w=800&auto=format&fit=crop&q=80',
    'Single stitch pada jahitan bawah dan lengan. Warna washed charcoal pekat alami, sablon crack halus estetik.',
    'Dibooking',
    '2026-11-21 14:00',
    '2026-11-22 08:30',
    'Rian Prasetya (081299887766)',
    '2026-11-22 08:30'
  ],
  [
    'TRF-202611-004',
    'Vintage Dickies Double Knee Work Pants',
    'Pants',
    '32 (Pinggang 84 cm)',
    42,
    102,
    'Ada Minus',
    'Minus: Ada sobek kecil 0.5 cm di saku samping kiri',
    110000,
    230000,
    'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?w=800&auto=format&fit=crop&q=80',
    '',
    'Warna olive drab green. Bahan tebal tahan banting. Model loose fit skate/workwear kekinian.',
    'Terjual',
    '2026-11-19 09:00',
    '2026-11-21 17:00',
    'Dimas Aditya (081311223344)',
    '2026-11-21 10:00'
  ],
  [
    'TRF-202611-005',
    'Oakley 90s Tactical Sling Crossbody Bag',
    'Accessories',
    'All Size',
    25,
    35,
    'Like New',
    'Mulus 9.5/10, buckle metal utuh',
    150000,
    340000,
    'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800&auto=format&fit=crop&q=80',
    '',
    'Aksesoris y2k techwear otentik. Banyak kompartemen fungsional, tali empuk berlogo bordir.',
    'Tersedia',
    '2026-11-22 09:00',
    '2026-11-22 09:00',
    '',
    ''
  ]
];

/**
 * Fungsi Utama: Menyiapkan struktur Google Sheets secara aman (Idempoten & Safe Migration)
 */
function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var logResult = [];

  // 1. Inisialisasi Sheet Produk
  safeMigrateSheet(ss, SHEET_NAMES.PRODUK, HEADERS.PRODUK, SAMPLE_PRODUCTS, logResult);

  // 2. Inisialisasi Sheet Transaksi
  safeMigrateSheet(ss, SHEET_NAMES.TRANSAKSI, HEADERS.TRANSAKSI, [], logResult);

  // 3. Inisialisasi Sheet Pembeli
  safeMigrateSheet(ss, SHEET_NAMES.PEMBELI, HEADERS.PEMBELI, [], logResult);

  // 4. Inisialisasi Sheet Pengaturan
  safeMigrateSheet(ss, SHEET_NAMES.PENGATURAN, HEADERS.PENGATURAN, DEFAULT_SETTINGS, logResult);

  // Rapikan nama sheet default (Sheet1) jika kosong
  var defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Sheet 1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    try {
      ss.deleteSheet(defaultSheet);
    } catch (e) {
      // Abaikan jika tidak bisa dihapus
    }
  }

  Logger.log('Inisialisasi Database [The TRifting] Selesai:\n' + logResult.join('\n'));
}

/**
 * Memeriksa, membuat sheet jika belum ada, dan menambahkan kolom baru di paling kanan secara aman.
 */
function safeMigrateSheet(ss, sheetName, headers, defaultData, logResult) {
  var sheet = ss.getSheetByName(sheetName);
  var isNew = false;

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    isNew = true;
    logResult.push('[BARU] Tab dibuat: ' + sheetName);
  } else {
    logResult.push('[ADA] Tab terdeteksi: ' + sheetName);
  }

  // Jika sheet baru atau kosong barisnya
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    formatHeaderRow(sheet, headers.length);

    // Masukkan data awal jika tersedia
    if (defaultData && defaultData.length > 0) {
      sheet.getRange(2, 1, defaultData.length, defaultData[0].length).setValues(defaultData);
      logResult.push('  -> Menambahkan ' + defaultData.length + ' data awal pada ' + sheetName);
    }
  } else {
    // Tab sudah berisi data, jalankan Safe Migration untuk kolom baru
    var existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var missingHeaders = [];

    for (var i = 0; i < headers.length; i++) {
      var headerTarget = headers[i];
      if (existingHeaders.indexOf(headerTarget) === -1) {
        missingHeaders.push(headerTarget);
      }
    }

    if (missingHeaders.length > 0) {
      var startCol = sheet.getLastColumn() + 1;
      for (var k = 0; k < missingHeaders.length; k++) {
        sheet.getRange(1, startCol + k).setValue(missingHeaders[k]);
      }
      logResult.push('  -> Safe Migration: Menambahkan ' + missingHeaders.length + ' kolom baru di ujung kanan: ' + missingHeaders.join(', '));
      formatHeaderRow(sheet, sheet.getLastColumn());
    } else {
      logResult.push('  -> Struktur kolom sudah up-to-date.');
    }
  }

  // Format kolom angka / waktu agar rapi
  sheet.setFrozenRows(1);
}

/**
 * Memformat baris header agar terlihat profesional dan terbaca jelas
 */
function formatHeaderRow(sheet, numColumns) {
  var range = sheet.getRange(1, 1, 1, numColumns);
  range.setBackground('#111827'); // Slate Black
  range.setFontColor('#F9FAFB'); // White
  range.setFontWeight('bold');
  range.setFontFamily('Arial');
  range.setFontSize(10);
  range.setHorizontalAlignment('center');
  sheet.autoResizeColumns(1, numColumns);
}

/**
 * Jalankan fungsi ini sekali di editor Apps Script untuk memicu pop-up otorisasi izin Google Drive!
 */
function testDrivePermission() {
  var folderName = 'The TRifting - Foto Produk';
  var folders = DriveApp.getFoldersByName(folderName);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);
  Logger.log('Otorisasi Google Drive Berhasil! Folder siap di: ' + folder.getName());
  return 'Izin Google Drive AKTIF';
}
