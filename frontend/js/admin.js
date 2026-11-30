/**
 * ============================================================================
 * [The TRifting] - admin.js
 * Logika Dashboard Admin & Manajemen Operasional Toko Thrifting
 * Arsitektur: ZettBOT by Zettbos
 * ============================================================================
 * Fitur:
 * 1. Proteksi PIN Server-Side (Verifikasi setiap panggilan API).
 * 2. Metrik Keuangan Komprehensif (Stok, Terjual, Omzet, Laba Bersih).
 * 3. Alert Otomatis Barang Dibooking > 24 Jam dengan Quick WhatsApp Follow-up.
 * 4. 1-Click Status Update (Tersedia, Dibooking, Terjual -> Auto Log Transaksi).
 * 5. CRUD Produk & Direktori Pembeli.
 * 6. Ekspor Laporan ke Spreadsheet / CSV.
 * ============================================================================
 */

const AdminState = {
  pin: '',
  dashboardData: null,
  activeTab: 'produk',
  currentEditingProduct: null,
  selectedMainPhotoFile: null,
  selectedExtraPhotoFiles: []
};

document.addEventListener('DOMContentLoaded', () => {
  checkSessionPin();
  setupAdminListeners();
});

/**
 * 1. Manajemen Sesi & Autentikasi PIN
 */
function checkSessionPin() {
  const savedPin = sessionStorage.getItem('thetrifting_pin');
  if (savedPin) {
    AdminState.pin = savedPin;
    loadAdminDashboard();
  } else {
    showPinModal();
  }
}

function showPinModal() {
  const modal = document.getElementById('pinModal');
  if (modal) modal.style.display = 'flex';
  const pinInput = document.getElementById('adminPinInput');
  if (pinInput) {
    pinInput.value = '';
    pinInput.focus();
  }
}

async function submitPinLogin() {
  const pinInput = document.getElementById('adminPinInput');
  const pin = pinInput.value.trim();

  if (!pin) {
    showAdminToast('Masukkan PIN Admin!', 'error');
    return;
  }

  const btn = document.getElementById('btnSubmitPin');
  btn.disabled = true;
  btn.textContent = 'Memverifikasi...';

  try {
    const url = `${CONFIG.API_URL}?action=getAdminDashboard&pin=${encodeURIComponent(pin)}&t=${Date.now()}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.success) {
      AdminState.pin = pin;
      sessionStorage.setItem('thetrifting_pin', pin);
      AdminState.dashboardData = data;
      document.getElementById('pinModal').style.display = 'none';
      renderAllAdminUI(data);
      showAdminToast('Login berhasil!');
    } else {
      showAdminToast(data.message || 'PIN Admin Salah!', 'error');
      pinInput.value = '';
      pinInput.focus();
    }
  } catch (err) {
    console.error('Login error:', err);
    showAdminToast('Koneksi ke Apps Script gagal. Periksa konfigurasi URL API.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Masuk Dashboard';
  }
}

function logoutAdmin() {
  sessionStorage.removeItem('thetrifting_pin');
  AdminState.pin = '';
  location.reload();
}

/**
 * 2. Memuat Data Lengkap Dashboard Admin
 */
async function loadAdminDashboard() {
  try {
    const url = `${CONFIG.API_URL}?action=getAdminDashboard&pin=${encodeURIComponent(AdminState.pin)}&t=${Date.now()}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.success) {
      AdminState.dashboardData = data;
      renderAllAdminUI(data);
    } else {
      showAdminToast('Sesi berakhir atau PIN salah.', 'error');
      logoutAdmin();
    }
  } catch (err) {
    console.error('Fetch dashboard error:', err);
    showAdminToast('Gagal memuat data dari server.', 'error');
  }
}

/**
 * 3. Render Seluruh Elemen Antarmuka Admin
 */
function renderAllAdminUI(data) {
  renderMetrics(data.metrics);
  renderAlerts24h(data.alertsOver24h);
  renderProductsTable(data.products);
  renderTransactionsTable(data.transactions);
  renderCustomersTable(data.customers);
  populateSettingsForm(data.settings);
}

/**
 * Render Metrik Ringkasan Keuangan (Grid 2-3 Kolom Anti Tumpuk)
 */
