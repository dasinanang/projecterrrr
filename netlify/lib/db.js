const { createClient } = require("@supabase/supabase-js");

// Kunci dibaca dari environment variable Netlify, tidak pernah ditulis di kode.
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false },
});

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

module.exports = { db, json };
