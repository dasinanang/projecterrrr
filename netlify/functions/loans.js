const { db, json } = require("../lib/db");

const isId = (v) => /^\d+$/.test(String(v));
const isDate = (v) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

// Kode error dari fungsi database -> status HTTP + pesan untuk pengguna
const DB_ERRORS = {
  USER_NOT_FOUND: [404, "Pengguna tidak ditemukan"],
  ITEM_NOT_FOUND: [404, "Alat tidak ditemukan"],
  LOAN_NOT_FOUND: [404, "Data peminjaman tidak ditemukan"],
  OUT_OF_STOCK: [409, "Stok alat habis"],
  ALREADY_RETURNED: [409, "Alat ini sudah dikembalikan"],
};

function fail(error) {
  const code = Object.keys(DB_ERRORS).find((c) => (error.message || "").includes(c));
  if (code) return json(DB_ERRORS[code][0], { error: DB_ERRORS[code][1] });
  console.error(error); // detail hanya di log server, tidak dikirim ke client
  return json(500, { error: "Terjadi kesalahan pada server" });
}

// GET    /api/loans?user_id=1  -> riwayat peminjaman
// POST   /api/loans            -> ajukan pinjam (stok berkurang)
// PUT    /api/loans/:id        -> tandai dikembalikan (stok bertambah)
// DELETE /api/loans/:id        -> hapus peminjaman (stok dikembalikan jika masih dipinjam)
exports.handler = async (event) => {
  const last = event.path.split("/").filter(Boolean).pop();
  const id = isId(last) ? Number(last) : null;

  try {
    if (event.httpMethod === "GET") {
      const uid = event.queryStringParameters?.user_id;
      if (uid && !isId(uid)) return json(400, { error: "user_id harus berupa angka" });

      let query = db
        .from("loans")
        .select("*, items(name), users(name)")
        .order("loan_id", { ascending: false });
      if (uid) query = query.eq("user_id", uid);

      const { data, error } = await query;
      if (error) return fail(error);
      return json(200, data);
    }

    if (event.httpMethod === "POST") {
      let body;
      try {
        body = JSON.parse(event.body || "{}");
      } catch {
        return json(400, { error: "Body harus berupa JSON yang valid" });
      }
      const { user_id, item_id, due_date, notes } = body;

      if (!isId(user_id) || !isId(item_id)) {
        return json(400, { error: "user_id dan item_id wajib berupa angka" });
      }
      if (!isDate(due_date)) {
        return json(400, { error: "due_date wajib berformat YYYY-MM-DD" });
      }
      if (due_date < new Date().toISOString().slice(0, 10)) {
        return json(400, { error: "Tanggal kembali tidak boleh sebelum hari ini" });
      }
      if (notes && String(notes).length > 200) {
        return json(400, { error: "Keperluan maksimal 200 karakter" });
      }

      const { data, error } = await db.rpc("create_loan", {
        p_user_id: Number(user_id),
        p_item_id: Number(item_id),
        p_due_date: due_date,
        p_notes: notes || null,
      });
      if (error) return fail(error);
      return json(201, data);
    }

    if (event.httpMethod === "PUT") {
      if (!id) return json(400, { error: "ID peminjaman wajib ada di URL" });
      const { data, error } = await db.rpc("return_loan", { p_loan_id: id });
      if (error) return fail(error);
      return json(200, data);
    }

    if (event.httpMethod === "DELETE") {
      if (!id) return json(400, { error: "ID peminjaman wajib ada di URL" });
      const { error } = await db.rpc("delete_loan", { p_loan_id: id });
      if (error) return fail(error);
      return json(200, { message: "Peminjaman dihapus" });
    }

    return json(405, { error: "Method tidak diizinkan" });
  } catch (err) {
    return fail(err);
  }
};