function renderMetrics(metrics) {
  if (!metrics) return;

  document.getElementById('mStokTersedia').textContent = metrics.availableCount || 0;
  document.getElementById('mStokDibooking').textContent = metrics.bookedCount || 0;
  document.getElementById('mTerjualBulanIni').textContent = metrics.soldThisMonth || 0;
  document.getElementById('mTerjualHariIni').textContent = metrics.soldToday || 0;
  document.getElementById('mTotalOmzet').textContent = `Rp ${formatNumber(metrics.totalRevenue || 0)}`;
  document.getElementById('mTotalLaba').textContent = `Rp ${formatNumber(metrics.totalProfit || 0)}`;
  
  const fastestEl = document.getElementById('mBarangTercepat');
  if (fastestEl) fastestEl.textContent = metrics.fastestItem || '-';
}

/**
 * Render Peringatan Barang Dibooking > 24 Jam
 */
function renderAlerts24h(alerts) {
  const container = document.getElementById('alert24hContainer');
  if (!container) return;

  if (!alerts || alerts.length === 0) {
    container.style.display = 'none';
    return;
  }

  container.style.display = 'flex';
  const listEl = document.getElementById('alert24hList');
  listEl.innerHTML = alerts.map(item => {
    // Nomor HP buyer untuk quick WA
    let phone = '';
    if (item.bookedBy && item.bookedBy.indexOf('(') !== -1) {
      phone = item.bookedBy.split('(')[1].replace(')', '').trim().replace(/[^0-9]/g, '');
      if (phone.startsWith('0')) phone = '62' + phone.substring(1);
    }

    const waMsg = encodeURIComponent(`Halo Kak ${item.bookedBy.split('(')[0].trim()}, mau konfirmasi pesanan thrift [${item.name}] di The TRifting. Karena sudah dibooking ${item.bookedHours} jam, apakah masih jadi diambil? Mohon infonya ya kak. Terima kasih!`);
    const waLink = phone ? `https://wa.me/${phone}?text=${waMsg}` : '#';

    return `
      <div class="alert-item-card">
        <div class="alert-info-text">
          <strong>${escapeHtml(item.name)} (Rp ${formatNumber(item.price)})</strong>
          <span style="color:#9ca3af; font-size:0.8rem;">
            Dibooking oleh: <strong>${escapeHtml(item.bookedBy)}</strong> sejak ${item.bookedAt} (${item.bookedHours} jam yang lalu)
          </span>
        </div>
        <div class="alert-actions">
          ${phone ? `<a href="${waLink}" target="_blank" class="btn-admin btn-admin-primary" style="font-size:0.75rem; padding:4px 8px;">Chat Follow-up WA</a>` : ''}
          <button class="btn-admin btn-admin-danger" onclick="quickUpdateStatus('${item.id}', 'Tersedia')" style="font-size:0.75rem; padding:4px 8px;">Lepas Booking</button>
          <button class="btn-admin" onclick="openSoldModal('${item.id}')" style="font-size:0.75rem; padding:4px 8px; background:#10b981; color:#fff;">Tandai Terjual</button>
        </div>
      </div>
    `;
  }).join('');
}

/**
 * Render Tabel Manajemen Produk
 */
