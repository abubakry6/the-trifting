/**
 * ============================================================================
 * [The TRifting] - Code.gs
 * Backend API Google Apps Script untuk Web E-Commerce Thrifting 1-of-1
 * Arsitektur: ZettBOT by Zettbos
 * ============================================================================
 * Fitur Utama:
 * 1. doGet & doPost HTTP API Controller (Safe CORS with text/plain JSON).
 * 2. Autentikasi PIN Admin di sisi server untuk seluruh aksi privat.
 * 3. LockService untuk mencegah balapan order (concurrency) pada barang 1 pcs.
 * 4. Index-Based Column Mapping (Stabil terhadap perubahan label header).
 * 5. Pencatatan otomatis ke Sheet Transaksi & Pembeli saat status Terjual.
 * 6. Deteksi peringatan barang dibooking lebih dari 24 jam.
 * ============================================================================
 */

// Konstanta Nama Sheet
var SHEET_NAMES = {
  PRODUK: 'Produk',
  TRANSAKSI: 'Transaksi',
  PEMBELI: 'Pembeli',
  PENGATURAN: 'Pengaturan'
};

// Konstanta Indeks Kolom Sheet Produk (0-based)
var COL_PRODUK = {
  ID: 0,
  NAMA: 1,
  KATEGORI: 2,
  UKURAN: 3,
  LEBAR_DADA: 4,
  PANJANG: 5,
  KONDISI: 6,
  CATATAN_MINUS: 7,
  HARGA_MODAL: 8,
  HARGA_JUAL: 9,
  FOTO_UTAMA: 10,
  FOTO_TAMBAHAN: 11,
  DESKRIPSI: 12,
  STATUS: 13,
  TGL_MASUK: 14,
  TGL_UPDATE: 15,
  BOOKING_OLEH: 16,
  WAKTU_BOOKING: 17
};

// Konstanta Indeks Kolom Sheet Transaksi
var COL_TRANSAKSI = {
  ID: 0,
  TANGGAL: 1,
  ID_PRODUK: 2,
  NAMA_PRODUK: 3,
  HARGA_MODAL: 4,
  HARGA_JUAL: 5,
  LABA_BERSIH: 6,
  NAMA_PEMBELI: 7,
  NO_WA: 8,
  KOTA_ALAMAT: 9,
  DURASI_JAM: 10
};

// Konstanta Indeks Kolom Sheet Pembeli
var COL_PEMBELI = {
  NO_WA: 0,
  NAMA: 1,
  ALAMAT: 2,
  TOTAL_TRX: 3,
  TOTAL_BELANJA: 4,
  TERAKHIR_BELANJA: 5
};

// Konstanta Indeks Kolom Sheet Pengaturan
var COL_PENGATURAN = {
  KUNCI: 0,
  NILAI: 1,
  KETERANGAN: 2
};

/**
 * Entry Point GET Request
 */
function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'getKatalog';

  try {
    if (action === 'getKatalog') {
      return jsonResponse(handleGetKatalog());
    } else if (action === 'checkAvailability') {
      var ids = e.parameter.ids ? e.parameter.ids.split(',') : [];
      return jsonResponse(handleCheckAvailability(ids));
    } else if (action === 'getAdminDashboard') {
      var pin = e.parameter.pin || '';
      return jsonResponse(handleGetAdminDashboard(pin));
    } else {
      return jsonResponse({ success: false, message: 'Action GET tidak dikenali: ' + action });
    }
  } catch (err) {
    return jsonResponse({ success: false, message: 'Terjadi error di server: ' + err.toString() });
  }
}

/**
 * Entry Point POST Request
 * Menerima payload JSON stringified dengan Content-Type: text/plain untuk bypass CORS
 */
function doPost(e) {
  try {
    var raw = e.postData ? e.postData.contents : '';
    if (!raw) {
      return jsonResponse({ success: false, message: 'Body request kosong' });
    }

    var payload = JSON.parse(raw);
    var action = payload.action;

    // Aksi Publik: Booking Hold
    if (action === 'checkoutHold') {
      return jsonResponse(handleCheckoutHold(payload));
    }

    // Aksi Admin: Wajib verifikasi PIN
    if (!verifyAdminPin(payload.pin)) {
      return jsonResponse({ success: false, message: 'Akses Ditolak: PIN Admin tidak valid!' });
    }

    if (action === 'uploadImage') {
      var imgUrl = uploadImageToDrive(payload.base64, payload.fileName, payload.mimeType);
      return jsonResponse({ success: true, url: imgUrl });
    } else if (action === 'addProduct') {
      return jsonResponse(handleAddProduct(payload.data));
    } else if (action === 'updateProduct') {
      return jsonResponse(handleUpdateProduct(payload.id, payload.data));
    } else if (action === 'updateStatus') {
      return jsonResponse(handleUpdateStatus(payload));
    } else if (action === 'deleteProduct') {
      return jsonResponse(handleDeleteProduct(payload.id));
    } else if (action === 'updateSettings') {
      return jsonResponse(handleUpdateSettings(payload.settings));
    } else {
      return jsonResponse({ success: false, message: 'Action POST tidak dikenali: ' + action });
    }

  } catch (err) {
    return jsonResponse({ success: false, message: 'Error memproses request POST: ' + err.toString() });
  }
}

