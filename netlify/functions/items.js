const { db, json } = require("../lib/db");

// GET /api/items            -> semua alat
// GET /api/items?category=X -> filter per kategori
exports.handler = async (event) => {
  if (event.httpMethod !== "GET") {
    return json(405, { error: "Method tidak diizinkan" });
  }

  let query = db.from("items").select("*").order("name");
  const category = event.queryStringParameters?.category;
  if (category) query = query.eq("category", category);

  const { data, error } = await query;
  if (error) {
    console.error(error);
    return json(500, { error: "Gagal mengambil data alat" });
  }
  return json(200, data);
};
