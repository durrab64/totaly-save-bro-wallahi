// Shared in-memory store for the Soul Society archives.
// NOTE: This resets on each cold start / new serverless container.
// For production, replace this with an external database (Vercel Postgres, MongoDB Atlas, Supabase, etc.)
const store = {
  victims: [],
  nextId: 1,
};

module.exports = store;