// ============================================================================
// HANDLER FUNGSI GET (PUBLIK & ADMIN)
// ============================================================================

/**
 * Mengambil katalog produk untuk pembeli (Menyensor Harga Modal demi kerahasiaan)
 */
function handleGetKatalog() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetProduk = ss.getSheetByName(SHEET_NAMES.PRODUK);
  var settings = getStoreSettings(ss);

  if (!sheetProduk || sheetProduk.getLastRow() <= 1) {
    return { success: true, settings: settings, products: [] };
  }

  var data = sheetProduk.getRange(2, 1, sheetProduk.getLastRow() - 1, sheetProduk.getLastColumn()).getValues();
  var products = [];

  for (var i = 0; i < data.length; i++) {
    var row = data[i];
    var id = String(row[COL_PRODUK.ID]).trim();
    if (!id) continue;

    var status = String(row[COL_PRODUK.STATUS] || 'Tersedia').trim();

    // Data dikirim ke pembeli TANPA Harga Modal
    products.push({
      id: id,
      name: String(row[COL_PRODUK.NAMA] || ''),
      category: String(row[COL_PRODUK.KATEGORI] || 'General'),
      size: String(row[COL_PRODUK.UKURAN] || ''),
      chestWidth: Number(row[COL_PRODUK.LEBAR_DADA]) || 0,
      length: Number(row[COL_PRODUK.PANJANG]) || 0,
      condition: String(row[COL_PRODUK.KONDISI] || 'Good'),
      defectNotes: String(row[COL_PRODUK.CATATAN_MINUS] || '-'),
      price: Number(row[COL_PRODUK.HARGA_JUAL]) || 0,
      mainPhoto: String(row[COL_PRODUK.FOTO_UTAMA] || ''),
      extraPhotos: parseExtraPhotos(row[COL_PRODUK.FOTO_TAMBAHAN]),
      description: String(row[COL_PRODUK.DESKRIPSI] || ''),
      status: status,
      createdAt: formatDateString(row[COL_PRODUK.TGL_MASUK]),
      updatedAt: formatDateString(row[COL_PRODUK.TGL_UPDATE])
    });
  }

  return {
    success: true,
    settings: {
      storeName: settings.NAMA_TOKO || 'The TRifting',
      waNumber: settings.NO_WHATSAPP || '',
      operationalHours: settings.JAM_OPERASIONAL || '10:00 - 21:00 WIB',
      waGreeting: settings.PESAN_PEMBUKA_WA || 'Halo The TRifting, saya mau order barang thrift berikut:',
      nextDrop: settings.JADWAL_DROP_BERIKUTNYA || '',
      bannerInfo: settings.INFO_DROP_BANNER || 'NEW DROP AVAILABLE NOW'
    },
    products: products
  };
}

/**
 * Cek ketersediaan produk sebelum pembeli melanjutkan checkout ke WhatsApp
 */
function handleCheckAvailability(productIds) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAMES.PRODUK);

  if (!sheet || sheet.getLastRow() <= 1) {
    return { success: true, allAvailable: false, details: {} };
  }

  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var statusMap = {};
  var allAvailable = true;

  for (var i = 0; i < data.length; i++) {
    var row = data[i];
    var id = String(row[COL_PRODUK.ID]).trim();
    if (productIds.indexOf(id) !== -1) {
      var currentStatus = String(row[COL_PRODUK.STATUS] || 'Tersedia').trim();
      statusMap[id] = {
        name: String(row[COL_PRODUK.NAMA] || ''),
        status: currentStatus,
        available: (currentStatus === 'Tersedia')
      };
      if (currentStatus !== 'Tersedia') {
        allAvailable = false;
      }
    }
  }

  return {
    success: true,
    allAvailable: allAvailable,
    details: statusMap
  };
}

/**
 * Mengambil data komprehensif dashboard Admin (dengan proteksi PIN)
 */
