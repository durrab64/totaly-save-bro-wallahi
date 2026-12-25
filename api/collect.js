const store = require('./store');

module.exports = async (req, res) => {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ success: false, error: 'Method not allowed' });
    return;
  }

  try {
    const {
      ip,
      city,
      region,
      country_name: country,
      latitude,
      longitude,
      postal,
      timezone,
      org,
    } = req.body;

    // Get real client IP from Vercel headers
    const clientIp =
      req.headers['x-forwarded-for'] ||
      req.headers['x-real-ip'] ||
      req.socket.remoteAddress ||
      ip ||
      'Unknown';

    const cleanIp = clientIp.replace(/^::ffff:/, '');

    const victim = {
      id: store.nextId++,
      ip: cleanIp,
      city: city || 'N/A',
      region: region || 'N/A',
      country: country || 'N/A',
      latitude: latitude || null,
      longitude: longitude || null,
      postal: postal || 'N/A',
      timezone: timezone || 'N/A',
      org: org || 'N/A',
      user_agent: req.headers['user-agent'] || 'Unknown',
      referrer: req.headers['referer'] || 'Direct',
      platform: req.headers['sec-ch-ua-platform'] || 'Unknown',
      timestamp: new Date().toISOString(),
    };

    store.victims.push(victim);

    res.status(200).json({
      success: true,
      id: victim.id,
      message: 'Your spiritual pressure has been logged by the Gotei 13.',
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: 'Soul Society database error' });
  }
};