function renderProductsTable(products) {
  const tbody = document.getElementById('productsTableBody');
  if (!tbody) return;

  if (!products || products.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:24px; color:#9ca3af;">Belum ada data barang. Klik "+ Tambah Barang Baru" di atas.</td></tr>`;
    return;
  }

  tbody.innerHTML = products.map((p, idx) => {
    let statusClass = 'tersedia';
    if (p.status === 'Dibooking') statusClass = 'dibooking';
    if (p.status === 'Terjual') statusClass = 'terjual';

    return `
      <tr>
        <td style="font-family:monospace; color:#10b981; font-weight:700;">${escapeHtml(p.id)}</td>
        <td>
          <div style="display:flex; align-items:center; gap:8px;">
            <img src="${escapeHtml(p.mainPhoto || 'https://via.placeholder.com/40')}" style="width:36px; height:36px; border-radius:4px; object-fit:cover; background:#000;" onerror="this.src='https://via.placeholder.com/40'">
            <div>
              <div style="font-weight:700; color:#fff;">${escapeHtml(p.name)}</div>
              <div style="font-size:0.7rem; color:#9ca3af;">${escapeHtml(p.category)} | Tag: ${escapeHtml(p.size)}</div>
            </div>
          </div>
        </td>
        <td>${p.chestWidth ? p.chestWidth + ' cm' : '-'} / ${p.length ? p.length + ' cm' : '-'}</td>
        <td><span class="badge-status ${p.condition === 'Like New' ? 'tersedia' : p.condition === 'Ada Minus' ? 'dibooking' : ''}" style="font-size:0.65rem;">${escapeHtml(p.condition)}</span></td>
        <td style="color:#9ca3af;">Rp ${formatNumber(p.modalPrice)}</td>
        <td style="color:#f8fafc; font-weight:700;">Rp ${formatNumber(p.sellPrice)}</td>
        <td style="color:#10b981; font-weight:700;">Rp ${formatNumber(p.sellPrice - p.modalPrice)}</td>
        <td>
          <span class="badge-status ${statusClass}">${escapeHtml(p.status)}</span>
          ${p.status === 'Dibooking' && p.isOver24h ? `<div style="font-size:0.65rem; color:#f59e0b; margin-top:2px;">⚠️ >24 Jam</div>` : ''}
        </td>
        <td>
          <div class="status-actions">
            <button class="btn-status-quick available" onclick="quickUpdateStatus('${p.id}', 'Tersedia')" title="Tandai Tersedia">Tersedia</button>
            <button class="btn-status-quick" onclick="quickUpdateStatus('${p.id}', 'Dibooking')" title="Tandai Dibooking">Booking</button>
            <button class="btn-status-quick sold" onclick="openSoldModal('${p.id}')" title="Tandai Terjual">Sold</button>
          </div>
        </td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="btn-admin" onclick="openEditProductModal('${p.id}')" style="padding:4px 8px; font-size:0.75rem;">Edit</button>
            <button class="btn-admin btn-admin-danger" onclick="confirmDeleteProduct('${p.id}')" style="padding:4px 8px; font-size:0.75rem;">Hapus</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

/**
 * Render Tabel Riwayat Transaksi Penjualan
 */
function renderTransactionsTable(transactions) {
  const tbody = document.getElementById('transactionsTableBody');
  if (!tbody) return;

  if (!transactions || transactions.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:24px; color:#9ca3af;">Belum ada riwayat transaksi barang terjual.</td></tr>`;
    return;
  }

  tbody.innerHTML = transactions.map(t => `
    <tr>
      <td style="font-family:monospace; color:#10b981;">${escapeHtml(t.id)}</td>
      <td style="white-space:nowrap;">${escapeHtml(t.date)}</td>
      <td><strong>${escapeHtml(t.productName)}</strong> <span style="font-size:0.75rem; color:#9ca3af;">(${escapeHtml(t.productId)})</span></td>
      <td>Rp ${formatNumber(t.modalPrice)}</td>
      <td style="font-weight:700;">Rp ${formatNumber(t.sellPrice)}</td>
      <td style="color:#10b981; font-weight:800;">Rp ${formatNumber(t.profit)}</td>
      <td>${escapeHtml(t.customerName)}</td>
      <td>
        <a href="https://wa.me/${escapeHtml(t.whatsapp.replace(/[^0-9]/g, ''))}" target="_blank" style="color:#38bdf8; text-decoration:none;">
          ${escapeHtml(t.whatsapp)}
        </a>
      </td>
      <td>${t.durationHours ? t.durationHours + ' jam' : '-'}</td>
    </tr>
  `).join('');
}

/**
 * Render Tabel Direktori Pembeli
 */
function renderCustomersTable(customers) {
  const tbody = document.getElementById('customersTableBody');
  if (!tbody) return;

  if (!customers || customers.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px; color:#9ca3af;">Belum ada data pelanggan tercatat.</td></tr>`;
    return;
  }

  tbody.innerHTML = customers.map(c => {
    let cleanWa = c.whatsapp.replace(/[^0-9]/g, '');
    if (cleanWa.startsWith('0')) cleanWa = '62' + cleanWa.substring(1);

    return `
      <tr>
        <td style="font-weight:700;">${escapeHtml(c.name)}</td>
        <td>
          <a href="https://wa.me/${cleanWa}" target="_blank" class="btn-admin" style="font-size:0.75rem; padding:2px 8px; color:#10b981;">
            💬 ${escapeHtml(c.whatsapp)}
          </a>
        </td>
        <td style="font-size:0.8rem; color:#9ca3af;">${escapeHtml(c.address)}</td>
        <td style="text-align:center; font-weight:700;">${c.totalTrx}x</td>
        <td style="color:#f8fafc; font-weight:800;">Rp ${formatNumber(c.totalSpend)}</td>
        <td style="color:#9ca3af; font-size:0.8rem;">${escapeHtml(c.lastPurchase)}</td>
      </tr>
    `;
  }).join('');
}

/**
 * Mengisi formulir pengaturan
 */
function populateSettingsForm(settings) {
  if (!settings) return;
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && val !== undefined) el.value = val;
  };

  setVal('setStoreName', settings.NAMA_TOKO || 'The TRifting');
  setVal('setWaNumber', settings.NO_WHATSAPP || '');
  setVal('setOperatingHours', settings.JAM_OPERASIONAL || '10:00 - 21:00 WIB');
  setVal('setNextDrop', settings.JADWAL_DROP_BERIKUTNYA || '');
  setVal('setDropBanner', settings.INFO_DROP_BANNER || '');
}

