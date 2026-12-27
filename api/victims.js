const { initFirestore } = require('./firebase');
const { getAdminSecret, isAdminAuthorized } = require('./security');
const { FieldPath } = require('firebase-admin/firestore');

function toIsoTimestamp(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ success: false, error: 'Method not allowed' });
    return;
  }

  let adminSecret;
  try {
    adminSecret = getAdminSecret();
  } catch (err) {
    console.error('Admin authentication configuration failed:', err.message);
    res.status(503).json({ success: false, error: 'Administrative access is not configured' });
    return;
  }

  if (!isAdminAuthorized(req, adminSecret)) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return;
  }

  let db;
  try {
    db = initFirestore();
  } catch (err) {
    console.error('Firestore initialization failed:', err.message);
    res.status(500).json({ success: false, error: 'Server configuration error' });
    return;
  }

  try {
    const rawLimit = req.query.limit;
    const limit = rawLimit === undefined ? 50 : Number(rawLimit);
    const cursor = req.query.cursor;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      res.status(400).json({ success: false, error: 'Limit must be an integer between 1 and 100' });
      return;
    }
    if (cursor !== undefined && (typeof cursor !== 'string' || !cursor || cursor.includes('/'))) {
      res.status(400).json({ success: false, error: 'Invalid pagination cursor' });
      return;
    }

    const collection = db.collection('victims');
    let query = collection
      .orderBy('timestamp', 'desc')
      .orderBy(FieldPath.documentId(), 'desc');
    if (cursor !== undefined) {
      const cursorSnapshot = await collection.doc(cursor).get();
      if (!cursorSnapshot.exists) {
        res.status(400).json({ success: false, error: 'Pagination cursor was not found' });
        return;
      }
      query = query.startAfter(cursorSnapshot);
    }

    const snapshot = await query.limit(limit + 1).get();
    const pageDocs = snapshot.docs.slice(0, limit);
    const hasMore = snapshot.docs.length > limit;
    const victims = pageDocs.map((doc) => {
      const data = doc.data();
      const hasCoordinates =
        data.latitude !== undefined &&
        data.latitude !== null &&
        data.latitude !== 'N/A' &&
        data.longitude !== undefined &&
        data.longitude !== null &&
        data.longitude !== 'N/A';
      const locationSource =
        data.location_source || (hasCoordinates ? 'ip' : 'unavailable');
      return {
        id: doc.id,
        name: data.name || 'N/A',
        ip: data.ip || 'N/A',
        city: data.city || 'N/A',
        region: data.region || 'N/A',
        country: data.country || 'N/A',
        latitude: data.latitude !== undefined && data.latitude !== null ? data.latitude : 'N/A',
        longitude: data.longitude !== undefined && data.longitude !== null ? data.longitude : 'N/A',
        accuracy: data.accuracy !== undefined && data.accuracy !== null ? data.accuracy : null,
        location_source: locationSource,
        location_timestamp: toIsoTimestamp(data.location_timestamp),
        postal: data.postal || 'N/A',
        timezone: data.timezone || 'N/A',
        org: data.org || 'N/A',
        user_agent: data.user_agent || 'Unknown',
        referrer: data.referrer || 'Direct',
        platform: data.platform || 'Unknown',
        timestamp: toIsoTimestamp(data.timestamp),
      };
    });

    res.status(200).json({
      success: true,
      count: victims.length,
      victims,
      hasMore,
      nextCursor: hasMore ? pageDocs[pageDocs.length - 1].id : null,
    });
  } catch (err) {
    console.error('Query error:', err.message);
    res.status(500).json({ success: false, error: 'Database query failed' });
  }
};
