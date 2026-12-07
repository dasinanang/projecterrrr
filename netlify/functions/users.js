const { db, json } = require("../lib/db");

// GET /api/users -> daftar pengguna (tanpa email) untuk pemilih pengguna sementara.
// Di Final Project ini diganti dengan login.
exports.handler = async (event) => {
  if (event.httpMethod !== "GET") {
    return json(405, { error: "Method tidak diizinkan" });
  }

  const { data, error } = await db
    .from("users")
    .select("user_id, name, role")
    .order("user_id");

  if (error) {
    console.error("Error fetch users:", error.message);
    return json(500, { error: "Gagal mengambil data pengguna" });
  }

  return json(200, data);
};
