const store = require('./store');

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

  try {
    const rows = [...store.victims].sort(
      (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
    );
    res.status(200).json({ success: true, count: rows.length, victims: rows });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Database query failed' });
  }
};
