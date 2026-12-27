const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

if (typeof process.loadEnvFile === 'function') {
  const localEnvFile = path.join(__dirname, '.env.local');
  if (fs.existsSync(localEnvFile)) {
    process.loadEnvFile(localEnvFile);
  }
}

const {
  consentCookie,
  createConsentToken,
  createPreciseLocationConsentToken,
  getAdminSecret,
  hasValidConsent,
  hasValidPreciseLocationConsent,
  isAdminAuthorized,
  preciseLocationConsentCookie,
} = require('./api/security');

const app = express();
const PORT = process.env.PORT || 5001;
const DB_FILE = path.join(__dirname, 'soul_society.json');

// ── Simple JSON file "database" ─────────────────────────
let db = { victims: [], nextId: 1 };

function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      db = JSON.parse(raw);
      if (!db.nextId) db.nextId = 1;
    }
  } catch (err) {
    console.error('Failed to load DB:', err.message);
    db = { victims: [], nextId: 1 };
  }
}

function saveDb() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  } catch (err) {
    console.error('Failed to save DB:', err.message);
  }
}

loadDb();

function parseStrictNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

app.use(cors());
app.use(express.json());

app.post('/api/consent', (req, res) => {
  if (!req.body || req.body.consent !== true) {
    res.status(400).json({ success: false, error: 'Explicit consent is required' });
    return;
  }

  const wantsPreciseLocation = req.body.precise_location_consent === true;

  let cookies;
  try {
    const secret = getAdminSecret();
    cookies = [consentCookie(req, createConsentToken(secret))];
    if (wantsPreciseLocation) {
      cookies.push(preciseLocationConsentCookie(req, createPreciseLocationConsentToken(secret)));
    }
  } catch (err) {
    console.error('Consent configuration failed:', err.message);
    res.status(503).json({ success: false, error: 'Consent service is not configured' });
    return;
  }

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Set-Cookie', cookies.length === 1 ? cookies[0] : cookies);
  res.status(204).end();
});

/**
 * POST /api/collect
 * Receives victim data from the frontend, enriches it server-side,
 * and stores it in the Soul Society JSON database.
 */
app.post('/api/collect', (req, res) => {
  try {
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
      if (typeof victimId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(victimId)) {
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
      if (!hasValidPreciseLocationConsent(req)) {
        res.status(400).json({
          success: false,
          error: 'Separate explicit consent for precise device location is required',
        });
        return;
      }
      const lat = parseStrictNumber(body.latitude);
      const lon = parseStrictNumber(body.longitude);
      const accuracy = parseStrictNumber(body.accuracy);
      const validRanges =
        lat !== null && lon !== null && accuracy !== null &&
        lat >= -90 && lat <= 90 &&
        lon >= -180 && lon <= 180 &&
        accuracy >= 0 && accuracy <= 1000000;
      if (!validRanges) {
        res.status(400).json({
          success: false,
          error: 'Invalid device location coordinates or accuracy',
        });
        return;
      }
      preciseLocation = { latitude: lat, longitude: lon, accuracy };
    }

    // Get real client IP from headers (more accurate than client-side)
    const clientIp =
      req.headers['x-forwarded-for'] ||
      req.headers['x-real-ip'] ||
      req.ip ||
      req.connection.remoteAddress ||
      body.ip ||
      'Unknown';

    const cleanIp = clientIp.replace(/^::ffff:/, '');

    const {
      city,
      region,
      country_name: country,
      latitude,
      longitude,
      postal,
      timezone,
      org,
    } = body;

    const userAgent = req.get('User-Agent') || 'Unknown';
    const referrer = req.get('Referer') || 'Direct';
    const platform = req.get('Sec-CH-UA-Platform') || 'Unknown';
    const screenResolution = req.get('Sec-CH-UA-Mobile') || 'Unknown';

    if (hasVictimId) {
      const victim = db.victims.find((entry) => String(entry.id) === victimId);
      if (!victim) {
        res.status(404).json({ success: false, error: 'Archived soul record was not found' });
        return;
      }
      victim.latitude = preciseLocation.latitude;
      victim.longitude = preciseLocation.longitude;
      victim.accuracy = preciseLocation.accuracy;
      victim.location_source = 'device';
      victim.location_timestamp = new Date().toISOString();
      saveDb();
      res.json({
        success: true,
        id: victim.id,
        location_source: 'device',
        message: 'Your precise device location has been archived with your consent.',
      });
      return;
    }

    const hasIpCoordinates =
      latitude !== undefined && latitude !== null && latitude !== '' &&
      longitude !== undefined && longitude !== null && longitude !== '' &&
      Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude));
    const useDeviceLocation = preciseLocation !== null;

    const victim = {
      id: db.nextId++,
      ip: cleanIp,
      city: city || 'N/A',
      region: region || 'N/A',
      country: country || 'N/A',
      latitude: useDeviceLocation ? preciseLocation.latitude : latitude || null,
      longitude: useDeviceLocation ? preciseLocation.longitude : longitude || null,
      accuracy: useDeviceLocation ? preciseLocation.accuracy : null,
      location_source: useDeviceLocation ? 'device' : hasIpCoordinates ? 'ip' : 'unavailable',
      ...(useDeviceLocation ? { location_timestamp: new Date().toISOString() } : {}),
      postal: postal || 'N/A',
      timezone: timezone || 'N/A',
      org: org || 'N/A',
      user_agent: userAgent,
      referrer: referrer,
      platform: platform,
      screen: screenResolution,
      timestamp: new Date().toISOString(),
    };

    db.victims.push(victim);
    saveDb();

    res.json({
      success: true,
      id: victim.id,
      message: 'Your spiritual pressure has been logged by the Gotei 13.',
    });
  } catch (err) {
    console.error('Collection error:', err);
    res.status(500).json({ success: false, error: 'Soul Society database error' });
  }
});