function handleGetAdminDashboard(pin) {
  if (!verifyAdminPin(pin)) {
    return { success: false, message: 'PIN Admin Salah atau Akses Ditolak' };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetProduk = ss.getSheetByName(SHEET_NAMES.PRODUK);
  var sheetTrx = ss.getSheetByName(SHEET_NAMES.TRANSAKSI);
  var sheetPembeli = ss.getSheetByName(SHEET_NAMES.PEMBELI);
  var settings = getStoreSettings(ss);

  var now = new Date();
  var products = [];
  var transactions = [];
  var customers = [];
  var alerts24h = [];

  // 1. Data Produk Lengkap (termasuk Modal)
  var countAvailable = 0;
  var countBooked = 0;
  var countSold = 0;

  if (sheetProduk && sheetProduk.getLastRow() > 1) {
    var pData = sheetProduk.getRange(2, 1, sheetProduk.getLastRow() - 1, sheetProduk.getLastColumn()).getValues();
    for (var i = 0; i < pData.length; i++) {
      var row = pData[i];
      var id = String(row[COL_PRODUK.ID]).trim();
      if (!id) continue;

      var status = String(row[COL_PRODUK.STATUS] || 'Tersedia').trim();
      if (status === 'Tersedia') countAvailable++;
      else if (status === 'Dibooking') countBooked++;
      else if (status === 'Terjual') countSold++;

      var bookingTimeStr = row[COL_PRODUK.WAKTU_BOOKING];
      var bookingTime = bookingTimeStr ? new Date(bookingTimeStr) : null;
      var isOver24h = false;
      var bookedHours = 0;

      if (status === 'Dibooking' && bookingTime && !isNaN(bookingTime.getTime())) {
        var diffMs = now.getTime() - bookingTime.getTime();
        bookedHours = Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10;
        if (diffMs > 24 * 60 * 60 * 1000) {
          isOver24h = true;
          alerts24h.push({
            id: id,
            name: String(row[COL_PRODUK.NAMA]),
            price: Number(row[COL_PRODUK.HARGA_JUAL]),
            bookedBy: String(row[COL_PRODUK.BOOKING_OLEH] || '-'),
            bookedAt: formatDateString(bookingTime),
            bookedHours: bookedHours
          });
        }
      }

      products.push({
        id: id,
        name: String(row[COL_PRODUK.NAMA]),
        category: String(row[COL_PRODUK.KATEGORI]),
        size: String(row[COL_PRODUK.UKURAN]),
        chestWidth: Number(row[COL_PRODUK.LEBAR_DADA]) || 0,
        length: Number(row[COL_PRODUK.PANJANG]) || 0,
        condition: String(row[COL_PRODUK.KONDISI]),
        defectNotes: String(row[COL_PRODUK.CATATAN_MINUS] || '-'),
        modalPrice: Number(row[COL_PRODUK.HARGA_MODAL]) || 0,
        sellPrice: Number(row[COL_PRODUK.HARGA_JUAL]) || 0,
        mainPhoto: String(row[COL_PRODUK.FOTO_UTAMA]),
        extraPhotos: parseExtraPhotos(row[COL_PRODUK.FOTO_TAMBAHAN]),
        description: String(row[COL_PRODUK.DESKRIPSI]),
        status: status,
        createdAt: formatDateString(row[COL_PRODUK.TGL_MASUK]),
        updatedAt: formatDateString(row[COL_PRODUK.TGL_UPDATE]),
        bookedBy: String(row[COL_PRODUK.BOOKING_OLEH] || ''),
        bookedAt: bookingTimeStr ? formatDateString(bookingTime) : '',
        isOver24h: isOver24h,
        bookedHours: bookedHours
      });
    }
  }

  // 2. Data Transaksi & Kalkulasi Metrik Keuangan
  var totalRevenue = 0;
  var totalProfit = 0;
  var soldToday = 0;
  var soldThisMonth = 0;
  var fastestSelling = null;
  var minDuration = 999999;

  var todayDateStr = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var currentMonthStr = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM');

  if (sheetTrx && sheetTrx.getLastRow() > 1) {
    var tData = sheetTrx.getRange(2, 1, sheetTrx.getLastRow() - 1, sheetTrx.getLastColumn()).getValues();
    for (var j = 0; j < tData.length; j++) {
      var tRow = tData[j];
      var tId = String(tRow[COL_TRANSAKSI.ID]).trim();
      if (!tId) continue;

      var tDateStr = formatDateString(tRow[COL_TRANSAKSI.TANGGAL]);
      var sell = Number(tRow[COL_TRANSAKSI.HARGA_JUAL]) || 0;
      var profit = Number(tRow[COL_TRANSAKSI.LABA_BERSIH]) || 0;
      var duration = Number(tRow[COL_TRANSAKSI.DURASI_JAM]) || 0;

      totalRevenue += sell;
      totalProfit += profit;

      if (tDateStr.indexOf(todayDateStr) === 0) soldToday++;
      if (tDateStr.indexOf(currentMonthStr) === 0) soldThisMonth++;

      if (duration > 0 && duration < minDuration) {
        minDuration = duration;
        fastestSelling = {
          name: String(tRow[COL_TRANSAKSI.NAMA_PRODUK]),
          durationHours: duration
        };
      }

      transactions.push({
        id: tId,
        date: tDateStr,
        productId: String(tRow[COL_TRANSAKSI.ID_PRODUK]),
        productName: String(tRow[COL_TRANSAKSI.NAMA_PRODUK]),
        modalPrice: Number(tRow[COL_TRANSAKSI.HARGA_MODAL]) || 0,
        sellPrice: sell,
        profit: profit,
        customerName: String(tRow[COL_TRANSAKSI.NAMA_PEMBELI]),
        whatsapp: String(tRow[COL_TRANSAKSI.NO_WA]),
        city: String(tRow[COL_TRANSAKSI.KOTA_ALAMAT]),
        durationHours: duration
      });
    }
  }

  // 3. Data Pembeli
  if (sheetPembeli && sheetPembeli.getLastRow() > 1) {
    var cData = sheetPembeli.getRange(2, 1, sheetPembeli.getLastRow() - 1, sheetPembeli.getLastColumn()).getValues();
    for (var k = 0; k < cData.length; k++) {
      var cRow = cData[k];
      var wa = String(cRow[COL_PEMBELI.NO_WA]).trim();
      if (!wa) continue;

      customers.push({
        whatsapp: wa,
        name: String(cRow[COL_PEMBELI.NAMA]),
        address: String(cRow[COL_PEMBELI.ALAMAT]),
        totalTrx: Number(cRow[COL_PEMBELI.TOTAL_TRX]) || 0,
        totalSpend: Number(cRow[COL_PEMBELI.TOTAL_BELANJA]) || 0,
        lastPurchase: formatDateString(cRow[COL_PEMBELI.TERAKHIR_BELANJA])
      });
    }
  }

  return {
    success: true,
    metrics: {
      availableCount: countAvailable,
      bookedCount: countBooked,
      soldCount: countSold,
      soldToday: soldToday,
      soldThisMonth: soldThisMonth,
      totalRevenue: totalRevenue,
      totalProfit: totalProfit,
      fastestItem: fastestSelling ? fastestSelling.name + ' (' + fastestSelling.durationHours + ' jam)' : '-'
    },
    alertsOver24h: alerts24h,
    products: products.reverse(), // Tampilkan yang terbaru di atas
    transactions: transactions.reverse(),
    customers: customers,
    settings: settings
  };
}

// ============================================================================
// HANDLER FUNGSI POST (MUTASI DATA & CONCURRENCY LOCK)
// ============================================================================

/**
 * Mengunci dan menahan barang saat pembeli melanjutkan ke WhatsApp (Atomic Lock)
 */
function handleCheckoutHold(payload) {
  var lock = LockService.getScriptLock();
  var successLock = lock.tryLock(10000); // Tunggu maksimal 10 detik

  if (!successLock) {
    return {
      success: false,
      message: 'Server sedang sibuk memproses pesanan lain. Silakan coba 3 detik lagi.'
    };
  }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAMES.PRODUK);
    var itemIds = payload.items || [];
    var customer = payload.customer || {};

    if (itemIds.length === 0) {
      return { success: false, message: 'Daftar barang checkout kosong.' };
    }

    var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
    var unavailableItems = [];
    var rowsToUpdate = [];

    // Verifikasi seluruh barang masih 'Tersedia'
    for (var i = 0; i < data.length; i++) {
      var row = data[i];
      var id = String(row[COL_PRODUK.ID]).trim();
      var rowIndex = i + 2;

      if (itemIds.indexOf(id) !== -1) {
        var status = String(row[COL_PRODUK.STATUS] || 'Tersedia').trim();
        if (status !== 'Tersedia') {
          unavailableItems.push(String(row[COL_PRODUK.NAMA]) + ' (' + status + ')');
        } else {
          rowsToUpdate.push(rowIndex);
        }
      }
    }

    // Jika ada yang sudah tidak tersedia (keduluan orang lain)
    if (unavailableItems.length > 0) {
      return {
        success: false,
        message: 'Maaf, barang berikut sudah tidak tersedia: ' + unavailableItems.join(', ') + '. Silakan sesuaikan keranjang Anda.'
      };
    }

    // Update status menjadi 'Dibooking' dan catat identitas pemesan
    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
    var buyerInfo = (customer.name || 'Pembeli Web') + ' (' + (customer.phone || '-') + ')';

    for (var j = 0; j < rowsToUpdate.length; j++) {
      var r = rowsToUpdate[j];
      sheet.getRange(r, COL_PRODUK.STATUS + 1).setValue('Dibooking');
      sheet.getRange(r, COL_PRODUK.TGL_UPDATE + 1).setValue(nowStr);
      sheet.getRange(r, COL_PRODUK.BOOKING_OLEH + 1).setValue(buyerInfo);
      sheet.getRange(r, COL_PRODUK.WAKTU_BOOKING + 1).setValue(nowStr);
    }

    return {
      success: true,
      message: 'Barang berhasil dibooking! Mengarahkan ke WhatsApp...'
    };

  } finally {
    lock.releaseLock();
  }
}

