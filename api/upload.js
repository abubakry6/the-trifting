/**
 * Vercel Serverless Function: api/upload.js
 * Menerima file gambar base64 dari Web Admin, mengunggah ke Cloud Storage permanen (FreeImage),
 * dan mengembalikan URL HTTPS permanen tanpa perlu menyentuh Google Sheets / Google Drive.
 */

module.exports = async (req, res) => {
  // CORS Configuration
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch (e) {
        // body tetap string atau null
      }
    }

    const image = body && body.image;
    if (!image) {
      return res.status(400).json({ success: false, message: 'Data gambar (base64) tidak ditemukan.' });
    }

    // Ekstrak string murni base64 jika mengandung prefix data URL
    let cleanBase64 = image;
    if (cleanBase64.includes(',')) {
      cleanBase64 = cleanBase64.split(',')[1];
    }

    const params = new URLSearchParams();
    params.append('key', '6d207e02198a847aa98d0a2a901485a5');
    params.append('source', cleanBase64);
    params.append('format', 'json');

    const uploadRes = await fetch('https://freeimage.host/api/1/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: params.toString()
    });

    const json = await uploadRes.json();

    if (json && json.image && json.image.url) {
      return res.status(200).json({
        success: true,
        url: json.image.url,
        thumb: (json.image.thumb && json.image.thumb.url) || json.image.url
      });
    }

    return res.status(500).json({
      success: false,
      message: (json && json.error && json.error.message) || 'Gagal mengunggah gambar ke cloud.'
    });
  } catch (err) {
    console.error('Vercel api/upload error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