/**
 * GET /api/victims
 * Admin endpoint to view all captured souls.
 */
app.get('/api/victims', (req, res) => {
  let adminSecret;
  try {
    adminSecret = getAdminSecret();
  } catch (err) {
    console.error('Admin authentication configuration failed:', err.message);
    res.status(503).json({ success: false, error: 'Administrative access is not configured' });
    return;
  }

  if (!isAdminAuthorized(req, adminSecret)) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return;
  }

  try {
    const rawLimit = req.query.limit;
    const limit = rawLimit === undefined ? 50 : Number(rawLimit);
    const cursor = req.query.cursor;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      res.status(400).json({ success: false, error: 'Limit must be an integer between 1 and 100' });
      return;
    }

    const rows = [...db.victims].sort((a, b) => {
      const timestampOrder = new Date(b.timestamp) - new Date(a.timestamp);
      return timestampOrder || b.id - a.id;
    });
    let startIndex = 0;
    if (cursor !== undefined) {
      if (typeof cursor !== 'string' || !/^\d+$/.test(cursor)) {
        res.status(400).json({ success: false, error: 'Invalid pagination cursor' });
        return;
      }
      const cursorIndex = rows.findIndex((victim) => String(victim.id) === cursor);
      if (cursorIndex < 0) {
        res.status(400).json({ success: false, error: 'Pagination cursor was not found' });
        return;
      }
      startIndex = cursorIndex + 1;
    }

    const pageRows = rows.slice(startIndex, startIndex + limit + 1);
    const hasMore = pageRows.length > limit;
    const victims = pageRows.slice(0, limit);
    res.json({
      success: true,
      count: victims.length,
      victims,
      hasMore,
      nextCursor: hasMore ? String(victims[victims.length - 1].id) : null,
    });
  } catch (err) {
    console.error('Query error:', err.message);
    res.status(500).json({ success: false, error: 'Database query failed' });
  }
});

/**
 * GET /api/stats
 * Simple stats for admin dashboard.
 */
app.get('/api/stats', (req, res) => {
  try {
    const total = db.victims.length;
    const today = db.victims.filter(v => {
      const d = new Date(v.timestamp);
      const now = new Date();
      return d.toDateString() === now.toDateString();
    }).length;
    res.json({ success: true, total, today });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// In production, serve the built frontend
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, 'dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`\n╔════════════════════════════════════════╗`);
  console.log(`║  SOUL SOCIETY SERVER                   ║`);
  console.log(`║  http://localhost:${PORT}             ║`);
  console.log(`║  Database: soul_society.json          ║`);
  console.log(`╚════════════════════════════════════════╝\n`);
});

module.exports = app;