/**
 * Menambah produk baru ke Sheet Produk dengan ID sekuensial otomatis
 * Mendukung upload foto file langsung (Base64 -> Google Drive)
 */
function handleAddProduct(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAMES.PRODUK);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    var newId = generateNextId(sheet, 'TRF-');
    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');

    // Proses Foto Utama (Upload dari File Base64 atau URL manual)
    var mainPhotoUrl = data.mainPhoto || '';
    if (data.mainPhotoBase64) {
      mainPhotoUrl = uploadImageToDrive(data.mainPhotoBase64, 'main_' + newId, data.mainPhotoMime);
    }

    // Proses Foto Tambahan / Galeri
    var extraPhotoUrls = [];
    if (Array.isArray(data.extraPhotosBase64) && data.extraPhotosBase64.length > 0) {
      for (var ep = 0; ep < data.extraPhotosBase64.length; ep++) {
        var epUrl = uploadImageToDrive(data.extraPhotosBase64[ep], 'extra_' + newId + '_' + (ep + 1));
        if (epUrl) extraPhotoUrls.push(epUrl);
      }
    }
    if (data.extraPhotos) {
      var manualExtras = Array.isArray(data.extraPhotos) ? data.extraPhotos : String(data.extraPhotos).split(',');
      for (var me = 0; me < manualExtras.length; me++) {
        var cleanMe = manualExtras[me].trim();
        if (cleanMe && extraPhotoUrls.indexOf(cleanMe) === -1) extraPhotoUrls.push(cleanMe);
      }
    }

    var newRow = [
      newId,
      data.name || 'Untitled Thrift',
      data.category || 'General',
      data.size || '',
      Number(data.chestWidth) || 0,
      Number(data.length) || 0,
      data.condition || 'Good',
      data.defectNotes || '-',
      Number(data.modalPrice) || 0,
      Number(data.sellPrice) || 0,
      mainPhotoUrl,
      extraPhotoUrls.join(','),
      data.description || '',
      data.status || 'Tersedia',
      nowStr,
      nowStr,
      '',
      ''
    ];

    sheet.appendRow(newRow);
    return { success: true, message: 'Produk berhasil ditambahkan!', id: newId };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Memperbarui data detail produk yang sudah ada
 * Mendukung upload foto baru (Base64 -> Google Drive)
 */
