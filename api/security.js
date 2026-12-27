const crypto = require('crypto');

const CONSENT_COOKIE = 'bleach_consent';
const PRECISE_LOCATION_COOKIE = 'bleach_precise_location_consent';
const PRECISE_LOCATION_SCOPE = 'precise_location';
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

function createSignedToken(secret, scope) {
  const payloadData = {
    issuedAt: Date.now(),
    nonce: crypto.randomBytes(16).toString('hex'),
  };
  if (scope) payloadData.scope = scope;
  const payload = Buffer.from(JSON.stringify(payloadData)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function createConsentToken(secret = getAdminSecret()) {
  return createSignedToken(secret, null);
}

function createPreciseLocationConsentToken(secret = getAdminSecret()) {
  return createSignedToken(secret, PRECISE_LOCATION_SCOPE);
}

function readSignedConsent(req, cookieName, secret) {
  let signingSecret;
  try {
    signingSecret = secret || getAdminSecret();
  } catch {
    return null;
  }

  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader !== 'string') {
    return null;
  }

  const cookie = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`));
  if (!cookie) {
    return null;
  }

  const token = cookie.slice(cookieName.length + 1);
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }
  const [payload, signature] = parts;

  const expected = crypto.createHmac('sha256', signingSecret).update(payload).digest('base64url');
  if (!constantTimeEqual(signature, expected)) {
    return null;
  }

  let consent;
  try {
    consent = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!consent || typeof consent !== 'object') {
    return null;
  }

  const age = Date.now() - consent.issuedAt;
  return Number.isFinite(consent.issuedAt) && age >= 0 && age <= CONSENT_TTL_SECONDS * 1000
    ? consent
    : null;
}

function hasValidConsent(req, secret) {
  const consent = readSignedConsent(req, CONSENT_COOKIE, secret);
  if (!consent) return false;
  // Legacy base tokens have no scope; base tokens cannot be precise-location tokens.
  return consent.scope === undefined || consent.scope === 'basic';
}

function hasValidPreciseLocationConsent(req, secret) {
  const consent = readSignedConsent(req, PRECISE_LOCATION_COOKIE, secret);
  return Boolean(consent) && consent.scope === PRECISE_LOCATION_SCOPE;
}

function buildCookie(req, name, token) {
  const secure = process.env.NODE_ENV === 'production' || req.headers['x-forwarded-proto'] === 'https';
  return [
    `${name}=${token}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${CONSENT_TTL_SECONDS}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}

function consentCookie(req, token) {
  return buildCookie(req, CONSENT_COOKIE, token);
}

function preciseLocationConsentCookie(req, token) {
  return buildCookie(req, PRECISE_LOCATION_COOKIE, token);
}

module.exports = {
  CONSENT_COOKIE,
  PRECISE_LOCATION_COOKIE,
  createConsentToken,
  createPreciseLocationConsentToken,
  consentCookie,
  preciseLocationConsentCookie,
  getAdminSecret,
  hasValidConsent,
  hasValidPreciseLocationConsent,
  isAdminAuthorized,
};
