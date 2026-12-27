const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let modulePromise;
function loadGeolocation() {
  if (!modulePromise) {
    modulePromise = import(pathToFileURL(path.join(__dirname, '..', 'src', 'geolocation.js')).href);
  }
  return modulePromise;
}

test('requestDeviceLocation requests a fresh high-accuracy fix on explicit call', async () => {
  const { requestDeviceLocation, GEOLOCATION_OPTIONS } = await loadGeolocation();
  let calledWith = null;
  const fakeGeolocation = {
    getCurrentPosition(onSuccess, onError, options) {
      calledWith = { onSuccess, onError, options };
      onSuccess({
        coords: { latitude: 31.5501, longitude: 74.3442, accuracy: 16.4 },
        timestamp: 1767225600000,
      });
    },
  };

  const result = await requestDeviceLocation(fakeGeolocation);

  assert.ok(calledWith);
  assert.deepEqual(calledWith.options, {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0,
  });
  assert.deepEqual(calledWith.options, GEOLOCATION_OPTIONS);
  assert.equal(result.ok, true);
  assert.equal(result.location.latitude, 31.5501);
  assert.equal(result.location.longitude, 74.3442);
  assert.equal(result.location.accuracy, 16.4);
  assert.equal(result.location.timestamp, 1767225600000);
});

test('requestDeviceLocation reports permission denial without throwing', async () => {
  const { requestDeviceLocation } = await loadGeolocation();
  const fakeGeolocation = {
    getCurrentPosition(onSuccess, onError) {
      onError({ code: 1, message: 'User denied geolocation' });
    },
  };

  const result = await requestDeviceLocation(fakeGeolocation);
  assert.deepEqual(result, { ok: false, reason: 'denied' });
});

test('requestDeviceLocation reports timeout and unavailable errors', async () => {
  const { requestDeviceLocation } = await loadGeolocation();
  const timeoutResult = await requestDeviceLocation({
    getCurrentPosition(onSuccess, onError) {
      onError({ code: 3, message: 'Timeout expired' });
    },
  });
  assert.deepEqual(timeoutResult, { ok: false, reason: 'timeout' });

  const unavailableResult = await requestDeviceLocation({
    getCurrentPosition(onSuccess, onError) {
      onError({ code: 2, message: 'Position unavailable' });
    },
  });
  assert.deepEqual(unavailableResult, { ok: false, reason: 'unavailable' });

  const thrownResult = await requestDeviceLocation({
    getCurrentPosition() {
      throw new Error('Geolocation disabled');
    },
  });
  assert.deepEqual(thrownResult, { ok: false, reason: 'unavailable' });
});

test('requestDeviceLocation handles unsupported browsers', async () => {
  const { requestDeviceLocation } = await loadGeolocation();
  assert.deepEqual(await requestDeviceLocation({}), { ok: false, reason: 'unsupported' });
  assert.deepEqual(await requestDeviceLocation(null), { ok: false, reason: 'unsupported' });
  assert.deepEqual(await requestDeviceLocation({ getCurrentPosition: null }), {
    ok: false,
    reason: 'unsupported',
  });
});

test('requestDeviceLocation rejects invalid coordinates and accuracy', async () => {
  const { requestDeviceLocation } = await loadGeolocation();
  const invalidCoords = [
    { latitude: 91, longitude: 74.3442, accuracy: 10 },
    { latitude: -91, longitude: 74.3442, accuracy: 10 },
    { latitude: 31.5501, longitude: 181, accuracy: 10 },
    { latitude: 31.5501, longitude: -181, accuracy: 10 },
    { latitude: Number.NaN, longitude: 74.3442, accuracy: 10 },
    { latitude: 31.5501, longitude: 74.3442, accuracy: -5 },
    { latitude: 31.5501, longitude: 74.3442, accuracy: 1000001 },
    { latitude: 31.5501, longitude: 74.3442, accuracy: undefined },
    { latitude: undefined, longitude: undefined, accuracy: undefined },
  ];

  for (const coords of invalidCoords) {
    const result = await requestDeviceLocation({
      getCurrentPosition(onSuccess) {
        onSuccess({ coords, timestamp: 1767225600000 });
      },
    });
    assert.deepEqual(result, { ok: false, reason: 'invalid' });
  }

  const missingPosition = await requestDeviceLocation({
    getCurrentPosition(onSuccess) {
      onSuccess(null);
    },
  });
  assert.deepEqual(missingPosition, { ok: false, reason: 'invalid' });
});

test('location helpers validate coordinates, choose zoom, and format accuracy', async () => {
  const {
    chooseZoomForAccuracy,
    formatAccuracy,
    isValidCoordinates,
    isValidDeviceLocation,
    LOCATION_SOURCE_LABELS,
    normalizeDeviceLocation,
    parseCoordinates,
  } = await loadGeolocation();

  assert.deepEqual(parseCoordinates('31.5497', '74.3436'), {
    latitude: 31.5497,
    longitude: 74.3436,
  });
  assert.equal(isValidCoordinates('N/A', '74.3436'), false);
  assert.equal(isValidCoordinates('', ''), false);
  assert.equal(isValidCoordinates(90, -180), true);
  assert.equal(isValidCoordinates(90.1, 0), false);

  assert.equal(isValidDeviceLocation({ latitude: 31.5, longitude: 74.3, accuracy: 15 }), true);
  assert.equal(isValidDeviceLocation({ latitude: 31.5, longitude: 74.3, accuracy: -1 }), false);
  assert.equal(isValidDeviceLocation(null), false);
  assert.deepEqual(normalizeDeviceLocation({ latitude: '31.5', longitude: '74.3', accuracy: '15' }), {
    latitude: 31.5,
    longitude: 74.3,
    accuracy: 15,
  });

  assert.equal(chooseZoomForAccuracy(10), 17);
  assert.equal(chooseZoomForAccuracy(50), 16);
  assert.equal(chooseZoomForAccuracy(100), 15);
  assert.equal(chooseZoomForAccuracy(400), 14);
  assert.equal(chooseZoomForAccuracy(500), 13);
  assert.equal(chooseZoomForAccuracy(2000), 12);
  assert.equal(chooseZoomForAccuracy(8000), 10);
  assert.equal(chooseZoomForAccuracy(20000), 8);
  assert.equal(chooseZoomForAccuracy(50000), 5);
  assert.equal(chooseZoomForAccuracy('invalid'), 12);
  assert.equal(formatAccuracy(8.44), '8.4 m');
  assert.equal(formatAccuracy(123.6), '124 m');
  assert.equal(formatAccuracy(null), null);

  assert.equal(LOCATION_SOURCE_LABELS.device, 'DEVICE LOCATION');
  assert.equal(LOCATION_SOURCE_LABELS.ip, 'APPROXIMATE IP LOCATION');
  assert.equal(LOCATION_SOURCE_LABELS.unavailable, 'LOCATION UNAVAILABLE');
});