function handleUpdateProduct(id, data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAMES.PRODUK);
  var rowIndex = findRowIndexById(sheet, COL_PRODUK.ID, id);

  if (rowIndex === -1) {
    return { success: false, message: 'Produk dengan ID ' + id + ' tidak ditemukan.' };
  }

  var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');

  if (data.name !== undefined) sheet.getRange(rowIndex, COL_PRODUK.NAMA + 1).setValue(data.name);
  if (data.category !== undefined) sheet.getRange(rowIndex, COL_PRODUK.KATEGORI + 1).setValue(data.category);
  if (data.size !== undefined) sheet.getRange(rowIndex, COL_PRODUK.UKURAN + 1).setValue(data.size);
  if (data.chestWidth !== undefined) sheet.getRange(rowIndex, COL_PRODUK.LEBAR_DADA + 1).setValue(Number(data.chestWidth) || 0);
  if (data.length !== undefined) sheet.getRange(rowIndex, COL_PRODUK.PANJANG + 1).setValue(Number(data.length) || 0);
  if (data.condition !== undefined) sheet.getRange(rowIndex, COL_PRODUK.KONDISI + 1).setValue(data.condition);
  if (data.defectNotes !== undefined) sheet.getRange(rowIndex, COL_PRODUK.CATATAN_MINUS + 1).setValue(data.defectNotes);
  if (data.modalPrice !== undefined) sheet.getRange(rowIndex, COL_PRODUK.HARGA_MODAL + 1).setValue(Number(data.modalPrice) || 0);
  if (data.sellPrice !== undefined) sheet.getRange(rowIndex, COL_PRODUK.HARGA_JUAL + 1).setValue(Number(data.sellPrice) || 0);

  // Update Foto Utama jika ada file baru diunggah
  if (data.mainPhotoBase64) {
    var uploadedMain = uploadImageToDrive(data.mainPhotoBase64, 'main_' + id, data.mainPhotoMime);
    sheet.getRange(rowIndex, COL_PRODUK.FOTO_UTAMA + 1).setValue(uploadedMain);
  } else if (data.mainPhoto !== undefined) {
    sheet.getRange(rowIndex, COL_PRODUK.FOTO_UTAMA + 1).setValue(data.mainPhoto);
  }

  // Update Foto Tambahan jika ada file baru diunggah
  if (Array.isArray(data.extraPhotosBase64) && data.extraPhotosBase64.length > 0) {
    var newExtraUrls = [];
    for (var ex = 0; ex < data.extraPhotosBase64.length; ex++) {
      var exUrl = uploadImageToDrive(data.extraPhotosBase64[ex], 'extra_' + id + '_' + (ex + 1));
      if (exUrl) newExtraUrls.push(exUrl);
    }
    if (data.extraPhotos) {
      var existExtras = Array.isArray(data.extraPhotos) ? data.extraPhotos : String(data.extraPhotos).split(',');
      for (var ee = 0; ee < existExtras.length; ee++) {
        var cEe = existExtras[ee].trim();
        if (cEe && newExtraUrls.indexOf(cEe) === -1) newExtraUrls.push(cEe);
      }
    }
    sheet.getRange(rowIndex, COL_PRODUK.FOTO_TAMBAHAN + 1).setValue(newExtraUrls.join(','));
  } else if (data.extraPhotos !== undefined) {
    var extra = Array.isArray(data.extraPhotos) ? data.extraPhotos.join(',') : data.extraPhotos;
    sheet.getRange(rowIndex, COL_PRODUK.FOTO_TAMBAHAN + 1).setValue(extra);
  }

  if (data.description !== undefined) sheet.getRange(rowIndex, COL_PRODUK.DESKRIPSI + 1).setValue(data.description);

  sheet.getRange(rowIndex, COL_PRODUK.TGL_UPDATE + 1).setValue(nowStr);

  return { success: true, message: 'Data produk berhasil diperbarui!' };
}