/**
 * 4. Aksi CRUD Produk (Tambah & Edit) & Upload Gambar Langsung
 */
function openAddProductModal() {
  AdminState.currentEditingProduct = null;
  AdminState.selectedMainPhotoFile = null;
  AdminState.selectedExtraPhotoFiles = [];

  document.getElementById('productFormModalTitle').textContent = 'Tambah Barang Thrift Baru';
  document.getElementById('productForm').reset();
  document.getElementById('prodIdField').value = '';

  const fileInput = document.getElementById('prodMainPhotoFile');
  if (fileInput) fileInput.value = '';
  const extraInput = document.getElementById('prodExtraPhotosFiles');
  if (extraInput) extraInput.value = '';

  // Reset Foto Utama
  const previewBox = document.getElementById('mainPhotoPreviewBox');
  const placeholder = document.getElementById('mainPhotoPlaceholder');
  if (previewBox) previewBox.style.display = 'none';
  if (placeholder) placeholder.style.display = 'block';

  // Reset Foto Tambahan
  const extraContainer = document.getElementById('extraPhotosPreviewContainer');
  if (extraContainer) extraContainer.innerHTML = '';

  document.getElementById('productFormModal').style.display = 'flex';
}

function openEditProductModal(productId) {
  const p = AdminState.dashboardData.products.find(item => item.id === productId);
  if (!p) return;

  AdminState.currentEditingProduct = p;
  AdminState.selectedMainPhotoFile = null;
  AdminState.selectedExtraPhotoFiles = [];

  const fileInput = document.getElementById('prodMainPhotoFile');
  if (fileInput) fileInput.value = '';
  const extraInput = document.getElementById('prodExtraPhotosFiles');
  if (extraInput) extraInput.value = '';

  document.getElementById('productFormModalTitle').textContent = `Edit Barang: ${p.id}`;
  
  document.getElementById('prodIdField').value = p.id;
  document.getElementById('prodName').value = p.name;
  document.getElementById('prodCategory').value = p.category;
  document.getElementById('prodSize').value = p.size;
  document.getElementById('prodChestWidth').value = p.chestWidth || '';
  document.getElementById('prodLength').value = p.length || '';
  document.getElementById('prodCondition').value = p.condition;
  document.getElementById('prodDefectNotes').value = p.defectNotes || '-';
  document.getElementById('prodModalPrice').value = p.modalPrice;
  document.getElementById('prodSellPrice').value = p.sellPrice;
  document.getElementById('prodMainPhoto').value = p.mainPhoto || '';
  document.getElementById('prodExtraPhotos').value = Array.isArray(p.extraPhotos) ? p.extraPhotos.join(', ') : (p.extraPhotos || '');
  document.getElementById('prodDescription').value = p.description || '';

  // Tampilkan preview Foto Utama yang sudah ada
  const previewBox = document.getElementById('mainPhotoPreviewBox');
  const previewImg = document.getElementById('mainPhotoPreviewImg');
  const placeholder = document.getElementById('mainPhotoPlaceholder');
  if (p.mainPhoto) {
    if (previewImg) previewImg.src = p.mainPhoto;
    if (previewBox) previewBox.style.display = 'block';
    if (placeholder) placeholder.style.display = 'none';
  } else {
    if (previewBox) previewBox.style.display = 'none';
    if (placeholder) placeholder.style.display = 'block';
  }

  // Tampilkan preview Foto Tambahan yang sudah ada
  const extraContainer = document.getElementById('extraPhotosPreviewContainer');
  if (extraContainer) {
    extraContainer.innerHTML = '';
    const existExtras = Array.isArray(p.extraPhotos) ? p.extraPhotos : (p.extraPhotos ? p.extraPhotos.split(',') : []);
    existExtras.forEach((url, idx) => {
      const cleanUrl = url.trim();
      if (cleanUrl) {
        extraContainer.innerHTML += `
          <div class="extra-thumb-box" id="existExtra_${idx}">
            <img src="${escapeHtml(cleanUrl)}" alt="Foto ${idx + 1}">
          </div>
        `;
      }
    });
  }

  document.getElementById('productFormModal').style.display = 'flex';
}

