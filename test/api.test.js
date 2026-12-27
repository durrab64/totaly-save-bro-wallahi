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

test('victims endpoint returns name, latitude, and longitude fields', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  const cursorSnapshot = { id: 'cursor-doc', exists: true };
  const docs = [
    {
      id: 'page-doc',
      data: () => ({
        name: 'Dar',
        ip: '182.181.175.0',
        city: 'Lahore',
        region: 'Punjab',
        country: 'PK',
        latitude: 31.5497,
        longitude: 74.3436,
        accuracy: 12.5,
        location_source: 'device',
        location_timestamp: { toDate: () => new Date('2026-01-01T00:05:00Z') },
        postal: 'N/A',
        timezone: 'Asia/Karachi',
        org: 'AS17557 Pakistan Telecommunication Company Limited',
        user_agent: 'Mozilla/5.0',
        referrer: 'Direct',
        platform: 'Windows',
        timestamp: { toDate: () => new Date('2026-01-01T00:00:00Z') },
      }),
    },
  ];
  const query = {
    orderBy() { return this; },
    startAfter() { return this; },
    limit() { return this; },
    async get() { return { docs }; },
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
      query: { limit: '10' },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.victims[0].name, 'Dar');
    assert.equal(response.body.victims[0].latitude, 31.5497);
    assert.equal(response.body.victims[0].longitude, 74.3436);
    assert.equal(response.body.victims[0].ip, '182.181.175.0');
    assert.equal(response.body.victims[0].country, 'PK');
    assert.equal(response.body.victims[0].accuracy, 12.5);
    assert.equal(response.body.victims[0].location_source, 'device');
    assert.equal(response.body.victims[0].location_timestamp, '2026-01-01T00:05:00.000Z');
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/victims')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('victims endpoint maps missing name to N/A', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  const cursorSnapshot = { id: 'cursor-doc', exists: true };
  const docs = [
    {
      id: 'page-doc',
      data: () => ({
        ip: '182.181.175.0',
        city: 'Lahore',
        region: 'Punjab',
        country: 'PK',
        latitude: 'N/A',
        longitude: 'N/A',
        postal: 'N/A',
        timezone: 'Asia/Karachi',
        org: 'AS17557',
        user_agent: 'Mozilla/5.0',
        referrer: 'Direct',
        platform: 'Windows',
        timestamp: { toDate: () => new Date('2026-01-01T00:00:00Z') },
      }),
    },
  ];
  const query = {
    orderBy() { return this; },
    startAfter() { return this; },
    limit() { return this; },
    async get() { return { docs }; },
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
      query: { limit: '10' },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.victims[0].name, 'N/A');
    assert.equal(response.body.victims[0].latitude, 'N/A');
    assert.equal(response.body.victims[0].longitude, 'N/A');
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/victims')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('collect persists valid latitude and longitude', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let capturedDoc = null;
  firebase.initFirestore = () => ({
    collection: () => ({
      add: async (doc) => {
        capturedDoc = doc;
        return { id: 'test-doc-id' };
      },
    }),
  });
  delete require.cache[require.resolve('../api/collect')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const token = security.createConsentToken('test-secret');
    const handler = require('../api/collect');
    const response = createResponse();
    await handler({
      method: 'POST',
      headers: {
        cookie: `bleach_consent=${token}`,
        'x-forwarded-for': '203.0.113.42',
        'user-agent': 'test-agent',
        'referer': 'https://example.com',
        'sec-ch-ua-platform': 'Windows',
      },
      body: {
        name: 'Test User',
        city: 'Test City',
        region: 'Test Region',
        country: 'Test Country',
        latitude: 31.5497,
        longitude: 74.3436,
        postal: '12345',
        timezone: 'Asia/Karachi',
        org: 'Test ISP',
      },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(capturedDoc.name, 'Test User');
    assert.equal(capturedDoc.country, 'Test Country');
    assert.equal(capturedDoc.latitude, 31.5497);
    assert.equal(capturedDoc.longitude, 74.3436);
    assert.equal(capturedDoc.accuracy, null);
    assert.equal(capturedDoc.location_source, 'ip');
    assert.equal(capturedDoc.ip, '203.0.113.0');
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/collect')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('collect rejects invalid latitude and longitude', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let capturedDoc = null;
  firebase.initFirestore = () => ({
    collection: () => ({
      add: async (doc) => {
        capturedDoc = doc;
        return { id: 'test-doc-id' };
      },
    }),
  });
  delete require.cache[require.resolve('../api/collect')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const token = security.createConsentToken('test-secret');
    const handler = require('../api/collect');
    const response = createResponse();
    await handler({
      method: 'POST',
      headers: {
        cookie: `bleach_consent=${token}`,
        'x-forwarded-for': '203.0.113.42',
      },
      body: {
        name: 'Test User',
        latitude: 'invalid',
        longitude: 'also-invalid',
      },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(capturedDoc.latitude, 'N/A');
    assert.equal(capturedDoc.longitude, 'N/A');
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/collect')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('collect handles missing latitude and longitude', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let capturedDoc = null;
  firebase.initFirestore = () => ({
    collection: () => ({
      add: async (doc) => {
        capturedDoc = doc;
        return { id: 'test-doc-id' };
      },
    }),
  });
  delete require.cache[require.resolve('../api/collect')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const token = security.createConsentToken('test-secret');
    const handler = require('../api/collect');
    const response = createResponse();
    await handler({
      method: 'POST',
      headers: {
        cookie: `bleach_consent=${token}`,
        'x-forwarded-for': '203.0.113.42',
      },
      body: {
        name: 'Test User',
      },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(capturedDoc.latitude, 'N/A');
    assert.equal(capturedDoc.longitude, 'N/A');
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/collect')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('collect clamps out-of-range coordinates', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let capturedDoc = null;
  firebase.initFirestore = () => ({
    collection: () => ({
      add: async (doc) => {
        capturedDoc = doc;
        return { id: 'test-doc-id' };
      },
    }),
  });
  delete require.cache[require.resolve('../api/collect')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const token = security.createConsentToken('test-secret');
    const handler = require('../api/collect');
    const response = createResponse();
    await handler({
      method: 'POST',
      headers: {
        cookie: `bleach_consent=${token}`,
        'x-forwarded-for': '203.0.113.42',
      },
      body: {
        name: 'Test User',
        latitude: 200,
        longitude: -300,
      },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(capturedDoc.latitude, 90);
    assert.equal(capturedDoc.longitude, -180);
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/collect')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('collect enforces consent and does not initialize Firestore without it', async () => {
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
      headers: {},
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

test('precise location consent is signed separately from base consent', () => {
  const baseToken = security.createConsentToken('test-secret');
  const preciseToken = security.createPreciseLocationConsentToken('test-secret');

  assert.notEqual(baseToken, preciseToken);
  assert.equal(
    security.hasValidConsent({ headers: { cookie: `bleach_consent=${baseToken}` } }, 'test-secret'),
    true,
  );
  assert.equal(
    security.hasValidPreciseLocationConsent(
      { headers: { cookie: `bleach_precise_location_consent=${preciseToken}` } },
      'test-secret',
    ),
    true,
  );
  // A base consent token cannot authorize precise location collection.
  assert.equal(
    security.hasValidPreciseLocationConsent(
      { headers: { cookie: `bleach_precise_location_consent=${baseToken}` } },
      'test-secret',
    ),
    false,
  );
  // A precise token cannot be substituted for base consent.
  assert.equal(
    security.hasValidConsent({ headers: { cookie: `bleach_consent=${preciseToken}` } }, 'test-secret'),
    false,
  );
  assert.equal(security.hasValidPreciseLocationConsent({ headers: {} }, 'test-secret'), false);
  assert.equal(
    security.hasValidPreciseLocationConsent(
      { headers: { cookie: `bleach_precise_location_consent=${preciseToken}x` } },
      'test-secret',
    ),
    false,
  );
});

test('consent endpoint issues precise-location cookie only when expressly requested', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  delete require.cache[require.resolve('../api/consent')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const handler = require('../api/consent');

    const baseResponse = createResponse();
    await handler({ method: 'POST', headers: {}, body: { consent: true } }, baseResponse);
    assert.equal(baseResponse.statusCode, 204);
    assert.equal(typeof baseResponse.headers['Set-Cookie'], 'string');
    assert.match(baseResponse.headers['Set-Cookie'], /^bleach_consent=/);

    const preciseResponse = createResponse();
    await handler(
      { method: 'POST', headers: {}, body: { consent: true, precise_location_consent: true } },
      preciseResponse,
    );
    assert.equal(preciseResponse.statusCode, 204);
    const cookies = preciseResponse.headers['Set-Cookie'];
    assert.ok(Array.isArray(cookies));
    assert.equal(cookies.length, 2);
    assert.ok(cookies.some((cookie) => cookie.startsWith('bleach_consent=')));
    assert.ok(cookies.some((cookie) => cookie.startsWith('bleach_precise_location_consent=')));

    const rejectedResponse = createResponse();
    await handler(
      { method: 'POST', headers: {}, body: { precise_location_consent: true } },
      rejectedResponse,
    );
    assert.equal(rejectedResponse.statusCode, 400);
  } finally {
    delete require.cache[require.resolve('../api/consent')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('collect rejects precise device location without separate consent before Firestore init', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let initialized = false;
  firebase.initFirestore = () => {
    initialized = true;
    throw new Error('Firestore should not initialize without precise consent');
  };
  delete require.cache[require.resolve('../api/collect')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const baseToken = security.createConsentToken('test-secret');
    const handler = require('../api/collect');

    const response = createResponse();
    await handler({
      method: 'POST',
      headers: {
        cookie: `bleach_consent=${baseToken}`,
        'x-forwarded-for': '203.0.113.42',
      },
      body: {
        name: 'Test User',
        latitude: 31.5497,
        longitude: 74.3436,
        accuracy: 12,
        location_source: 'device',
      },
    }, response);
    assert.equal(response.statusCode, 400);
    assert.match(response.body.error, /Separate explicit consent/i);
    assert.equal(initialized, false);

    const accuracyOnlyResponse = createResponse();
    await handler({
      method: 'POST',
      headers: {
        cookie: `bleach_consent=${baseToken}`,
        'x-forwarded-for': '203.0.113.42',
      },
      body: {
        name: 'Test User',
        latitude: 31.5497,
        longitude: 74.3436,
        accuracy: 8,
      },
    }, accuracyOnlyResponse);
    assert.equal(accuracyOnlyResponse.statusCode, 400);
    assert.equal(initialized, false);
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/collect')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('collect rejects invalid precise device coordinates and accuracy', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let initialized = false;
  firebase.initFirestore = () => {
    initialized = true;
    throw new Error('Firestore should not initialize for invalid device location');
  };
  delete require.cache[require.resolve('../api/collect')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const baseToken = security.createConsentToken('test-secret');
    const preciseToken = security.createPreciseLocationConsentToken('test-secret');
    const cookie = `bleach_consent=${baseToken}; bleach_precise_location_consent=${preciseToken}`;
    const handler = require('../api/collect');

    const invalidBodies = [
      { latitude: 90.1, longitude: 74.3436, accuracy: 10 },
      { latitude: -90.1, longitude: 74.3436, accuracy: 10 },
      { latitude: 31.5497, longitude: 180.1, accuracy: 10 },
      { latitude: 31.5497, longitude: -180.1, accuracy: 10 },
      { latitude: 31.5497, longitude: 74.3436, accuracy: -1 },
      { latitude: 31.5497, longitude: 74.3436, accuracy: 'not-a-number' },
      { latitude: 31.5497, longitude: 74.3436, accuracy: 1000001 },
      { latitude: 'not-a-number', longitude: 74.3436, accuracy: 10 },
      { latitude: 31.5497, longitude: 74.3436 },
      { latitude: 31.5497, longitude: 74.3436, accuracy: Infinity },
    ];

    for (const body of invalidBodies) {
      const response = createResponse();
      await handler({
        method: 'POST',
        headers: { cookie, 'x-forwarded-for': '203.0.113.42' },
        body: { ...body, location_source: 'device' },
      }, response);
      assert.equal(response.statusCode, 400);
      assert.match(response.body.error, /Invalid device location/i);
      assert.equal(initialized, false);
    }
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/collect')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('collect persists precise device location with separate consent', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let capturedDoc = null;
  firebase.initFirestore = () => ({
    collection: () => ({
      add: async (doc) => {
        capturedDoc = doc;
        return { id: 'device-doc-id' };
      },
    }),
  });
  delete require.cache[require.resolve('../api/collect')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const baseToken = security.createConsentToken('test-secret');
    const preciseToken = security.createPreciseLocationConsentToken('test-secret');
    const handler = require('../api/collect');
    const response = createResponse();
    await handler({
      method: 'POST',
      headers: {
        cookie: `bleach_consent=${baseToken}; bleach_precise_location_consent=${preciseToken}`,
        'x-forwarded-for': '203.0.113.42',
        'user-agent': 'test-agent',
      },
      body: {
        name: 'Device User',
        city: 'Lahore',
        region: 'Punjab',
        country: 'PK',
        latitude: 31.550123,
        longitude: 74.344567,
        accuracy: 18.5,
        location_source: 'device',
      },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(capturedDoc.latitude, 31.550123);
    assert.equal(capturedDoc.longitude, 74.344567);
    assert.equal(capturedDoc.accuracy, 18.5);
    assert.equal(capturedDoc.location_source, 'device');
    assert.ok(capturedDoc.location_timestamp !== undefined);
    assert.ok(capturedDoc.timestamp !== undefined);
    assert.equal(capturedDoc.ip, '203.0.113.0');
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/collect')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('collect updates existing record with precise location and never overwrites it with IP data', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let updatedFields = null;
  let addCalled = false;
  firebase.initFirestore = () => ({
    collection: () => ({
      add: async () => {
        addCalled = true;
        throw new Error('Update should not create a duplicate record');
      },
      doc: (id) => ({
        get: async () => ({ exists: id === 'victim-doc-1' }),
        update: async (fields) => {
          updatedFields = fields;
        },
      }),
    }),
  });
  delete require.cache[require.resolve('../api/collect')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const baseToken = security.createConsentToken('test-secret');
    const preciseToken = security.createPreciseLocationConsentToken('test-secret');
    const bothCookies = `bleach_consent=${baseToken}; bleach_precise_location_consent=${preciseToken}`;
    const handler = require('../api/collect');

    const updateResponse = createResponse();
    await handler({
      method: 'POST',
      headers: { cookie: bothCookies, 'x-forwarded-for': '203.0.113.42' },
      body: {
        victim_id: 'victim-doc-1',
        latitude: 31.5502,
        longitude: 74.3448,
        accuracy: 22,
        location_source: 'device',
      },
    }, updateResponse);
    assert.equal(updateResponse.statusCode, 200);
    assert.equal(updateResponse.body.success, true);
    assert.equal(updateResponse.body.id, 'victim-doc-1');
    assert.equal(updatedFields.latitude, 31.5502);
    assert.equal(updatedFields.longitude, 74.3448);
    assert.equal(updatedFields.accuracy, 22);
    assert.equal(updatedFields.location_source, 'device');
    assert.ok(updatedFields.location_timestamp !== undefined);
    assert.equal(updatedFields.timestamp, undefined);
    assert.equal(addCalled, false);

    // An IP-only update payload must be rejected and must not touch stored precise data.
    updatedFields = null;
    const overwriteResponse = createResponse();
    await handler({
      method: 'POST',
      headers: { cookie: bothCookies, 'x-forwarded-for': '203.0.113.42' },
      body: { victim_id: 'victim-doc-1', latitude: 10.1, longitude: 20.2 },
    }, overwriteResponse);
    assert.equal(overwriteResponse.statusCode, 400);
    assert.equal(updatedFields, null);

    // Updating with precise data but without separate consent must fail.
    const noPreciseConsentResponse = createResponse();
    await handler({
      method: 'POST',
      headers: {
        cookie: `bleach_consent=${baseToken}`,
        'x-forwarded-for': '203.0.113.42',
      },
      body: {
        victim_id: 'victim-doc-1',
        latitude: 31.5502,
        longitude: 74.3448,
        accuracy: 22,
        location_source: 'device',
      },
    }, noPreciseConsentResponse);
    assert.equal(noPreciseConsentResponse.statusCode, 400);
    assert.equal(updatedFields, null);

    const missingResponse = createResponse();
    await handler({
      method: 'POST',
      headers: { cookie: bothCookies, 'x-forwarded-for': '203.0.113.42' },
      body: {
        victim_id: 'missing-doc',
        latitude: 31.5502,
        longitude: 74.3448,
        accuracy: 22,
        location_source: 'device',
      },
    }, missingResponse);
    assert.equal(missingResponse.statusCode, 404);
    assert.equal(updatedFields, null);
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/collect')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('stats endpoint returns success shape', async () => {
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  const countStub = { get: async () => ({ data: () => ({ count: 5 }) }) };
  const queryStub = {
    where: () => queryStub,
    count: () => countStub,
    get: async () => ({ data: () => ({ count: 5 }) }),
  };
  firebase.initFirestore = () => ({
    collection: () => ({
      count: () => countStub,
      where: () => queryStub,
    }),
  });
  delete require.cache[require.resolve('../api/stats')];

  try {
    const handler = require('../api/stats');
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: {} }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.total, 5);
    assert.equal(typeof response.body.today, 'number');
  } finally {
    firebase.initFirestore = originalInit;
    delete require.cache[require.resolve('../api/stats')];
  }
});

