const assert = require('node:assert/strict');
const test = require('node:test');
const security = require('../api/security');

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    end() {
      this.ended = true;
      return this;
    },
  };
}

test('Firebase initialization fails explicitly when server credentials are missing', () => {
  const keys = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'FIRESTORE_EMULATOR_HOST'];
  const originalValues = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.FIREBASE_PROJECT_ID = 'unit-test-project';
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
    delete process.env.FIRESTORE_EMULATOR_HOST;
    assert.throws(
      () => require('../api/firebase').initFirestore(),
      /Missing Firebase credentials/,
    );
  } finally {
    for (const key of keys) {
      if (originalValues[key] === undefined) delete process.env[key];
      else process.env[key] = originalValues[key];
    }
  }
});

test('ADMIN_SECRET fails closed when it is absent or empty', () => {
  const originalSecret = process.env.ADMIN_SECRET;
  try {
    delete process.env.ADMIN_SECRET;
    assert.throws(() => security.getAdminSecret(), /ADMIN_SECRET is not configured/);
    process.env.ADMIN_SECRET = '   ';
    assert.throws(() => security.getAdminSecret(), /ADMIN_SECRET is not configured/);
  } finally {
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('consent cookie is signed and rejects missing or altered tokens', () => {
  const token = security.createConsentToken('test-secret');
  const request = { headers: { cookie: `bleach_consent=${token}` } };
  assert.equal(security.hasValidConsent(request, 'test-secret'), true);
  assert.equal(security.hasValidConsent({ headers: {} }, 'test-secret'), false);
  request.headers.cookie = `bleach_consent=${token}x`;
  assert.equal(security.hasValidConsent(request, 'test-secret'), false);
});

test('collect rejects the old caller-controlled consent header', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let initialized = false;
  firebase.initFirestore = () => {
    initialized = true;
    throw new Error('Firestore should not initialize without consent');
  };
  delete require.cache[require.resolve('../api/collect')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const handler = require('../api/collect');
    const response = createResponse();
    await handler({
      method: 'POST',
      headers: { 'x-consent-given': 'true' },
      body: {},
    }, response);
    assert.equal(response.statusCode, 400);
    assert.equal(initialized, false);
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/collect')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('victims endpoint fails closed before initializing Firestore', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let initialized = false;
  firebase.initFirestore = () => {
    initialized = true;
    throw new Error('Firestore should not initialize without authentication');
  };
  delete require.cache[require.resolve('../api/victims')];

  try {
    delete process.env.ADMIN_SECRET;
    const handler = require('../api/victims');
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: {} }, response);
    assert.equal(response.statusCode, 503);
    assert.equal(initialized, false);

    process.env.ADMIN_SECRET = 'test-secret';
    const unauthorizedResponse = createResponse();
    await handler({ method: 'GET', headers: {}, query: {} }, unauthorizedResponse);
    assert.equal(unauthorizedResponse.statusCode, 401);
    assert.equal(initialized, false);
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/victims')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('victims endpoint uses document cursors and returns a next cursor', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  const cursorSnapshot = { id: 'cursor-doc', exists: true };
  let startedAfter;
  let queryLimit;
  let orderedFields = [];
  const docs = [
    { id: 'page-doc', data: () => ({ timestamp: { toDate: () => new Date('2026-01-01T00:00:00Z') } }) },
    { id: 'lookahead-doc', data: () => ({ timestamp: { toDate: () => new Date('2025-12-31T00:00:00Z') } }) },
  ];
  const query = {
    orderBy(field, direction) {
      orderedFields.push([field, direction]);
      return this;
    },
    startAfter(snapshot) {
      startedAfter = snapshot;
      return this;
    },
    limit(value) {
      queryLimit = value;
      return this;
    },
    async get() {
      return { docs };
    },
  };
  firebase.initFirestore = () => ({
    collection: () => ({
      orderBy: query.orderBy.bind(query),
      doc: () => ({ get: async () => cursorSnapshot }),
    }),
  });
  delete require.cache[require.resolve('../api/victims')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const handler = require('../api/victims');
    const response = createResponse();
    await handler({
      method: 'GET',
      headers: { authorization: 'Bearer test-secret' },
      query: { limit: '1', cursor: 'cursor-doc' },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(startedAfter, cursorSnapshot);
    assert.equal(queryLimit, 2);
    assert.deepEqual(orderedFields.map(([field, direction]) => direction), ['desc', 'desc']);
    assert.equal(response.body.victims[0].id, 'page-doc');
    assert.equal(response.body.hasMore, true);
    assert.equal(response.body.nextCursor, 'page-doc');
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/victims')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});
