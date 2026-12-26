const { initFirestore } = require('./firebase');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ success: false, error: 'Method not allowed' });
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
    // Use Firestore count() aggregation — does not download documents
    const totalSnapshot = await db.collection('victims').count().get();
    const total = totalSnapshot.data().count;

    // Calculate today's range server-side
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);

    const todaySnapshot = await db
      .collection('victims')
      .where('timestamp', '>=', startOfToday)
      .where('timestamp', '<', endOfToday)
      .count()
      .get();
    const today = todaySnapshot.data().count;

    res.status(200).json({ success: true, total, today });
  } catch (err) {
    console.error('Stats error:', err.message);
    res.status(500).json({ success: false, error: 'Failed to calculate statistics' });
  }
};
