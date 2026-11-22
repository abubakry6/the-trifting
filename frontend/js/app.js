/**
 * ============================================================================
 * [The TRifting] - app.js
 * Logika Antarmuka Pembeli (Buyer Experience)
 * Arsitektur: ZettBOT by Zettbos
 * ============================================================================
 * Fitur:
 * 1. Client-Side In-Memory Caching (Data di-load sekali, filter seketika).
 * 2. Filter Multidimensi: Kategori, Ukuran, Kondisi, Harga, & Pencarian Teks.
 * 3. Galeri Foto & Modal Detail Ukuran Presisi (Lebar Dada, Panjang, Minus).
 * 4. Keranjang Belanja Khusus Thrift (1-of-1: 1 barang = 1 pcs).
 * 5. Countdown Timer Jadwal Drop Baru.
 * 6. Checkout WhatsApp Otomatis dengan Verifikasi & Hold Lock ke Server.
 * ============================================================================
 */

// State Aplikasi Pembeli
const AppState = {
  products: [],
  filteredProducts: [],
  settings: {},
  cart: [],
  currentModalProduct: null,
  activeCategory: 'ALL',
  searchQuery: '',
  filterSize: 'ALL',
  filterCondition: 'ALL',
  filterSort: 'newest',
  isLoading: false
};

// Inisialisasi saat DOM siap
document.addEventListener('DOMContentLoaded', () => {
  initCart();
  setupEventListeners();
  loadKatalogData();
});

/**
 * 1. Mengambil data katalog dari Google Apps Script Web App
 */
async function loadKatalogData() {
  AppState.isLoading = true;
  renderProductGridLoading();

  try {
    const url = `${CONFIG.API_URL}?action=getKatalog&t=${Date.now()}`;
    const response = await fetch(url);
    const data = await response.json();

    if (data.success) {
      AppState.products = data.products || [];
      AppState.settings = data.settings || {};
      
      // Update UI Pengaturan Toko
      applyStoreSettings(data.settings);
      
      // Terapkan filter awal
      applyFilters();
    } else {
      showToast('Gagal memuat katalog: ' + (data.message || 'Error server'), 'error');
      renderProductGridEmpty('Gagal memuat data. Silakan klik tombol Segarkan di bawah.');
    }
  } catch (error) {
    console.error('Fetch error:', error);
    // Tampilkan notifikasi ramah pemula jika API belum diganti atau offline
    renderFallbackData();
  } finally {
    AppState.isLoading = false;
  }
}

/**
 * Menerapkan data Pengaturan Toko ke Banner & Drop Timer
 */
function applyStoreSettings(settings) {
  if (!settings) return;

  // Nama Toko di Title & Logo
  if (settings.storeName) {
    document.querySelectorAll('.store-name-text').forEach(el => el.textContent = settings.storeName);
  }

  // Info Banner Drop
  const bannerEl = document.getElementById('dropBannerText');
  if (bannerEl && settings.bannerInfo) {
    bannerEl.textContent = settings.bannerInfo;
  }

  // Inisialisasi Countdown Timer Next Drop
  if (settings.nextDrop) {
    startDropCountdown(settings.nextDrop);
  }
}

/**
 * Countdown Timer Dinamis menuju Jadwal Drop Berikutnya
 */
