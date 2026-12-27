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

test('consent endpoint issues only the base consent cookie', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  delete require.cache[require.resolve('../api/consent')];

  try {
    process.env.ADMIN_SECRET = 'test-secret';
    const handler = require('../api/consent');
    const response = createResponse();
    await handler({
      method: 'POST',
      headers: {},
      body: { consent: true, precise_location_consent: true },
    }, response);

    assert.equal(response.statusCode, 204);
    assert.equal(typeof response.headers['Set-Cookie'], 'string');
    assert.match(response.headers['Set-Cookie'], /^bleach_consent=/);
    assert.doesNotMatch(response.headers['Set-Cookie'], /precise/i);

    const rejectedResponse = createResponse();
    await handler({ method: 'POST', headers: {}, body: {} }, rejectedResponse);
    assert.equal(rejectedResponse.statusCode, 400);
  } finally {
    delete require.cache[require.resolve('../api/consent')];
    if (originalSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = originalSecret;
  }
});

test('collect persists only disclosed IP fields and ignores device-location fields', async () => {
  const originalSecret = process.env.ADMIN_SECRET;
  const firebasePath = require.resolve('../api/firebase');
  const firebase = require(firebasePath);
  const originalInit = firebase.initFirestore;
  let capturedDoc = null;
  firebase.initFirestore = () => ({
    collection: () => ({
      add: async (doc) => {
        capturedDoc = doc;
        return { id: 'ip-only-doc' };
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
        victim_id: 'existing-record',
        name: 'IP Only User',
        city: 'Lahore',
        region: 'Punjab',
        country: 'PK',
        latitude: 31.5497,
        longitude: 74.3436,
        postal: '54000',
        timezone: 'Asia/Karachi',
        org: 'Test ISP',
        accuracy: 5,
        location_source: 'device',
        location_timestamp: '2026-01-01T00:05:00.000Z',
      },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.id, 'ip-only-doc');
    assert.equal(capturedDoc.latitude, 31.5497);
    assert.equal(capturedDoc.longitude, 74.3436);
    assert.equal('accuracy' in capturedDoc, false);
    assert.equal('location_source' in capturedDoc, false);
    assert.equal('location_timestamp' in capturedDoc, false);
    assert.equal('victim_id' in capturedDoc, false);
    assert.deepEqual(Object.keys(capturedDoc).sort(), [
      'city',
      'country',
      'ip',
      'latitude',
      'longitude',
      'name',
      'org',
      'platform',
      'postal',
      'referrer',
      'region',
      'timestamp',
      'timezone',
      'user_agent',
    ]);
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