/**
 * Handler saat file Foto Utama dipilih dari Kamera atau Galeri HP
 */
async function handleMainPhotoSelected(event) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    showAdminToast('Mengoptimasi foto utama...');
    const compressed = await compressImage(file, 1200, 1200, 0.82);
    AdminState.selectedMainPhotoFile = compressed;

    // Tampilkan di preview
    const previewBox = document.getElementById('mainPhotoPreviewBox');
    const previewImg = document.getElementById('mainPhotoPreviewImg');
    const placeholder = document.getElementById('mainPhotoPlaceholder');

    if (previewImg) previewImg.src = compressed.base64;
    if (previewBox) previewBox.style.display = 'block';
    if (placeholder) placeholder.style.display = 'none';
    showAdminToast('Foto utama siap diunggah!');
  } catch (err) {
    console.error('Compress main photo error:', err);
    showAdminToast('Gagal memproses foto utama.', 'error');
  }
}

/**
 * Handler saat file Foto Tambahan dipilih
 */
async function handleExtraPhotosSelected(event) {
  const files = Array.from(event.target.files);
  if (!files || files.length === 0) return;

  try {
    showAdminToast(`Mengoptimasi ${files.length} foto tambahan...`);
    for (let f of files) {
      const compressed = await compressImage(f, 1200, 1200, 0.82);
      AdminState.selectedExtraPhotoFiles.push(compressed);
    }
    renderExtraPhotosPreviews();
    showAdminToast('Foto tambahan siap diunggah!');
  } catch (err) {
    console.error('Compress extra photo error:', err);
    showAdminToast('Gagal memproses foto tambahan.', 'error');
  }
}

function renderExtraPhotosPreviews() {
  const container = document.getElementById('extraPhotosPreviewContainer');
  if (!container) return;

  container.innerHTML = AdminState.selectedExtraPhotoFiles.map((item, idx) => `
    <div class="extra-thumb-box">
      <img src="${item.base64}" alt="Thumb ${idx + 1}">
      <button type="button" class="extra-thumb-del" onclick="removeExtraPhoto(${idx})">&times;</button>
    </div>
  `).join('');
}

function removeExtraPhoto(idx) {
  AdminState.selectedExtraPhotoFiles.splice(idx, 1);
  renderExtraPhotosPreviews();
}

function toggleManualUrl(wrapId) {
  const el = document.getElementById(wrapId);
  if (el) {
    el.style.display = (el.style.display === 'none' || el.style.display === '') ? 'block' : 'none';
  }
}

/**
 * Kompresi gambar di browser dengan HTML5 Canvas (Ukuran 5-10MB jadi ~200-300KB)
 */
