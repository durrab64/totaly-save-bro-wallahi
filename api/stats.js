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
    const total = store.victims.length;
    const today = store.victims.filter((v) => {
      const d = new Date(v.timestamp);
      const now = new Date();
      return d.toDateString() === now.toDateString();
    }).length;
    res.status(200).json({ success: true, total, today });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