/**
 * 1-Click Status Update: Tersedia / Dibooking / Terjual
 * Saat status Terjual, otomatis mencatat ke sheet Transaksi dan memperbarui riwayat Pembeli
 */
function handleUpdateStatus(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetProduk = ss.getSheetByName(SHEET_NAMES.PRODUK);
  var sheetTrx = ss.getSheetByName(SHEET_NAMES.TRANSAKSI);
  var sheetPembeli = ss.getSheetByName(SHEET_NAMES.PEMBELI);

  var id = payload.id;
  var newStatus = payload.newStatus;
  var rowIndex = findRowIndexById(sheetProduk, COL_PRODUK.ID, id);

  if (rowIndex === -1) {
    return { success: false, message: 'Produk ID ' + id + ' tidak ditemukan.' };
  }

  var row = sheetProduk.getRange(rowIndex, 1, 1, sheetProduk.getLastColumn()).getValues()[0];
  var now = new Date();
  var nowStr = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');

  var productName = String(row[COL_PRODUK.NAMA]);
  var modal = Number(row[COL_PRODUK.HARGA_MODAL]) || 0;
  var sell = Number(row[COL_PRODUK.HARGA_JUAL]) || 0;
  var profit = sell - modal;
  var createdAt = row[COL_PRODUK.TGL_MASUK] ? new Date(row[COL_PRODUK.TGL_MASUK]) : now;

  // Hitung durasi jam dari barang masuk s.d laku
  var durationHours = 0;
  if (!isNaN(createdAt.getTime())) {
    var diffMs = now.getTime() - createdAt.getTime();
    durationHours = Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10;
  }

  // Update status pada Sheet Produk
  sheetProduk.getRange(rowIndex, COL_PRODUK.STATUS + 1).setValue(newStatus);
  sheetProduk.getRange(rowIndex, COL_PRODUK.TGL_UPDATE + 1).setValue(nowStr);

  if (newStatus === 'Terjual') {
    // 1. Catat ke Sheet Transaksi
    var buyerName = payload.buyerName || (row[COL_PRODUK.BOOKING_OLEH] ? String(row[COL_PRODUK.BOOKING_OLEH]).split('(')[0].trim() : 'Customer');
    var buyerPhone = payload.buyerPhone || (row[COL_PRODUK.BOOKING_OLEH] && row[COL_PRODUK.BOOKING_OLEH].indexOf('(') !== -1 ? String(row[COL_PRODUK.BOOKING_OLEH]).split('(')[1].replace(')', '').trim() : '-');
    var buyerAddress = payload.buyerAddress || 'Alamat via WhatsApp';

    var trxId = generateNextId(sheetTrx, 'TRX-');
    sheetTrx.appendRow([
      trxId,
      nowStr,
      id,
      productName,
      modal,
      sell,
      profit,
      buyerName,
      buyerPhone,
      buyerAddress,
      durationHours
    ]);

    // 2. Perbarui / Tambah Data Pembeli
    if (buyerPhone && buyerPhone !== '-') {
      upsertCustomer(sheetPembeli, buyerPhone, buyerName, buyerAddress, sell, nowStr);
    }

  } else if (newStatus === 'Tersedia') {
    // Bersihkan data booking
    sheetProduk.getRange(rowIndex, COL_PRODUK.BOOKING_OLEH + 1).setValue('');
    sheetProduk.getRange(rowIndex, COL_PRODUK.WAKTU_BOOKING + 1).setValue('');
  } else if (newStatus === 'Dibooking') {
    var booker = payload.buyerName ? payload.buyerName + ' (' + (payload.buyerPhone || '-') + ')' : (row[COL_PRODUK.BOOKING_OLEH] || 'Manual Booking Admin');
    sheetProduk.getRange(rowIndex, COL_PRODUK.BOOKING_OLEH + 1).setValue(booker);
    sheetProduk.getRange(rowIndex, COL_PRODUK.WAKTU_BOOKING + 1).setValue(nowStr);
  }

  return {
    success: true,
    message: 'Status produk ' + id + ' berhasil diubah menjadi: ' + newStatus
  };
}

