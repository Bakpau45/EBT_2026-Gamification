-- =====================================================================
-- EBT Quest - Fondasi database (Tahap 1)
-- Cara pakai: Supabase > SQL Editor > New query > tempel seluruh isi file > Run.
-- Aman dijalankan ulang (tidak merusak data yang sudah ada).
-- =====================================================================

-- ---------- 1. Pembantu: apakah pengguna yang login adalah Host? ----------
-- Host = akun yang punya app_metadata {"role":"host"} (diatur lewat SQL, lihat README).
create or replace function public.is_host() returns boolean
language sql stable as $$
  select coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'host'
$$;

-- ---------- 2. Tabel ----------
-- Data publik pemain (boleh dilihat semua orang, termasuk Spectator).
create table if not exists public.players (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 24),
  name_key    text generated always as (lower(btrim(name))) stored,
  avatar      jsonb not null default '{}'::jsonb,
  score       integer not null default 0,
  created_at  timestamptz not null default now(),
  constraint players_name_key_uniq unique (name_key)
);

-- Data pribadi pemain (hanya pemilik dan Host yang boleh melihat).
create table if not exists public.player_private (
  id          uuid primary key references public.players(id) on delete cascade,
  real_name   text not null check (char_length(btrim(real_name)) between 1 and 80),
  pw_changed  boolean not null default false
);

-- Notifikasi dari Host ke semua peserta.
create table if not exists public.notifications (
  id          bigint generated always as identity primary key,
  message     text not null check (char_length(message) between 1 and 500),
  created_at  timestamptz not null default now()
);

-- Satu baris untuk "keep-alive" supaya proyek gratis tidak dijeda.
create table if not exists public.keep_alive (
  id          integer primary key check (id = 1),
  last_ping   timestamptz not null default now()
);
insert into public.keep_alive (id) values (1) on conflict do nothing;

-- ---------- 3. Row Level Security (siapa boleh apa) ----------
alter table public.players        enable row level security;
alter table public.player_private enable row level security;
alter table public.notifications  enable row level security;
alter table public.keep_alive     enable row level security;   -- tanpa kebijakan = tertutup

-- players
drop policy if exists players_read on public.players;
create policy players_read on public.players
  for select to anon, authenticated using (true);

drop policy if exists players_insert_self on public.players;
create policy players_insert_self on public.players
  for insert to authenticated
  with check (id = (select auth.uid()) and score = 0);

drop policy if exists players_host_update on public.players;
create policy players_host_update on public.players
  for update to authenticated
  using (public.is_host()) with check (public.is_host());

drop policy if exists players_host_delete on public.players;
create policy players_host_delete on public.players
  for delete to authenticated using (public.is_host());

-- player_private
drop policy if exists private_read on public.player_private;
create policy private_read on public.player_private
  for select to authenticated
  using (id = (select auth.uid()) or public.is_host());

drop policy if exists private_insert_self on public.player_private;
create policy private_insert_self on public.player_private
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists private_host_update on public.player_private;
create policy private_host_update on public.player_private
  for update to authenticated
  using (public.is_host()) with check (public.is_host());

drop policy if exists private_host_delete on public.player_private;
create policy private_host_delete on public.player_private
  for delete to authenticated using (public.is_host());

-- notifications
drop policy if exists notif_read on public.notifications;
create policy notif_read on public.notifications
  for select to authenticated using (true);

drop policy if exists notif_host_insert on public.notifications;
create policy notif_host_insert on public.notifications
  for insert to authenticated with check (public.is_host());

drop policy if exists notif_host_delete on public.notifications;
create policy notif_host_delete on public.notifications
  for delete to authenticated using (public.is_host());

-- ---------- 4. Izin tabel (RLS di atas yang membatasi isinya) ----------
grant select                         on public.players        to anon, authenticated;
grant insert, update, delete         on public.players        to authenticated;
grant select, insert, update, delete on public.player_private to authenticated;
grant select, insert, delete         on public.notifications  to authenticated;

-- ---------- 5. Fungsi ----------
-- Dipanggil GitHub Actions tiap beberapa jam supaya proyek tetap aktif.
create or replace function public.touch_keep_alive() returns timestamptz
language sql security definer set search_path = public as $$
  update public.keep_alive set last_ping = now() where id = 1 returning last_ping;
$$;
revoke all on function public.touch_keep_alive() from public;
grant execute on function public.touch_keep_alive() to anon, authenticated;

-- Hanya untuk halaman setup-check: pemain uji (nama diawali zz-uji-) menghapus dirinya sendiri.
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not exists (select 1 from public.players
                 where id = auth.uid() and name_key like 'zz-uji-%') then
    raise exception 'Hanya pemain uji (nama diawali zz-uji-) yang boleh menghapus dirinya sendiri';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_me() from public;
grant execute on function public.delete_me() to authenticated;

-- Host menghapus pemain beserta akun loginnya.
create or replace function public.host_delete_player(p_id uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_host() then raise exception 'Hanya Host'; end if;
  delete from auth.users where id = p_id;
end $$;
revoke all on function public.host_delete_player(uuid) from public;
grant execute on function public.host_delete_player(uuid) to authenticated;

-- ---------- 6. Realtime: perubahan tabel dikirim langsung ke HP peserta ----------
do $$
declare t text;
begin
  foreach t in array array['players', 'notifications'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