function startDropCountdown(targetDateStr) {
  const countdownEl = document.getElementById('dropCountdownTimer');
  if (!countdownEl) return;

  function update() {
    const target = new Date(targetDateStr).getTime();
    const now = new Date().getTime();
    const diff = target - now;

    if (isNaN(target) || diff <= 0) {
      countdownEl.innerHTML = '<span style="color:#ccff00;">LIVE NOW! 🔥</span>';
      return;
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    const pad = n => (n < 10 ? '0' + n : n);
    countdownEl.textContent = `${days}h ${pad(hours)}j ${pad(minutes)}m ${pad(seconds)}d`;
  }

  update();
  setInterval(update, 1000);
}

/**
 * 2. Logika Filter Client-Side In-Memory (Cepat & Tanpa Loading Ulang)
 */
function applyFilters() {
  let list = [...AppState.products];

  // A. Filter Kategori
  if (AppState.activeCategory !== 'ALL') {
    list = list.filter(p => p.category.toLowerCase() === AppState.activeCategory.toLowerCase());
  }

  // B. Filter Ukuran
  if (AppState.filterSize !== 'ALL') {
    list = list.filter(p => {
      const s = (p.size || '').toUpperCase();
      return s.includes(AppState.filterSize.toUpperCase());
    });
  }

  // C. Filter Kondisi
  if (AppState.filterCondition !== 'ALL') {
    list = list.filter(p => (p.condition || '').toLowerCase() === AppState.filterCondition.toLowerCase());
  }

  // D. Filter Pencarian Teks (Kata Kunci)
  if (AppState.searchQuery.trim() !== '') {
    const q = AppState.searchQuery.toLowerCase();
    list = list.filter(p => 
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (p.category && p.category.toLowerCase().includes(q)) ||
      (p.size && p.size.toLowerCase().includes(q))
    );
  }

  // E. Pengurutan (Sorting)
  if (AppState.filterSort === 'cheapest') {
    list.sort((a, b) => a.price - b.price);
  } else if (AppState.filterSort === 'priciest') {
    list.sort((a, b) => b.price - a.price);
  } else {
    // Newest: produk dengan id/tanggal lebih baru di atas
    list.sort((a, b) => b.id.localeCompare(a.id));
  }

  AppState.filteredProducts = list;
  renderProductGrid(list);

  // Update total produk yang ditemukan
  const countEl = document.getElementById('catalogCountText');
  if (countEl) {
    countEl.textContent = `Menampilkan ${list.length} barang`;
  }
}

/**
 * 3. Render Grid Produk ke Layar
 */
function renderProductGrid(products) {
  const container = document.getElementById('productGrid');
  if (!container) return;

  if (products.length === 0) {
    renderProductGridEmpty('Tidak ada barang thrift yang cocok dengan filter Anda.');
    return;
  }

  container.innerHTML = products.map(p => {
    const isSold = (p.status === 'Terjual');
    const isBooked = (p.status === 'Dibooking');
    const isAvailable = (p.status === 'Tersedia');

    // Badge Kondisi
    let conditionClass = 'good';
    if (p.condition === 'Like New') conditionClass = 'like-new';
    if (p.condition === 'Ada Minus') conditionClass = 'ada-minus';

    // Badge Overlay Status
    let overlayHtml = '';
    if (isSold) {
      overlayHtml = `<div class="badge-sold-overlay"><div class="badge-sold-stamp">SOLD OUT</div></div>`;
    } else if (isBooked) {
      overlayHtml = `<div class="badge-sold-overlay"><div class="badge-booked-stamp">RESERVED</div></div>`;
    }

    return `
      <div class="product-card" onclick="openProductDetail('${p.id}')">
        <div class="card-media">
          <img class="card-img" src="${escapeHtml(p.mainPhoto || 'https://via.placeholder.com/400x460/14161f/666?text=The+TRifting')}" alt="${escapeHtml(p.name)}" loading="lazy" onerror="this.src='https://via.placeholder.com/400x460/14161f/666?text=Foto+Thrift'">
          <span class="badge-condition ${conditionClass}">${escapeHtml(p.condition)}</span>
          <span class="badge-size">${escapeHtml(p.size.split('(')[0].trim() || 'Free')}</span>
          ${overlayHtml}
        </div>
        <div class="card-body">
          <span class="card-cat">${escapeHtml(p.category)}</span>
          <h3 class="card-title">${escapeHtml(p.name)}</h3>
          <div class="card-price-row">
            <span class="card-price">Rp ${formatRupiah(p.price)}</span>
            <button class="card-btn-add" onclick="event.stopPropagation(); handleQuickAddToCart('${p.id}')" title="Tambah ke Keranjang" ${!isAvailable ? 'disabled' : ''}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderProductGridLoading() {
  const container = document.getElementById('productGrid');
  if (!container) return;

  container.innerHTML = Array(6).fill(0).map(() => `
    <div class="product-card" style="pointer-events:none;">
      <div class="card-media skeleton"></div>
      <div class="card-body">
        <div class="skeleton" style="height: 12px; width: 40%; margin-bottom: 8px;"></div>
        <div class="skeleton" style="height: 16px; width: 85%; margin-bottom: 12px;"></div>
        <div class="skeleton" style="height: 20px; width: 50%;"></div>
      </div>
    </div>
  `).join('');
}

function renderProductGridEmpty(message) {
  const container = document.getElementById('productGrid');
  if (!container) return;
  container.innerHTML = `
    <div style="grid-column: 1 / -1; text-align: center; padding: 48px 16px; background: #13151c; border-radius: 8px; border: 1px dashed #272a38;">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#6b7280" stroke-width="1.5" style="margin-bottom: 12px;"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
      <p style="color: #9ca3af; font-size: 0.95rem; margin-bottom: 14px;">${escapeHtml(message)}</p>
      <button class="cat-pill active" onclick="resetFilters()">Reset Filter</button>
    </div>
  `;
}

/**
 * 4. Modal Detail Produk & Galeri Foto
 */
function openProductDetail(productId) {
  const p = AppState.products.find(item => item.id === productId);
  if (!p) return;

  AppState.currentModalProduct = p;

  const modal = document.getElementById('productDetailModal');
  const mainImg = document.getElementById('modalMainImg');
  const thumbsContainer = document.getElementById('modalThumbs');
  const badgesContainer = document.getElementById('modalBadges');
  const titleEl = document.getElementById('modalTitle');
  const priceEl = document.getElementById('modalPrice');
  const sizeTableBody = document.getElementById('modalSizeTableBody');
  const defectBox = document.getElementById('modalDefectBox');
  const defectText = document.getElementById('modalDefectText');
  const descEl = document.getElementById('modalDesc');
  const btnAction = document.getElementById('modalBtnAction');

  // Foto Utama
  const allPhotos = [p.mainPhoto, ...(p.extraPhotos || [])].filter(Boolean);
  mainImg.src = allPhotos[0] || 'https://via.placeholder.com/600x400/12141a/666?text=No+Photo';

  // Thumbnail Foto Tambahan
  if (allPhotos.length > 1) {
    thumbsContainer.style.display = 'flex';
    thumbsContainer.innerHTML = allPhotos.map((url, idx) => `
      <div class="thumb-item ${idx === 0 ? 'active' : ''}" onclick="switchModalPhoto('${escapeHtml(url)}', this)">
        <img src="${escapeHtml(url)}" alt="Thumb ${idx + 1}">
      </div>
    `).join('');
  } else {
    thumbsContainer.style.display = 'none';
  }

  // Badges
  badgesContainer.innerHTML = `
    <span class="badge-condition ${p.condition === 'Like New' ? 'like-new' : p.condition === 'Ada Minus' ? 'ada-minus' : 'good'}">${escapeHtml(p.condition)}</span>
    <span class="badge-size" style="position:static;">${escapeHtml(p.category)}</span>
  `;

  // Info Utama
  titleEl.textContent = p.name;
  priceEl.textContent = `Rp ${formatRupiah(p.price)}`;

  // Tabel Ukuran Detail
  sizeTableBody.innerHTML = `
    <tr><th>Tag Ukuran</th><td>${escapeHtml(p.size || '-')}</td></tr>
    <tr><th>Lebar Dada (LD)</th><td>${p.chestWidth ? p.chestWidth + ' cm' : '-'}</td></tr>
    <tr><th>Panjang (P)</th><td>${p.length ? p.length + ' cm' : '-'}</td></tr>
  `;

  // Catatan Minus
  if (p.defectNotes && p.defectNotes !== '-' && p.defectNotes.trim() !== '') {
    defectBox.style.display = 'block';
    defectText.textContent = p.defectNotes;
  } else {
    defectBox.style.display = 'none';
  }

  // Deskripsi
  descEl.textContent = p.description || 'Tidak ada deskripsi tambahan.';

  // Tombol Aksi Beli
  if (p.status === 'Terjual') {
    btnAction.disabled = true;
    btnAction.innerHTML = 'BARANG TELAH TERJUAL (SOLD)';
  } else if (p.status === 'Dibooking') {
    btnAction.disabled = true;
    btnAction.innerHTML = 'SEDANG DIBOOKING PEMBELI LAIN';
  } else {
    btnAction.disabled = false;
    btnAction.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
      TAMBAH KE KERANJANG
    `;
    btnAction.onclick = () => {
      addToCart(p);
      closeModal('productDetailModal');
    };
  }

  openModal('productDetailModal');
}

function switchModalPhoto(url, thumbEl) {
  document.getElementById('modalMainImg').src = url;
  document.querySelectorAll('#modalThumbs .thumb-item').forEach(el => el.classList.remove('active'));
  if (thumbEl) thumbEl.classList.add('active');
}

/**
 * 5. Pengelolaan Keranjang Belanja Khusus Thrift (1-of-1)
 */
function initCart() {
  try {
    const saved = localStorage.getItem('thetrifting_cart');
    AppState.cart = saved ? JSON.parse(saved) : [];
  } catch (e) {
    AppState.cart = [];
  }
  updateCartBadge();
}

function saveCart() {
  localStorage.setItem('thetrifting_cart', JSON.stringify(AppState.cart));
  updateCartBadge();
}

function updateCartBadge() {
  const badge = document.getElementById('headerCartCount');
  if (badge) {
    badge.textContent = AppState.cart.length;
    badge.style.display = AppState.cart.length > 0 ? 'flex' : 'none';
  }
}

function handleQuickAddToCart(productId) {
  const p = AppState.products.find(item => item.id === productId);
  if (p) addToCart(p);
}

function addToCart(product) {
  if (product.status !== 'Tersedia') {
    showToast('Maaf, barang ini sudah tidak tersedia.', 'error');
    return;
  }

  // Cek apakah barang sudah ada di keranjang (karena 1-of-1)
  const existing = AppState.cart.find(item => item.id === product.id);
  if (existing) {
    showToast('Barang ini sudah ada di keranjang Anda!');
    openCartModal();
    return;
  }

  AppState.cart.push({
    id: product.id,
    name: product.name,
    price: product.price,
    size: product.size,
    photo: product.mainPhoto
  });

  saveCart();
  showToast('Ditambahkan ke keranjang!');
}

function removeFromCart(productId) {
  AppState.cart = AppState.cart.filter(item => item.id !== productId);
  saveCart();
  renderCartDrawer();
}

function openCartModal() {
  renderCartDrawer();
  openModal('cartModal');
}

function renderCartDrawer() {
  const listContainer = document.getElementById('cartItemsList');
  const totalPriceEl = document.getElementById('cartTotalPrice');
  const checkoutBtn = document.getElementById('btnSubmitOrder');

  if (AppState.cart.length === 0) {
    listContainer.innerHTML = `
      <div style="text-align: center; padding: 32px 16px; color: #9ca3af;">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#4b5563" stroke-width="1.5" style="margin-bottom: 8px;"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
        <p>Keranjang belanja masih kosong.</p>
      </div>
    `;
    totalPriceEl.textContent = 'Rp 0';
    if (checkoutBtn) checkoutBtn.disabled = true;
    return;
  }

  let total = 0;
  listContainer.innerHTML = AppState.cart.map(item => {
    total += item.price;
    return `
      <div class="cart-item">
        <img class="cart-item-img" src="${escapeHtml(item.photo || 'https://via.placeholder.com/100x100/12141a/666?text=Foto')}" alt="${escapeHtml(item.name)}">
        <div class="cart-item-info">
          <div class="cart-item-name">${escapeHtml(item.name)}</div>
          <div class="cart-item-meta">${escapeHtml(item.size)} (1 pcs)</div>
          <div class="cart-item-price">Rp ${formatRupiah(item.price)}</div>
        </div>
        <button class="cart-item-del" onclick="removeFromCart('${item.id}')" title="Hapus">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>
    `;
  }).join('');

  totalPriceEl.textContent = `Rp ${formatRupiah(total)}`;
  if (checkoutBtn) checkoutBtn.disabled = false;
}

/**
 * 6. Checkout via WhatsApp dengan Server Hold Lock
 */
async function handleCheckoutWhatsApp() {
  const nameInput = document.getElementById('checkoutBuyerName');
  const phoneInput = document.getElementById('checkoutBuyerPhone');
  const addressInput = document.getElementById('checkoutBuyerAddress');
  const checkoutBtn = document.getElementById('btnSubmitOrder');

  const name = nameInput.value.trim();
  const phone = phoneInput.value.trim();
  const address = addressInput.value.trim();

  // Validasi Form
  if (!name) {
    showToast('Nama lengkap wajib diisi!', 'error');
    nameInput.focus();
    return;
  }
  if (!phone || phone.length < 9) {
    showToast('Nomor WhatsApp yang valid wajib diisi!', 'error');
    phoneInput.focus();
    return;
  }
  if (!address || address.length < 10) {
    showToast('Alamat lengkap pengiriman wajib diisi!', 'error');
    addressInput.focus();
    return;
  }
  if (AppState.cart.length === 0) {
    showToast('Keranjang Anda kosong.', 'error');
    return;
  }

  // Tampilkan indikator loading di tombol
  checkoutBtn.disabled = true;
  checkoutBtn.innerHTML = 'Memeriksa Ketersediaan...';

  try {
    const itemIds = AppState.cart.map(item => item.id);

    // Request ke Apps Script via POST text/plain untuk bypass CORS & jalankan LockService
    const payload = {
      action: 'checkoutHold',
      items: itemIds,
      customer: {
        name: name,
        phone: phone,
        address: address
      }
    };

    const res = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });

    const result = await res.json();

    if (!result.success) {
      showToast(result.message || 'Gagal melakukan pemesanan.', 'error');
      // Muat ulang katalog terbaru
      loadKatalogData();
      return;
    }

    // Jika sukses di-hold oleh server, susun pesan WhatsApp
    let total = 0;
    const itemsListText = AppState.cart.map((item, index) => {
      total += item.price;
      return `${index + 1}. ${item.name} (${item.size}) - Rp ${formatRupiah(item.price)}`;
    }).join('\n');

    const waGreeting = AppState.settings.waGreeting || 'Halo The TRifting, saya mau order barang thrift berikut:';
    const waText = 
`${waGreeting}

📦 DAFTAR BARANG:
${itemsListText}

💰 TOTAL PESANAN: Rp ${formatRupiah(total)} (belum ongkir)

👤 DATA PENGIRIMAN:
- Nama: ${name}
- No. WhatsApp: ${phone}
- Alamat Lengkap: ${address}

Apakah barang ini masih aman? Mohon info total transfer dan nomor rekeningnya. Terima kasih!`;

    // Kosongkan keranjang belanja
    AppState.cart = [];
    saveCart();
    closeModal('cartModal');

    // Buka WhatsApp Web / App
    let targetPhone = AppState.settings.waNumber || CONFIG.DEFAULT_WA;
    // Format ke internasional (hilangkan + atau 0 depan)
    targetPhone = targetPhone.replace(/[^0-9]/g, '');
    if (targetPhone.startsWith('0')) {
      targetPhone = '62' + targetPhone.substring(1);
    }

    const waUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(waText)}`;
    window.open(waUrl, '_blank');

    showToast('Pesanan berhasil dibuat! Membuka WhatsApp...');
    
    // Perbarui katalog lokal
    loadKatalogData();

  } catch (err) {
    console.error('Checkout error:', err);
    showToast('Terjadi kendala koneksi ke server.', 'error');
  } finally {
    checkoutBtn.disabled = false;
    checkoutBtn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
      PESAN SEKARANG VIA WHATSAPP
    `;
  }
}