/**
 * Menghapus produk dari Sheet Produk
 */
function handleDeleteProduct(id) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAMES.PRODUK);
  var rowIndex = findRowIndexById(sheet, COL_PRODUK.ID, id);

  if (rowIndex === -1) {
    return { success: false, message: 'Produk tidak ditemukan.' };
  }

  sheet.deleteRow(rowIndex);
  return { success: true, message: 'Produk ' + id + ' berhasil dihapus.' };
}

/**
 * Memperbarui pengaturan toko di Sheet Pengaturan
 */
function handleUpdateSettings(settingsObj) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheet || sheet.getLastRow() <= 1) {
    return { success: false, message: 'Sheet Pengaturan tidak ditemukan' };
  }

  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();

  for (var key in settingsObj) {
    var found = false;
    for (var i = 0; i < data.length; i++) {
      if (data[i][0] === key) {
        sheet.getRange(i + 2, 2).setValue(settingsObj[key]);
        found = true;
        break;
      }
    }
    if (!found) {
      sheet.appendRow([key, settingsObj[key], 'Pengaturan kustom']);
    }
  }

  return { success: true, message: 'Pengaturan toko berhasil disimpan!' };
}

// ============================================================================
// HELPER FUNCTIONS (UTILITIES & DATABASE ENGINE)
// ============================================================================

/**
 * Verifikasi PIN Admin dengan mencocokkan ke sheet Pengaturan
 */
function verifyAdminPin(inputPin) {
  if (!inputPin) return false;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  var validPin = '778899'; // Default fallback

  if (sheet && sheet.getLastRow() > 1) {
    var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < data.length; i++) {
      if (data[i][COL_PENGATURAN.KUNCI] === 'PIN_ADMIN') {
        validPin = String(data[i][COL_PENGATURAN.NILAI]).trim();
        break;
      }
    }
  }

  return String(inputPin).trim() === validPin;
}

/**
 * Membaca seluruh konfigurasi di Sheet Pengaturan menjadi objek JavaScript
 */
function getStoreSettings(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  var settings = {};
  if (!sheet || sheet.getLastRow() <= 1) return settings;

  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (var i = 0; i < data.length; i++) {
    var key = String(data[i][0]).trim();
    var val = String(data[i][1]).trim();
    if (key) {
      // Jangan ekspos PIN_ADMIN ke settings publik
      if (key !== 'PIN_ADMIN') {
        settings[key] = val;
      }
    }
  }
  return settings;
}

/**
 * Menghasilkan Unique Sequential ID: PREFIX-YYYYMM-XXX
 */
