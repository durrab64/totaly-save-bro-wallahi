const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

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

app.use(cors());
app.use(express.json());

/**
 * POST /api/collect
 * Receives victim data from the frontend, enriches it server-side,
 * and stores it in the Soul Society JSON database.
 */
app.post('/api/collect', (req, res) => {
  try {
    // Get real client IP from headers (more accurate than client-side)
    const clientIp =
      req.headers['x-forwarded-for'] ||
      req.headers['x-real-ip'] ||
      req.ip ||
      req.connection.remoteAddress ||
      req.body.ip ||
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
    } = req.body;

    const userAgent = req.get('User-Agent') || 'Unknown';
    const referrer = req.get('Referer') || 'Direct';
    const platform = req.get('Sec-CH-UA-Platform') || 'Unknown';
    const screenResolution = req.get('Sec-CH-UA-Mobile') || 'Unknown';

    const victim = {
      id: db.nextId++,
      ip: cleanIp,
      city: city || 'N/A',
      region: region || 'N/A',
      country: country || 'N/A',
      latitude: latitude || null,
      longitude: longitude || null,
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
  try {
    const rows = [...db.victims].sort(
      (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
    );
    res.json({ success: true, count: rows.length, victims: rows });
  } catch (err) {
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
