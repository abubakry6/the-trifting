/**
 * ============================================================================
 * [The TRifting] - config.js
 * Konfigurasi Terpusat Frontend
 * ============================================================================
 * PANDUAN PENGATURAN:
 * Ganti nilai CONFIG.API_URL di bawah ini dengan URL Web App Google Apps Script
 * yang Anda peroleh setelah melakukan Deploy > New Deployment > Web App di Apps Script.
 * ============================================================================
 */

const CONFIG = {
  // URL Deployment Web App Google Apps Script resmi toko:
  API_URL: 'https://script.google.com/macros/s/AKfycbzoBg5cSqBcDCxXM9MJuw3g8sZbV2PrBMHXDSWn4JPkI8Fui71BMzsq16MVR_9YekGq/exec',
  
  // Nama Toko Default (akan otomatis disinkronkan dengan data Google Sheets)
  STORE_NAME: 'The TRifting',
  
  // Nomor WhatsApp Default jika koneksi offline/initial (format: 628...)
  DEFAULT_WA: '6281234567890',
  
  // Interval refresh data otomatis (opsional, dalam milidetik)
  AUTO_REFRESH_INTERVAL_MS: 300000 // 5 menit
};