function compressImage(file, maxWidth = 1200, maxHeight = 1200, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target.result;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
        resolve({
          base64: compressedBase64,
          mime: 'image/jpeg',
          name: file.name
        });
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

/**
 * Mengunggah gambar base64 ke Cloud Image Hosting (Permanen, Cepat, Zero-Spreadsheet)
 * Menggunakan Vercel Serverless /api/upload dengan fallback ke FreeImage API
 */
async function uploadImageToCloud(base64Data) {
  if (!base64Data) return null;

  // 1. Prioritas Utama: Vercel Serverless Function /api/upload
  try {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: base64Data })
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && data.url) {
        return data.url;
      }
    }
  } catch (err) {
    console.warn('Vercel api/upload fetch error, trying direct fallback...', err);
  }

  // 2. Fallback: Direct upload ke freeimage.host
  try {
    let cleanBase64 = base64Data;
    if (cleanBase64.includes(',')) {
      cleanBase64 = cleanBase64.split(',')[1];
    }
    const formData = new URLSearchParams();
    formData.append('key', '6d207e02198a847aa98d0a2a901485a5');
    formData.append('source', cleanBase64);
    formData.append('format', 'json');

    const res2 = await fetch('https://freeimage.host/api/1/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString()
    });
    if (res2.ok) {
      const data2 = await res2.json();
      if (data2 && data2.image && data2.image.url) {
        return data2.image.url;
      }
    }
  } catch (err2) {
    console.error('Direct fallback cloud upload error:', err2);
  }

  return null;
}

