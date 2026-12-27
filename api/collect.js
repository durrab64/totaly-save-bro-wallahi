const { initFirestore } = require('./firebase');
const { hasValidConsent, hasValidPreciseLocationConsent } = require('./security');
const { FieldValue } = require('firebase-admin/firestore');

// Valid latitude/longitude ranges
const LAT_MIN = -90;
const LAT_MAX = 90;
const LON_MIN = -180;
const LON_MAX = 180;
const ACCURACY_MIN_METERS = 0;
const ACCURACY_MAX_METERS = 1000000;
const MAX_VICTIM_ID_LENGTH = 128;

function isValidCoordinate(value) {
  if (value === undefined || value === null || value === '') return false;
  const num = Number(value);
  return Number.isFinite(num) && !Number.isNaN(num);
}

function clampCoordinate(value, min, max) {
  const num = Number(value);
  return Math.min(Math.max(num, min), max);
}

// Strict numeric parsing for precise device location fields. Unlike IP-derived
// coordinates (which are clamped for backwards compatibility), device values
// must be valid, in range, and are rejected otherwise.
function parseStrictNumber(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function parsePreciseLocation(body) {
  const latitude = parseStrictNumber(body.latitude);
  const longitude = parseStrictNumber(body.longitude);
  const accuracy = parseStrictNumber(body.accuracy);
  if (latitude === null || longitude === null || accuracy === null) return null;
  if (latitude < LAT_MIN || latitude > LAT_MAX) return null;
  if (longitude < LON_MIN || longitude > LON_MAX) return null;
  if (accuracy < ACCURACY_MIN_METERS || accuracy > ACCURACY_MAX_METERS) return null;
  return { latitude, longitude, accuracy };
}

function isValidVictimId(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_VICTIM_ID_LENGTH &&
    /^[A-Za-z0-9_-]+$/.test(value)
  );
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

  const body = req.body || {};
  const victimId = body.victim_id;
  const hasVictimId = victimId !== undefined && victimId !== null;
  const isPreciseSubmission = body.location_source === 'device' || body.accuracy !== undefined;

  if (hasVictimId) {
    if (!isValidVictimId(victimId)) {
      res.status(400).json({ success: false, error: 'Invalid archived soul record id' });
      return;
    }
    if (!isPreciseSubmission) {
      res.status(400).json({
        success: false,
        error: 'Precise device location is required to update a location record',
      });
      return;
    }
  }

  let preciseLocation = null;
  if (isPreciseSubmission) {
    // Persisting precise device coordinates requires a separate, explicit
    // consent cookie in addition to the base collection consent.
    if (!hasValidPreciseLocationConsent(req)) {
      res.status(400).json({
        success: false,
        error: 'Separate explicit consent for precise device location is required',
      });
      return;
    }

    preciseLocation = parsePreciseLocation(body);
    if (!preciseLocation) {
      res.status(400).json({
        success: false,
        error: 'Invalid device location coordinates or accuracy',
      });
      return;
    }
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
    } = body;
    const country = submittedCountry || legacyCountryName;

    // Use server-side IP from Vercel headers only. Do not trust client-submitted IP.
    // x-forwarded-for on Vercel is set by the platform edge, not spoofable by client.
    const clientIp =
      req.headers['x-forwarded-for'] ||
      (req.socket && req.socket.remoteAddress) ||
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

    // Update an existing archive record with separately-consented precise
    // device location. Never write approximate IP coordinates over precise ones.
    if (hasVictimId) {
      const docRef = db.collection('victims').doc(victimId);
      const snapshot = await docRef.get();
      if (!snapshot.exists) {
        res.status(404).json({ success: false, error: 'Archived soul record was not found' });
        return;
      }

      await docRef.update({
        latitude: preciseLocation.latitude,
        longitude: preciseLocation.longitude,
        accuracy: preciseLocation.accuracy,
        location_source: 'device',
        location_timestamp: FieldValue.serverTimestamp(),
      });

      res.status(200).json({
        success: true,
        id: victimId,
        location_source: 'device',
        message: 'Your precise device location has been archived with your consent.',
      });
      return;
    }

    // Validate and normalize IP-derived latitude/longitude server-side.
    // Reject invalid values — do not trust arbitrary client-provided coordinates.
    let ipLatStored = 'N/A';
    let ipLonStored = 'N/A';
    const hasIpCoordinates = isValidCoordinate(latitude) && isValidCoordinate(longitude);

    if (hasIpCoordinates) {
      const latNum = clampCoordinate(latitude, LAT_MIN, LAT_MAX);
      const lonNum = clampCoordinate(longitude, LON_MIN, LON_MAX);
      ipLatStored = latNum;
      ipLonStored = lonNum;
    }

    // Validated, separately-consented device coordinates take precedence over
    // approximate IP coordinates. Otherwise store the approximate IP location.
    const useDeviceLocation = preciseLocation !== null;
    const victim = {
      name: name || 'N/A',
      ip: anonymizedIp,
      city: city || 'N/A',
      region: region || 'N/A',
      country: country || 'N/A',
      latitude: useDeviceLocation ? preciseLocation.latitude : ipLatStored,
      longitude: useDeviceLocation ? preciseLocation.longitude : ipLonStored,
      accuracy: useDeviceLocation ? preciseLocation.accuracy : null,
      location_source: useDeviceLocation
        ? 'device'
        : hasIpCoordinates
          ? 'ip'
          : 'unavailable',
      ...(useDeviceLocation ? { location_timestamp: FieldValue.serverTimestamp() } : {}),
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