/**
 * 7. Event Listeners & Kontrol Interaksi
 */
function setupEventListeners() {
  // Input Pencarian
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      AppState.searchQuery = e.target.value;
      applyFilters();
    });
  }

  // Dropdown Sort
  const sortSelect = document.getElementById('sortSelect');
  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      AppState.filterSort = e.target.value;
      applyFilters();
    });
  }

  // Filter Ukuran
  const sizeSelect = document.getElementById('filterSizeSelect');
  if (sizeSelect) {
    sizeSelect.addEventListener('change', (e) => {
      AppState.filterSize = e.target.value;
      applyFilters();
    });
  }

  // Filter Kondisi
  const condSelect = document.getElementById('filterCondSelect');
  if (condSelect) {
    condSelect.addEventListener('change', (e) => {
      AppState.filterCondition = e.target.value;
      applyFilters();
    });
  }

  // Tombol Kategori
  document.querySelectorAll('.cat-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.cat-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      AppState.activeCategory = btn.getAttribute('data-cat') || 'ALL';
      applyFilters();
    });
  });

  // Tutup Modal jika klik di area latar belakang hitam
  document.querySelectorAll('.modal-backdrop').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.remove('active');
      }
    });
  });
}

function resetFilters() {
  AppState.activeCategory = 'ALL';
  AppState.searchQuery = '';
  AppState.filterSize = 'ALL';
  AppState.filterCondition = 'ALL';
  AppState.filterSort = 'newest';

  const sInput = document.getElementById('searchInput');
  if (sInput) sInput.value = '';
  const sSelect = document.getElementById('sortSelect');
  if (sSelect) sSelect.value = 'newest';
  const sizeSelect = document.getElementById('filterSizeSelect');
  if (sizeSelect) sizeSelect.value = 'ALL';
  const condSelect = document.getElementById('filterCondSelect');
  if (condSelect) condSelect.value = 'ALL';

  document.querySelectorAll('.cat-pill').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-cat') === 'ALL');
  });

  applyFilters();
}

