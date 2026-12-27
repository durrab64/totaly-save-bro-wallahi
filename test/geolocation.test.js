const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..');

let modulePromise;
function loadLocationHelpers() {
  if (!modulePromise) {
    modulePromise = import(pathToFileURL(path.join(ROOT, 'src', 'geolocation.js')).href);
  }
  return modulePromise;
}

function collectSourceFiles(targetPath) {
  if (!fs.existsSync(targetPath)) return [];
  const stats = fs.statSync(targetPath);
  if (stats.isFile()) return [targetPath];
  return fs.readdirSync(targetPath, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(targetPath, entry.name);
    if (entry.isDirectory()) return collectSourceFiles(entryPath);
    return /\.(js|jsx|css|html)$/.test(entry.name) ? [entryPath] : [];
  });
}

test('location helpers validate and label approximate IP coordinates only', async () => {
  const {
    LOCATION_SOURCE,
    LOCATION_SOURCE_LABELS,
    isValidCoordinates,
    parseCoordinates,
  } = await loadLocationHelpers();

  assert.deepEqual(parseCoordinates('31.5497', '74.3436'), {
    latitude: 31.5497,
    longitude: 74.3436,
  });
  assert.deepEqual(parseCoordinates(90, -180), { latitude: 90, longitude: -180 });
  assert.equal(parseCoordinates('N/A', '74.3436'), null);
  assert.equal(parseCoordinates('', ''), null);
  assert.equal(parseCoordinates('91', '74.3436'), null);
  assert.equal(parseCoordinates('31.5497', '-181'), null);
  assert.equal(parseCoordinates(Number.NaN, 74.3436), null);
  assert.equal(parseCoordinates(Infinity, 74.3436), null);

  assert.equal(isValidCoordinates('31.5497', '74.3436'), true);
  assert.equal(isValidCoordinates('N/A', 'N/A'), false);
  assert.equal(isValidCoordinates('', ''), false);

  assert.deepEqual(LOCATION_SOURCE, { IP: 'ip', UNAVAILABLE: 'unavailable' });
  assert.equal(LOCATION_SOURCE_LABELS.ip, 'APPROXIMATE IP LOCATION');
  assert.equal(LOCATION_SOURCE_LABELS.unavailable, 'LOCATION UNAVAILABLE');
});

test('visitor flow source contains no browser permission APIs', () => {
  const sourceFiles = [
    ...collectSourceFiles(path.join(ROOT, 'src')),
    ...collectSourceFiles(path.join(ROOT, 'api')),
    path.join(ROOT, 'server.js'),
    path.join(ROOT, 'index.html'),
  ].filter((filePath) => fs.existsSync(filePath));

  assert.ok(sourceFiles.length > 0);

  const forbiddenPatterns = [
    /navigator\s*\.\s*geolocation/,
    /\bgetCurrentPosition\s*\(/,
    /\bwatchPosition\s*\(/,
    /\bgetUserMedia\s*\(/,
    /\bNotification\s*\.\s*requestPermission\b/,
    /\bnavigator\s*\.\s*permissions\b/,
    /\bpermissions\s*\.\s*query\s*\(/,
    /\brequestPermission\s*\(/,
  ];

  for (const filePath of sourceFiles) {
    const contents = fs.readFileSync(filePath, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(
        contents,
        pattern,
        `Forbidden browser permission API ${pattern} found in ${path.relative(ROOT, filePath)}`
      );
    }
  }
});
