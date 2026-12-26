const assert = require('node:assert/strict');
const test = require('node:test');
const { deleteApp, getApps } = require('firebase-admin/app');
const security = require('../api/security');

function response() {
  return {
    statusCode: 200,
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
    setHeader() {},
  };
}

test('Firestore handlers persist consented synthetic records across invocations and paginate', {
  skip: !process.env.FIRESTORE_EMULATOR_HOST,
}, async () => {
  process.env.FIREBASE_PROJECT_ID = 'demo-bleach-generator';
  process.env.ADMIN_SECRET = 'emulator-test-secret';

  const consentToken = security.createConsentToken();
  const cookie = `bleach_consent=${consentToken}`;
  const collectedIds = [];
  let db;

  try {
    let collect = require('../api/collect');
    let stats = require('../api/stats');
    let victims = require('../api/victims');

    for (const city of ['synthetic-emulator-one', 'synthetic-emulator-two']) {
      const result = response();
      await collect({
        method: 'POST',
        headers: {
          cookie,
          'x-forwarded-for': '203.0.113.42',
          'user-agent': 'Synthetic emulator integration test',
        },
        socket: { remoteAddress: '127.0.0.1' },
        body: { city, region: 'test', country_name: 'ZZ' },
      }, result);
      assert.equal(result.statusCode, 200);
      collectedIds.push(result.body.id);
    }

    const firstStats = response();
    await stats({ method: 'GET', headers: {} }, firstStats);
    assert.equal(firstStats.statusCode, 200);
    assert.equal(firstStats.body.total, 2);

    const firstPage = response();
    await victims({
      method: 'GET',
      headers: { authorization: 'Bearer emulator-test-secret' },
      query: { limit: '1' },
    }, firstPage);
    assert.equal(firstPage.statusCode, 200);
    assert.equal(firstPage.body.count, 1);
    assert.equal(firstPage.body.hasMore, true);

    const secondPage = response();
    await victims({
      method: 'GET',
      headers: { authorization: 'Bearer emulator-test-secret' },
      query: { limit: '1', cursor: firstPage.body.nextCursor },
    }, secondPage);
    assert.equal(secondPage.statusCode, 200);
    assert.equal(secondPage.body.count, 1);
    assert.notEqual(secondPage.body.victims[0].id, firstPage.body.victims[0].id);

    const unauthorizedPage = response();
    await victims({ method: 'GET', headers: {}, query: {} }, unauthorizedPage);
    assert.equal(unauthorizedPage.statusCode, 401);

    await deleteApp(getApps()[0]);
    for (const modulePath of ['../api/firebase', '../api/collect', '../api/stats', '../api/victims']) {
      delete require.cache[require.resolve(modulePath)];
    }
    collect = require('../api/collect');
    stats = require('../api/stats');
    victims = require('../api/victims');
    db = require('../api/firebase').initFirestore();

    const laterStats = response();
    await stats({ method: 'GET', headers: {} }, laterStats);
    assert.equal(laterStats.body.total, 2);

    const persistedPage = response();
    await victims({
      method: 'GET',
      headers: { authorization: 'Bearer emulator-test-secret' },
      query: { limit: '10' },
    }, persistedPage);
    assert.equal(persistedPage.body.count, 2);
    assert.deepEqual(
      new Set(persistedPage.body.victims.map((victim) => victim.id)),
      new Set(collectedIds),
    );
  } finally {
    db = db || require('../api/firebase').initFirestore();
    await Promise.all(collectedIds.map((id) => db.collection('victims').doc(id).delete()));
    for (const app of getApps()) {
      await deleteApp(app);
    }
  }
});