/**
 * 8. Utilitas UI: Modal, Toast & Format
 */
function openModal(modalId) {
  const m = document.getElementById(modalId);
  if (m) m.classList.add('active');
}

function closeModal(modalId) {
  const m = document.getElementById(modalId);
  if (m) m.classList.remove('active');
}

function showToast(message, type = 'info') {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'error' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3500);
}

function formatRupiah(num) {
  return new Intl.NumberFormat('id-ID').format(num || 0);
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

/**
 * Data Fallback Awal (Menjaga UI tetap tampil memukau saat URL API belum dipasang)
 */
function renderFallbackData() {
  AppState.products = [
    {
      id: 'TRF-DEMO-001',
      name: 'Vintage Carhartt Detroit Jacket',
      category: 'Jackets',
      size: 'L (Tag L, Fit L/XL)',
      chestWidth: 58,
      length: 68,
      condition: 'Like New',
      defectNotes: 'Pudar tipis di kerah lipatan, resleting original mulus',
      price: 520000,
      mainPhoto: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&auto=format&fit=crop&q=80',
      description: 'Original 90s vintage workwear canvas tebal.',
      status: 'Tersedia'
    },
    {
      id: 'TRF-DEMO-002',
      name: 'Stussy 8-Ball Washed Heavyweight Hoodie',
      category: 'Hoodies',
      size: 'XL (Fit Relaxed)',
      chestWidth: 62,
      length: 72,
      condition: 'Good',
      defectNotes: 'Ada pudar tipis dekat saku kanguru',
      price: 380000,
      mainPhoto: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=800&auto=format&fit=crop&q=80',
      description: 'Streetwear grail legendaris gramasi 450 gsm.',
      status: 'Tersedia'
    },
    {
      id: 'TRF-DEMO-003',
      name: 'Nirvana In Utero 1993 Re-Print Tee',
      category: 'T-Shirts',
      size: 'M (Boxy Cut)',
      chestWidth: 54,
      length: 66,
      condition: 'Like New',
      defectNotes: '-',
      price: 275000,
      mainPhoto: 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=800&auto=format&fit=crop&q=80',
      description: 'Single stitch vintage wash charcoal.',
      status: 'Dibooking'
    },
    {
      id: 'TRF-DEMO-004',
      name: 'Vintage Dickies Double Knee Pants',
      category: 'Pants',
      size: '32 (Pinggang 84 cm)',
      chestWidth: 42,
      length: 102,
      condition: 'Ada Minus',
      defectNotes: 'Sobek 0.5 cm di saku samping',
      price: 230000,
      mainPhoto: 'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?w=800&auto=format&fit=crop&q=80',
      description: 'Olive drab green loose fit workwear.',
      status: 'Terjual'
    }
  ];
  AppState.settings = {
    storeName: 'The TRifting',
    nextDrop: '2026-11-25 19:00',
    bannerInfo: 'DROP #07: WINTER & WORKWEAR EDITION (DEMO MODE)'
  };
  applyStoreSettings(AppState.settings);
  applyFilters();
}