function generateNextId(sheet, prefix) {
  var now = new Date();
  var yearMonth = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyyMM');
  var fullPrefix = prefix + yearMonth + '-';
  var maxNum = 0;

  if (sheet && sheet.getLastRow() > 1) {
    var idColData = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < idColData.length; i++) {
      var currentId = String(idColData[i][0]).trim();
      if (currentId.indexOf(fullPrefix) === 0) {
        var numPart = parseInt(currentId.replace(fullPrefix, ''), 10);
        if (!isNaN(numPart) && numPart > maxNum) {
          maxNum = numPart;
        }
      }
    }
  }

  var nextNum = maxNum + 1;
  var paddedNum = ('000' + nextNum).slice(-3);
  return fullPrefix + paddedNum;
}

/**
 * Mencari indeks baris (1-based sheet row) berdasarkan nilai kolom ID
 */
function findRowIndexById(sheet, colIndex, idToFind) {
  if (!sheet || sheet.getLastRow() <= 1) return -1;
  var data = sheet.getRange(2, colIndex + 1, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][0]).trim() === String(idToFind).trim()) {
      return i + 2; // Baris riil di sheet (offset baris header)
    }
  }
  return -1;
}

/**
 * Menambah atau memperbarui total transaksi pembeli
 */
function upsertCustomer(sheetPembeli, wa, name, address, purchaseAmount, dateStr) {
  if (!sheetPembeli) return;
  var rowIndex = findRowIndexById(sheetPembeli, COL_PEMBELI.NO_WA, wa);

  if (rowIndex === -1) {
    // Tambah pembeli baru
    sheetPembeli.appendRow([wa, name, address, 1, purchaseAmount, dateStr]);
  } else {
    // Update pembeli lama
    var existingRow = sheetPembeli.getRange(rowIndex, 1, 1, sheetPembeli.getLastColumn()).getValues()[0];
    var currentTrx = Number(existingRow[COL_PEMBELI.TOTAL_TRX]) || 0;
    var currentSpend = Number(existingRow[COL_PEMBELI.TOTAL_BELANJA]) || 0;

    sheetPembeli.getRange(rowIndex, COL_PEMBELI.NAMA + 1).setValue(name);
    sheetPembeli.getRange(rowIndex, COL_PEMBELI.ALAMAT + 1).setValue(address);
    sheetPembeli.getRange(rowIndex, COL_PEMBELI.TOTAL_TRX + 1).setValue(currentTrx + 1);
    sheetPembeli.getRange(rowIndex, COL_PEMBELI.TOTAL_BELANJA + 1).setValue(currentSpend + purchaseAmount);
    sheetPembeli.getRange(rowIndex, COL_PEMBELI.TERAKHIR_BELANJA + 1).setValue(dateStr);
  }
}

/**
 * Memformat tanggal menjadi format string YYYY-MM-DD HH:mm yang konsisten
 */
function formatDateString(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  }
  return String(val);
}

/**
 * Memecah string foto tambahan yang dipisahkan koma
 */
function parseExtraPhotos(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  var str = String(val).trim();
  if (!str) return [];
  return str.split(',').map(function(item) { return item.trim(); }).filter(function(item) { return item.length > 0; });
}

/**
 * Mengunggah data gambar Base64 ke folder Google Drive 'The TRifting - Foto Produk'
 * Mengatur permission publik (Anyone with link view) dan mengembalikan URL CDN resmi: https://lh3.googleusercontent.com/d/FILE_ID
 */
function uploadImageToDrive(base64Data, fileName, mimeType) {
  if (!base64Data) return '';
  var str = String(base64Data).trim();
  
  // Jika sudah berupa URL online http/https, tidak perlu diunggah ulang
  if (str.indexOf('http://') === 0 || str.indexOf('https://') === 0) {
    return str;
  }

  var folderName = 'The TRifting - Foto Produk';
  var folders = DriveApp.getFoldersByName(folderName);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

  var cleanBase64 = str;
  var detectedMime = mimeType || 'image/jpeg';
  if (str.indexOf(';base64,') !== -1) {
    var parts = str.split(';base64,');
    detectedMime = parts[0].replace('data:', '') || detectedMime;
    cleanBase64 = parts[1];
  }

  var decodedBytes = Utilities.base64Decode(cleanBase64);
  var safeName = (fileName || 'item_' + Date.now()) + (detectedMime.indexOf('png') !== -1 ? '.png' : '.jpg');
  var blob = Utilities.newBlob(decodedBytes, detectedMime, safeName);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var fileId = file.getId();
  // Gunakan Google Drive Thumbnail CDN yang cepat dan kebal dari pemblokiran cookies pihak ketiga
  return 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200';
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

/**
 * Output helper standar untuk mengembalikan respon JSON
 */
function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
