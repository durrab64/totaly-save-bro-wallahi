const crypto = require('crypto');

const CONSENT_COOKIE = 'bleach_consent';
const CONSENT_TTL_SECONDS = 24 * 60 * 60;

function getAdminSecret() {
  const secret = process.env.ADMIN_SECRET;
  if (typeof secret !== 'string' || !secret.trim()) {
    throw new Error('ADMIN_SECRET is not configured.');
  }
  return secret;
}

function constantTimeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function isAdminAuthorized(req, secret = getAdminSecret()) {
  const authorization = req.headers.authorization;
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    return false;
  }

  return constantTimeEqual(authorization.slice(7), secret);
}

function createConsentToken(secret = getAdminSecret()) {
  const payload = Buffer.from(JSON.stringify({
    issuedAt: Date.now(),
    nonce: crypto.randomBytes(16).toString('hex'),
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function hasValidConsent(req, secret) {
  let signingSecret;
  try {
    signingSecret = secret || getAdminSecret();
  } catch {
    return false;
  }

  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader !== 'string') {
    return false;
  }

  const cookie = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${CONSENT_COOKIE}=`));
  if (!cookie) {
    return false;
  }

  const token = cookie.slice(CONSENT_COOKIE.length + 1);
  const [payload, signature] = token.split('.');
  if (!payload || !signature) {
    return false;
  }

  const expected = crypto.createHmac('sha256', signingSecret).update(payload).digest('base64url');
  if (!constantTimeEqual(signature, expected)) {
    return false;
  }

  let consent;
  try {
    consent = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return false;
  }

  const age = Date.now() - consent.issuedAt;
  return Number.isFinite(consent.issuedAt) && age >= 0 && age <= CONSENT_TTL_SECONDS * 1000;
}

function consentCookie(req, token) {
  const secure = process.env.NODE_ENV === 'production' || req.headers['x-forwarded-proto'] === 'https';
  return [
    `${CONSENT_COOKIE}=${token}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${CONSENT_TTL_SECONDS}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}

module.exports = {
  createConsentToken,
  consentCookie,
  getAdminSecret,
  hasValidConsent,
  isAdminAuthorized,
};