async function handleSaveProduct(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSaveProduct');
  btn.disabled = true;

  const isEdit = !!AdminState.currentEditingProduct;
  const prodId = document.getElementById('prodIdField').value;

  const dataPayload = {
    name: document.getElementById('prodName').value.trim(),
    category: document.getElementById('prodCategory').value,
    size: document.getElementById('prodSize').value.trim(),
    chestWidth: Number(document.getElementById('prodChestWidth').value) || 0,
    length: Number(document.getElementById('prodLength').value) || 0,
    condition: document.getElementById('prodCondition').value,
    defectNotes: document.getElementById('prodDefectNotes').value.trim() || '-',
    modalPrice: Number(document.getElementById('prodModalPrice').value) || 0,
    sellPrice: Number(document.getElementById('prodSellPrice').value) || 0,
    mainPhoto: document.getElementById('prodMainPhoto').value.trim(),
    extraPhotos: document.getElementById('prodExtraPhotos').value.trim(),
    description: document.getElementById('prodDescription').value.trim()
  };

  // 1. Upload Foto Utama ke Cloud jika ada file baru dipilih
  if (AdminState.selectedMainPhotoFile) {
    btn.textContent = 'Mengunggah Foto Utama...';
    showAdminToast('Mengunggah foto utama ke cloud...');
    const uploadedUrl = await uploadImageToCloud(AdminState.selectedMainPhotoFile.base64);
    if (uploadedUrl) {
      dataPayload.mainPhoto = uploadedUrl;
    } else {
      showAdminToast('Gagal mengunggah foto utama. Periksa koneksi internet Anda.', 'error');
      btn.disabled = false;
      btn.textContent = 'Simpan Barang';
      return;
    }
  }

  // 2. Upload Foto Tambahan ke Cloud jika ada file baru dipilih
  if (AdminState.selectedExtraPhotoFiles.length > 0) {
    btn.textContent = 'Mengunggah Foto Tambahan...';
    const extraUrls = [];
    for (let i = 0; i < AdminState.selectedExtraPhotoFiles.length; i++) {
      showAdminToast(`Mengunggah foto tambahan (${i + 1}/${AdminState.selectedExtraPhotoFiles.length})...`);
      const url = await uploadImageToCloud(AdminState.selectedExtraPhotoFiles[i].base64);
      if (url) extraUrls.push(url);
    }
    if (extraUrls.length > 0) {
      const existingExtras = dataPayload.extraPhotos ? dataPayload.extraPhotos.split(',').map(s => s.trim()).filter(Boolean) : [];
      dataPayload.extraPhotos = existingExtras.concat(extraUrls).join(',');
    }
  }

  btn.textContent = 'Menyimpan Barang...';

  const payload = {
    pin: AdminState.pin,
    action: isEdit ? 'updateProduct' : 'addProduct',
    id: prodId,
    data: dataPayload
  };

  try {
    const res = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (result.success) {
      showAdminToast(result.message || 'Barang & Foto berhasil disimpan!');
      closeAdminModal('productFormModal');
      loadAdminDashboard();
    } else {
      showAdminToast(result.message || 'Gagal menyimpan barang.', 'error');
    }
  } catch (err) {
    console.error('Save product error:', err);
    showAdminToast('Terjadi kesalahan koneksi saat menyimpan barang.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Barang';
  }
}

/**
 * 5. 1-Click Update Status Produk
 */
async function quickUpdateStatus(productId, newStatus) {
  const payload = {
    pin: AdminState.pin,
    action: 'updateStatus',
    id: productId,
    newStatus: newStatus
  };

  try {
    showAdminToast(`Mengubah status ${productId} menjadi ${newStatus}...`);
    const res = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (result.success) {
      showAdminToast(`Status berhasil diubah: ${newStatus}`);
      loadAdminDashboard();
    } else {
      showAdminToast(result.message || 'Gagal mengubah status', 'error');
    }
  } catch (err) {
    showAdminToast('Error koneksi saat update status.', 'error');
  }
}

/**
 * Modal Khusus Konfirmasi Barang Terjual (Catat Pembeli & Laba)
 */
function openSoldModal(productId) {
  const p = AdminState.dashboardData.products.find(item => item.id === productId);
  if (!p) return;

  document.getElementById('soldProdId').value = productId;
  document.getElementById('soldProdTitle').textContent = `${p.name} (Rp ${formatNumber(p.sellPrice)})`;

  // Isi default jika sebelumnya dibooking oleh customer
  let defName = '';
  let defPhone = '';
  if (p.bookedBy && p.bookedBy.indexOf('(') !== -1) {
    defName = p.bookedBy.split('(')[0].trim();
    defPhone = p.bookedBy.split('(')[1].replace(')', '').trim();
  }

  document.getElementById('soldBuyerName').value = defName;
  document.getElementById('soldBuyerPhone').value = defPhone;
  document.getElementById('soldBuyerAddress').value = '';

  document.getElementById('soldConfirmModal').style.display = 'flex';
}

async function handleConfirmSold(e) {
  e.preventDefault();
  const productId = document.getElementById('soldProdId').value;
  const buyerName = document.getElementById('soldBuyerName').value.trim() || 'Customer';
  const buyerPhone = document.getElementById('soldBuyerPhone').value.trim() || '-';
  const buyerAddress = document.getElementById('soldBuyerAddress').value.trim() || 'WhatsApp';

  const btn = document.getElementById('btnSubmitSold');
  btn.disabled = true;
  btn.textContent = 'Mencatat Transaksi...';

  const payload = {
    pin: AdminState.pin,
    action: 'updateStatus',
    id: productId,
    newStatus: 'Terjual',
    buyerName: buyerName,
    buyerPhone: buyerPhone,
    buyerAddress: buyerAddress
  };

  try {
    const res = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (result.success) {
      showAdminToast(`Barang ${productId} berhasil dicatat TERJUAL & laba dibukukan!`);
      closeAdminModal('soldConfirmModal');
      loadAdminDashboard();
    } else {
      showAdminToast(result.message || 'Gagal memproses penjualan.', 'error');
    }
  } catch (err) {
    showAdminToast('Error saat mencatat penjualan.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Catat Terjual & Bukukan Laba';
  }
}

/**
 * Hapus Produk
 */
async function confirmDeleteProduct(productId) {
  if (!confirm(`Apakah Anda yakin ingin menghapus produk [${productId}] secara permanen?`)) {
    return;
  }

  const payload = {
    pin: AdminState.pin,
    action: 'deleteProduct',
    id: productId
  };

  try {
    const res = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (result.success) {
      showAdminToast(`Produk ${productId} berhasil dihapus.`);
      loadAdminDashboard();
    } else {
      showAdminToast(result.message || 'Gagal menghapus produk.', 'error');
    }
  } catch (err) {
    showAdminToast('Error saat menghapus produk.', 'error');
  }
}

/**
 * 6. Simpan Pengaturan Toko & Ganti PIN
 */
async function handleSaveSettings(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSaveSettings');
  btn.disabled = true;
  btn.textContent = 'Menyimpan...';

  const settingsObj = {
    NAMA_TOKO: document.getElementById('setStoreName').value.trim(),
    NO_WHATSAPP: document.getElementById('setWaNumber').value.trim(),
    JAM_OPERASIONAL: document.getElementById('setOperatingHours').value.trim(),
    JADWAL_DROP_BERIKUTNYA: document.getElementById('setNextDrop').value.trim(),
    INFO_DROP_BANNER: document.getElementById('setDropBanner').value.trim()
  };

  const newPin = document.getElementById('setNewPin').value.trim();
  if (newPin) {
    if (newPin.length < 4) {
      showAdminToast('PIN baru minimal 4 angka!', 'error');
      btn.disabled = false;
      return;
    }
    settingsObj.PIN_ADMIN = newPin;
  }

  const payload = {
    pin: AdminState.pin,
    action: 'updateSettings',
    settings: settingsObj
  };

  try {
    const res = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (result.success) {
      if (newPin) {
        AdminState.pin = newPin;
        sessionStorage.setItem('thetrifting_pin', newPin);
        document.getElementById('setNewPin').value = '';
      }
      showAdminToast('Pengaturan toko berhasil disimpan!');
      loadAdminDashboard();
    } else {
      showAdminToast(result.message || 'Gagal menyimpan pengaturan.', 'error');
    }
  } catch (err) {
    showAdminToast('Error koneksi ke server.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Pengaturan';
  }
}

/**
 * 7. Ekspor Data ke Format CSV
 */
function exportToCsv(type) {
  if (!AdminState.dashboardData) {
    showAdminToast('Data belum siap untuk diekspor.', 'error');
    return;
  }

  let rows = [];
  let filename = '';

  if (type === 'transaksi') {
    filename = `Laporan_Transaksi_TheTRifting_${new Date().toISOString().slice(0, 10)}.csv`;
    rows.push(['ID Transaksi', 'Tanggal', 'ID Produk', 'Nama Produk', 'Harga Modal', 'Harga Jual', 'Laba Bersih', 'Pembeli', 'WhatsApp', 'Kota Alamat', 'Durasi Jam Terjual']);
    (AdminState.dashboardData.transactions || []).forEach(t => {
      rows.push([t.id, t.date, t.productId, `"${t.productName.replace(/"/g, '""')}"`, t.modalPrice, t.sellPrice, t.profit, `"${t.customerName}"`, t.whatsapp, `"${t.city}"`, t.durationHours]);
    });
  } else {
    filename = `Master_Stok_TheTRifting_${new Date().toISOString().slice(0, 10)}.csv`;
    rows.push(['ID Produk', 'Nama Produk', 'Kategori', 'Ukuran', 'LD', 'Panjang', 'Kondisi', 'Minus', 'Modal', 'Jual', 'Status', 'Tanggal Masuk', 'Booking Oleh']);
    (AdminState.dashboardData.products || []).forEach(p => {
      rows.push([p.id, `"${p.name.replace(/"/g, '""')}"`, p.category, `"${p.size}"`, p.chestWidth, p.length, p.condition, `"${p.defectNotes}"`, p.modalPrice, p.sellPrice, p.status, p.createdAt, `"${p.bookedBy}"`]);
    });
  }

  const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + rows.map(e => e.join(',')).join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  showAdminToast(`File CSV ${filename} berhasil diunduh!`);
}

/**
 * 8. Setup Tab & Listeners
 */
function setupAdminListeners() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const targetId = btn.getAttribute('data-tab');
      const pane = document.getElementById(targetId);
      if (pane) pane.classList.add('active');
    });
  });

  const searchInput = document.getElementById('adminProdSearch');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase();
      const filtered = (AdminState.dashboardData?.products || []).filter(p => 
        p.name.toLowerCase().includes(q) || 
        p.id.toLowerCase().includes(q) || 
        p.category.toLowerCase().includes(q)
      );
      renderProductsTable(filtered);
    });
  }
}

function closeAdminModal(id) {
  const m = document.getElementById(id);
  if (m) m.style.display = 'none';
}

function showAdminToast(msg, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'error' : ''}`;
  toast.textContent = msg;
  toast.style.position = 'fixed';
  toast.style.bottom = '20px';
  toast.style.right = '20px';
  toast.style.zIndex = '9999';
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function formatNumber(n) {
  return new Intl.NumberFormat('id-ID').format(n || 0);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
