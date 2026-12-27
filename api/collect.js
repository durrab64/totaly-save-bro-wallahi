const { initFirestore } = require('./firebase');
const { hasValidConsent } = require('./security');
const { FieldValue } = require('firebase-admin/firestore');

// Valid latitude/longitude ranges
const LAT_MIN = -90;
const LAT_MAX = 90;
const LON_MIN = -180;
const LON_MAX = 180;

function isValidCoordinate(value) {
  if (value === undefined || value === null || value === '') return false;
  const num = Number(value);
  return Number.isFinite(num) && !Number.isNaN(num);
}

function clampCoordinate(value, min, max) {
  const num = Number(value);
  return Math.min(Math.max(num, min), max);
}

module.exports = async (req, res) => {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ success: false, error: 'Method not allowed' });
    return;
  }

  if (!hasValidConsent(req)) {
    res.status(400).json({
      success: false,
      error: 'Consent required. Accept the consent prompt before submitting.',
    });
    return;
  }

  let db;
  try {
    db = initFirestore();
  } catch (err) {
    console.error('Firestore initialization failed:', err.message);
    res.status(500).json({ success: false, error: 'Server configuration error' });
    return;
  }

  try {
    const {
      name,
      city,
      region,
      country: submittedCountry,
      country_name: legacyCountryName,
      latitude,
      longitude,
      postal,
      timezone,
      org,
    } = req.body;
    const country = submittedCountry || legacyCountryName;

    // Use server-side IP from Vercel headers only. Do not trust client-submitted IP.
    // x-forwarded-for on Vercel is set by the platform edge, not spoofable by client.
    const clientIp =
      req.headers['x-forwarded-for'] ||
      req.socket.remoteAddress ||
      'Unknown';

    const cleanIp = clientIp.replace(/^::ffff:/, '');

    // Anonymize IP: zero the last octet for IPv4 to avoid storing precise identifiers
    let anonymizedIp = cleanIp;
    if (cleanIp.includes('.') && !cleanIp.includes(':')) {
      const parts = cleanIp.split('.');
      if (parts.length === 4) {
        parts[3] = '0';
        anonymizedIp = parts.join('.');
      }
    }

    // Validate and normalize latitude/longitude server-side.
    // Reject invalid values — do not trust arbitrary client-provided coordinates.
    let latStored = 'N/A';
    let lonStored = 'N/A';

    if (isValidCoordinate(latitude) && isValidCoordinate(longitude)) {
      const latNum = clampCoordinate(latitude, LAT_MIN, LAT_MAX);
      const lonNum = clampCoordinate(longitude, LON_MIN, LON_MAX);
      latStored = latNum;
      lonStored = lonNum;
    }

    // Store coarse geographic data only. IP-based approximate coordinates — not GPS.
    const victim = {
      name: name || 'N/A',
      ip: anonymizedIp,
      city: city || 'N/A',
      region: region || 'N/A',
      country: country || 'N/A',
      latitude: latStored,
      longitude: lonStored,
      postal: postal || 'N/A',
      timezone: timezone || 'N/A',
      org: org || 'N/A',
      user_agent: req.headers['user-agent'] || 'Unknown',
      referrer: req.headers['referer'] || 'Direct',
      platform: req.headers['sec-ch-ua-platform'] || 'Unknown',
      timestamp: FieldValue.serverTimestamp(),
    };

    const docRef = await db.collection('victims').add(victim);

    res.status(200).json({
      success: true,
      id: docRef.id,
      message: 'Your spiritual pressure has been logged by the Gotei 13.',
    });
  } catch (err) {
    console.error('Collection error:', err.message);
    res.status(500).json({ success: false, error: 'Soul Society database error' });
  }
};
