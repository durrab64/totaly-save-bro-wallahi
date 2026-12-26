const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

let db = null;

function initFirestore() {
  if (db) {
    return db;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const emulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
  const options = {};

  if (!projectId) {
    throw new Error('Missing Firebase project ID. Set FIREBASE_PROJECT_ID.');
  }

  if (emulator) {
    options.projectId = projectId;
  } else {
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;
    if (!clientEmail || !privateKey) {
      throw new Error(
        'Missing Firebase credentials. Set FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY environment variables.'
      );
    }

    options.credential = cert({
      projectId,
      clientEmail,
      // Support escaped newline characters (\n) from Vercel env vars
      privateKey: privateKey.replace(/\\n/g, '\n'),
    });
    options.projectId = projectId;
  }

  // Prevent duplicate initialization across serverless invocations
  if (getApps().length === 0) {
    initializeApp(options);
  }

  db = getFirestore();
  return db;
}

module.exports = { initFirestore, getDb: () => db };
