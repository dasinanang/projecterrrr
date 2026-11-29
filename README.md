# Peminjaman Alat Lab (CIT22103 Cloud Computing)

Aplikasi web untuk meminjam alat laboratorium. Stack tanpa kartu kredit:

| Lapisan | Layanan |
|---|---|
| Frontend | HTML/CSS/JS di Netlify (static hosting) |
| Backend | Netlify Functions (Node.js, serverless) |
| Database | Supabase PostgreSQL (managed SQL) |
| Blob storage | Supabase Storage, bucket `item-photos` |

## Struktur folder

```
lab-loan/
├── public/              frontend (index.html, style.css, app.js)
├── netlify/
│   ├── functions/       items.js, users.js, loans.js  (endpoint API)
│   └── lib/db.js        koneksi database + helper respons
├── supabase/schema.sql  tabel, fungsi stok, RLS, data contoh
├── netlify.toml         publish dir, redirect /api/*, security headers
├── package.json
└── .env.example
```

## Langkah setup

### 1. Supabase
1. Buat project di supabase.com.
2. **SQL Editor** → tempel isi `supabase/schema.sql` → Run. (Screenshot hasil tabel di **Table Editor** untuk bukti skema.)
3. **Storage** → New bucket `item-photos` → centang *Public bucket*. Upload foto alat, salin URL publiknya, lalu isi kolom `image_url` di tabel `items` (contoh query ada di akhir `schema.sql`). Ini alur blob storage untuk Assignment 2.
4. **Project Settings → API**: catat `Project URL` dan kunci `service_role`.
   `service_role` bersifat rahasia: hanya taruh di environment variable, jangan di kode atau GitHub.

### 2. Tes lokal (opsional)
```bash
npm install
npm install -g netlify-cli
cp .env.example .env      # isi SUPABASE_URL dan SUPABASE_SERVICE_KEY
netlify dev               # buka http://localhost:8888
```

### 3. Deploy ke Netlify
1. Push folder ini ke repo GitHub (`.env` sudah di `.gitignore`).
2. Netlify → Add new site → Import from Git → pilih repo (build command kosong, publish dir `public` sudah dibaca dari `netlify.toml`).
3. **Site configuration → Environment variables**: tambahkan `SUPABASE_URL` dan `SUPABASE_SERVICE_KEY`.
4. Deploy ulang (Deploys → Trigger deploy). URL `*.netlify.app` itu yang dicantumkan di laporan.

## Endpoint API

| Method | Path | Fungsi | Respons sukses | Contoh error |
|---|---|---|---|---|
| GET | `/api/items` | daftar alat (`?category=`) | 200 | 500 |
| GET | `/api/users` | daftar pengguna (sementara) | 200 | 500 |
| GET | `/api/loans?user_id=1` | riwayat peminjaman | 200 | 400 `user_id` bukan angka |
| POST | `/api/loans` | ajukan pinjam | 201 | 400 input salah, 404 alat/pengguna tidak ada, 409 stok habis |
| PUT | `/api/loans/:id` | kembalikan alat | 200 | 404 tidak ada, 409 sudah dikembalikan |
| DELETE | `/api/loans/:id` | hapus peminjaman | 200 | 404 tidak ada |

Contoh request/response:

```bash
curl -X POST https://NAMA-SITE.netlify.app/api/loans \
  -H "Content-Type: application/json" \
  -d '{"user_id":1,"item_id":1,"due_date":"2026-12-10","notes":"Praktikum rangkaian"}'
# 201 {"loan_id":1,"user_id":1,"item_id":1,"loan_date":"...","due_date":"2026-12-10","status":"borrowed",...}

curl -X POST https://NAMA-SITE.netlify.app/api/loans -H "Content-Type: application/json" \
  -d '{"user_id":1,"item_id":1,"due_date":"kemarin"}'
# 400 {"error":"due_date wajib berformat YYYY-MM-DD"}
```

## Catatan desain
- **Stok dihitung di database**, bukan dikirim dari client. `create_loan`, `return_loan`, `delete_loan` mengubah `qty_available` dan data `loans` dalam satu transaksi, jadi stok tidak bisa tidak sinkron dan dua orang tidak bisa mengambil stok terakhir bersamaan.
- **Keamanan dasar:** RLS aktif tanpa policy (browser tidak bisa akses tabel langsung), service key hanya di environment variable Netlify, query lewat parameter (bukan string SQL), UI memakai `textContent` (bukan `innerHTML`), detail error server tidak dikirim ke client.
- **Batasan Assignment 2:** pemilih pengguna di pojok kanan atas hanya simulasi, belum ada login. Siapa pun bisa memilih pengguna mana pun. Ini yang diperbaiki di Final Project.

## Rencana Final Project
- Login (Supabase Auth) dan role admin/peminjam; endpoint dilindungi token.
- Admin: `POST/PUT/DELETE /api/items`, approve/reject peminjaman (status `pending`/`approved`).
- Tes performa, caching/CDN (Netlify sudah memakai CDN), monitoring (Netlify Functions logs, Supabase dashboard).

## Checklist bukti untuk laporan Assignment 2
- [ ] Screenshot tabel `users`, `items`, `loans` di Supabase Table Editor (skema)
- [ ] Screenshot bucket `item-photos` berisi foto
- [ ] Screenshot frontend (daftar alat, dialog pinjam, tabel peminjaman)
- [ ] Screenshot respons API (Postman/curl): sukses dan error
- [ ] Screenshot konfigurasi deploy dan environment variable (kunci disamarkan)
- [ ] Tabel 5 test case (normal, input tidak valid, operasi database, error API, kontrol akses)
- [ ] Deklarasi penggunaan AI di laporan
