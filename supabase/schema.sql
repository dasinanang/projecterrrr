-- ========== TABEL ==========
create table if not exists users (
  user_id    bigint generated always as identity primary key,
  name       text not null,
  email      text not null unique,
  role       text not null default 'peminjam' check (role in ('peminjam', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists items (
  item_id       bigint generated always as identity primary key,
  name          text not null,
  category      text not null,
  condition     text not null default 'baik' check (condition in ('baik', 'rusak ringan', 'rusak')),
  qty_total     int  not null check (qty_total >= 0),
  qty_available int  not null check (qty_available >= 0 and qty_available <= qty_total),
  location      text,
  image_url     text
);

create table if not exists loans (
  loan_id     bigint generated always as identity primary key,
  user_id     bigint not null references users (user_id) on delete restrict,
  item_id     bigint not null references items (item_id) on delete restrict,
  loan_date   date   not null default current_date,
  due_date    date   not null,
  return_date date,
  status      text   not null default 'borrowed' check (status in ('borrowed', 'returned')),
  notes       text,
  check (due_date >= loan_date)
);

create index if not exists loans_user_idx on loans (user_id);
create index if not exists loans_item_idx on loans (item_id);

-- ========== FUNGSI (stok diubah otomatis di database) ==========
create or replace function create_loan(
  p_user_id bigint, p_item_id bigint, p_due_date date, p_notes text default null
) returns loans language plpgsql as $$
declare
  v_loan loans;
  v_item items%rowtype;
begin
  if p_due_date < current_date then
    raise exception 'INVALID_DUE_DATE';
  end if;

  if not exists (select 1 from users where user_id = p_user_id) then
    raise exception 'USER_NOT_FOUND';
  end if;

  select * into v_item from items where item_id = p_item_id;
  if not found then
    raise exception 'ITEM_NOT_FOUND';
  end if;

  if v_item.condition = 'rusak' then
    raise exception 'ITEM_DAMAGED';
  end if;

  -- pengurangan stok bersifat atomik: dua orang tidak bisa mengambil stok terakhir bersamaan
  update items
     set qty_available = qty_available - 1
   where item_id = p_item_id
     and condition <> 'rusak'
     and qty_available > 0;

  if not found then
    raise exception 'OUT_OF_STOCK';
  end if;

  insert into loans (user_id, item_id, due_date, notes)
  values (p_user_id, p_item_id, p_due_date, p_notes)
  returning * into v_loan;

  return v_loan;
end $$;

create or replace function return_loan(p_loan_id bigint)
returns loans language plpgsql as $$
declare v_loan loans;
begin
  update loans
     set status = 'returned',
         return_date = current_date
   where loan_id = p_loan_id
     and status = 'borrowed'
  returning * into v_loan;

  if not found then
    if not exists (select 1 from loans where loan_id = p_loan_id) then
      raise exception 'LOAN_NOT_FOUND';
    end if;
    raise exception 'ALREADY_RETURNED';
  end if;

  update items
     set qty_available = least(qty_total, qty_available + 1)
   where item_id = v_loan.item_id;

  return v_loan;
end $$;

create or replace function delete_loan(p_loan_id bigint)
returns void language plpgsql as $$
declare v_loan loans;
begin
  delete from loans
   where loan_id = p_loan_id
  returning * into v_loan;

  if not found then
    raise exception 'LOAN_NOT_FOUND';
  end if;

  -- kalau alat masih dipinjam saat dihapus, stoknya dikembalikan tanpa melebihi qty_total
  if v_loan.status = 'borrowed' then
    update items
       set qty_available = least(qty_total, qty_available + 1)
     where item_id = v_loan.item_id;
  end if;
end $$;

-- ========== KEAMANAN ==========
-- RLS aktif tanpa policy: akses langsung dari browser (anon key) ditolak.
-- Hanya backend (service role key) yang bisa membaca/menulis.
alter table users enable row level security;
alter table items enable row level security;
alter table loans enable row level security;

revoke all on function create_loan(bigint, bigint, date, text) from public, anon, authenticated;
revoke all on function return_loan(bigint) from public, anon, authenticated;
revoke all on function delete_loan(bigint) from public, anon, authenticated;

-- ========== DATA CONTOH ==========
insert into users (name, email, role) values
  ('alief', 'alief@student.example.edu', 'peminjam'),
  ('paieq', 'paieq@student.example.edu', 'peminjam'),
  ('jeki',  'jeki@example.edu',          'admin')
on conflict (email) do nothing;

insert into items (name, category, condition, qty_total, qty_available, location)
select v.name, v.category, v.condition, v.qty_total, v.qty_available, v.location
from (
  values
    ('Multimeter Digital',     'Elektronik',     'baik',         6,  6,  'Lab Elektronika'),
    ('DHT22',                  'Elektronik',     'baik',         3,  3,  'Lab Elektronika'),
    ('Arduino Uno Kit',        'Mikrokontroler', 'baik',         10, 10, 'Lab Embedded'),
    ('ESP8266',                'Mikrokontroler', 'baik',         4,  4,  'Lab Embedded'),
    ('Kabel LAN Crimping Set', 'Jaringan',       'rusak ringan', 2,  2,  'Lab Jaringan')
) as v(name, category, condition, qty_total, qty_available, location)
where not exists (
  select 1 from items i where i.name = v.name
);