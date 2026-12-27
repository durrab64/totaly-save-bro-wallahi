const {
  createConsentToken,
  createPreciseLocationConsentToken,
  consentCookie,
  preciseLocationConsentCookie,
  getAdminSecret,
} = require('./security');

module.exports = (req, res) => {
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ success: false, error: 'Method not allowed' });
    return;
  }

  if (!req.body || req.body.consent !== true) {
    res.status(400).json({ success: false, error: 'Explicit consent is required' });
    return;
  }

  const wantsPreciseLocation = req.body.precise_location_consent === true;

  let cookies;
  try {
    const secret = getAdminSecret();
    const baseToken = createConsentToken(secret);
    cookies = [consentCookie(req, baseToken)];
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
};
