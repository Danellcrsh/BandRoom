-- BandRoom: esquema inicial para Supabase PostgreSQL
-- Ejecuta este archivo desde SQL Editor de tu proyecto Supabase.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Músico',
  avatar_url text,
  primary_instrument text,
  bio text,
  created_at timestamptz not null default now()
);

create table if not exists public.bands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text default '',
  invite_code text not null unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.band_members (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'musician' check (role in ('admin', 'director', 'musician')),
  created_at timestamptz not null default now(),
  unique (band_id, user_id)
);

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  band_id uuid references public.bands(id) on delete cascade,
  name text not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  band_id uuid references public.bands(id) on delete cascade,
  folder_id uuid references public.folders(id) on delete set null,
  title text not null,
  composer text,
  bpm integer check (bpm is null or (bpm between 1 and 400)),
  time_signature text,
  musical_key text,
  instrument text,
  duration text,
  difficulty text check (difficulty is null or difficulty in ('Principiante', 'Intermedio', 'Avanzado')),
  reference_url text,
  score_url text,
  notes text,
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint public_songs_have_no_band check (visibility <> 'public' or band_id is null)
);

create table if not exists public.active_repertoire (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  status text not null default 'Por estudiar' check (status in ('Por estudiar', 'En preparación', 'En ensayo', 'Lista para presentación')),
  notes text,
  added_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (band_id, song_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  song_id uuid references public.songs(id) on delete set null,
  content text not null check (char_length(content) between 1 and 1000),
  kind text not null default 'message' check (kind in ('message', 'announcement')),
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  title text not null,
  event_date date not null,
  start_time time not null,
  end_time time,
  location text,
  description text,
  event_type text not null default 'Ensayo',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, song_id)
);

create table if not exists public.band_song_scores (
  band_id uuid not null references public.bands(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  part_key text not null default 'general',
  part_name text not null default 'General',
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  score_path text not null unique,
  file_name text not null,
  attached_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (band_id, song_id, part_key),
  constraint band_song_scores_part_key_check check (part_key ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  constraint band_song_scores_path_scope check (
    score_path ~* ('^' || band_id::text || '/' || song_id::text || '/[^/]+[.]pdf$')
  )
);

create table if not exists public.score_storage_orphan_candidates (
  id bigint generated by default as identity primary key,
  band_id uuid not null,
  song_id uuid not null,
  score_path text not null unique,
  detected_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'retained', 'cleaned')),
  resolved_at timestamptz,
  resolution_note text
);

create index if not exists band_members_user_idx on public.band_members(user_id);
create index if not exists band_members_band_idx on public.band_members(band_id);
create index if not exists songs_band_idx on public.songs(band_id);
create index if not exists band_song_scores_song_idx on public.band_song_scores(song_id);
create index if not exists messages_band_created_idx on public.messages(band_id, created_at);
create index if not exists events_band_date_idx on public.events(band_id, event_date);
create index if not exists repertoire_band_idx on public.active_repertoire(band_id);

-- Estas funciones SECURITY DEFINER consultan membresías sin provocar recursión de RLS.
create or replace function public.is_band_member(target_band uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.band_members bm
    where bm.band_id = target_band and bm.user_id = auth.uid()
  );
$$;

create or replace function public.has_band_role(target_band uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.band_members bm
    where bm.band_id = target_band
      and bm.user_id = auth.uid()
      and bm.role = any(allowed_roles)
  );
$$;

create or replace function public.shares_band_with(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.band_members mine
    join public.band_members theirs on theirs.band_id = mine.band_id
    where mine.user_id = auth.uid() and theirs.user_id = target_user
  );
$$;

create or replace function public.get_public_profile(target_user_id uuid)
returns table (
  id uuid,
  full_name text,
  avatar_url text,
  primary_instrument text,
  bio text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select p.id, p.full_name, p.avatar_url, p.primary_instrument, p.bio, p.created_at
  from public.profiles p
  where p.id = target_user_id
    and auth.uid() is not null;
$$;

revoke all on function public.get_public_profile(uuid) from public, anon;
grant execute on function public.get_public_profile(uuid) to authenticated;

create or replace function public.score_object_band_id(object_name text)
returns uuid
language plpgsql
stable
set search_path = public, storage
as $$
declare
  path_parts text[];
begin
  path_parts := storage.foldername(object_name);
  if coalesce(cardinality(path_parts), 0) <> 2
    or path_parts[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or path_parts[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then
    return null;
  end if;
  return path_parts[1]::uuid;
exception
  when invalid_text_representation then return null;
end;
$$;

create or replace function public.score_object_matches_song(object_name text, target_band uuid)
returns boolean
language plpgsql
stable
set search_path = public, storage
as $$
declare
  path_parts text[];
begin
  path_parts := storage.foldername(object_name);
  if coalesce(cardinality(path_parts), 0) <> 2
    or path_parts[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or path_parts[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or object_name !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+[.]pdf$'
    or target_band is null
    or public.score_object_band_id(object_name) is distinct from target_band
  then
    return false;
  end if;
  return exists (
    select 1
    from public.songs s
    where s.id::text = lower(path_parts[2])
      and (s.band_id = target_band or (s.band_id is null and s.visibility = 'public'))
  );
end;
$$;

-- Crear una banda y registrar al usuario actual como administrador.
create or replace function public.create_band(band_name text, band_description text default '')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_band_id uuid;
  new_code text;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  if length(trim(coalesce(band_name, ''))) < 2 then raise exception 'El nombre debe tener al menos 2 caracteres.'; end if;
  new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.bands (name, description, invite_code, created_by)
  values (trim(band_name), coalesce(trim(band_description), ''), new_code, auth.uid())
  returning id into new_band_id;
  insert into public.band_members (band_id, user_id, role)
  values (new_band_id, auth.uid(), 'admin');
  return new_band_id;
end;
$$;

-- Unirse mediante código. El código se entrega fuera de la aplicación por el administrador.
create or replace function public.join_band(invite_code_input text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  found_band_id uuid;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  select id into found_band_id from public.bands
  where invite_code = upper(trim(invite_code_input));
  if found_band_id is null then raise exception 'Código de invitación no válido.'; end if;
  insert into public.band_members (band_id, user_id, role)
  values (found_band_id, auth.uid(), 'musician')
  on conflict (band_id, user_id) do nothing;
  return found_band_id;
end;
$$;

-- El código solo se consulta mediante esta RPC y únicamente por el creador real.
create or replace function public.get_creator_band_invite_code(target_band_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  band_invite_code text;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;

  select b.invite_code into band_invite_code
  from public.bands b
  where b.id = target_band_id
    and b.created_by = auth.uid();

  if band_invite_code is null then
    raise exception 'No tienes permiso para consultar este código de invitación.';
  end if;

  return band_invite_code;
end;
$$;

grant execute on function public.is_band_member(uuid) to authenticated;
grant execute on function public.has_band_role(uuid, text[]) to authenticated;
grant execute on function public.shares_band_with(uuid) to authenticated;
revoke all on function public.score_object_band_id(text) from public, anon;
revoke all on function public.score_object_matches_song(text, uuid) from public, anon;
grant execute on function public.score_object_band_id(text) to authenticated;
grant execute on function public.score_object_matches_song(text, uuid) to authenticated;
grant execute on function public.create_band(text, text) to authenticated;
grant execute on function public.join_band(text) to authenticated;
revoke all on function public.get_creator_band_invite_code(uuid) from public, anon, authenticated;
grant execute on function public.get_creator_band_invite_code(uuid) to authenticated;

-- Crear perfil al registrar un usuario.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1), 'Músico'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Activar Row Level Security.
alter table public.profiles enable row level security;
alter table public.bands enable row level security;
alter table public.band_members enable row level security;
alter table public.folders enable row level security;
alter table public.songs enable row level security;
alter table public.active_repertoire enable row level security;
alter table public.messages enable row level security;
alter table public.events enable row level security;
alter table public.favorites enable row level security;
alter table public.band_song_scores enable row level security;
alter table public.score_storage_orphan_candidates enable row level security;
revoke all on public.score_storage_orphan_candidates from public, anon, authenticated;

-- Perfiles: el usuario administra el suyo y los integrantes de sus bandas pueden ver datos básicos.
drop policy if exists "profiles_read_related" on public.profiles;
create policy "profiles_read_related" on public.profiles for select to authenticated
using (id = auth.uid() or public.shares_band_with(id));
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());

-- Bandas y membresías.
drop policy if exists "bands_read_members" on public.bands;
create policy "bands_read_members" on public.bands for select to authenticated
using (public.is_band_member(id));
drop policy if exists "bands_update_admin" on public.bands;
create policy "bands_update_admin" on public.bands for update to authenticated
using (public.has_band_role(id, array['admin'])) with check (public.has_band_role(id, array['admin']));
drop policy if exists "bands_delete_admin" on public.bands;
create policy "bands_delete_admin" on public.bands for delete to authenticated
using (public.has_band_role(id, array['admin']));

-- No permitir que las consultas de filas de bandas expongan invite_code.
revoke select on table public.bands from public, anon, authenticated;
grant select (id, name, description, created_by, created_at) on table public.bands to authenticated;

drop policy if exists "members_read_same_band" on public.band_members;
create policy "members_read_same_band" on public.band_members for select to authenticated
using (public.is_band_member(band_id));
drop policy if exists "members_leave_own" on public.band_members;
create policy "members_leave_own" on public.band_members for delete to authenticated
using (user_id = auth.uid() or public.has_band_role(band_id, array['admin']));

-- Carpetas.
drop policy if exists "folders_read_public_or_member" on public.folders;
create policy "folders_read_public_or_member" on public.folders for select to authenticated
using (band_id is null or public.is_band_member(band_id));
drop policy if exists "folders_insert_owner" on public.folders;
create policy "folders_insert_owner" on public.folders for insert to authenticated
with check (created_by = auth.uid() and (band_id is null or public.is_band_member(band_id)));
drop policy if exists "folders_manage_owner_or_admin" on public.folders;
create policy "folders_manage_owner_or_admin" on public.folders for all to authenticated
using (created_by = auth.uid() or (band_id is not null and public.has_band_role(band_id, array['admin', 'director'])))
with check (created_by = auth.uid() or (band_id is not null and public.has_band_role(band_id, array['admin', 'director'])));

-- Canciones públicas o privadas de una banda.
drop policy if exists "songs_read_visible" on public.songs;
create policy "songs_read_visible" on public.songs for select to authenticated
using ((visibility = 'public' and band_id is null) or (band_id is not null and public.is_band_member(band_id)));
drop policy if exists "songs_read_public_anon" on public.songs;
create policy "songs_read_public_anon" on public.songs for select to anon
using (visibility = 'public' and band_id is null);
grant usage on schema public, storage to anon;
revoke all on public.songs from public, anon;
grant select on public.songs to authenticated;
grant select (id, band_id, title, composer, bpm, time_signature, musical_key,
  instrument, difficulty, reference_url, visibility, created_by, created_at)
on public.songs to anon;
drop policy if exists "songs_insert_member" on public.songs;
create policy "songs_insert_member" on public.songs for insert to authenticated
with check (created_by = auth.uid() and (band_id is null or public.is_band_member(band_id)));
drop policy if exists "songs_update_owner_or_leader" on public.songs;
create policy "songs_update_owner_or_leader" on public.songs for update to authenticated
using (created_by = auth.uid() or (band_id is not null and public.has_band_role(band_id, array['admin', 'director'])))
with check (created_by = auth.uid() or (band_id is not null and public.has_band_role(band_id, array['admin', 'director'])));
drop policy if exists "songs_delete_owner_or_leader" on public.songs;
create policy "songs_delete_owner_or_leader" on public.songs for delete to authenticated
using (created_by = auth.uid() or (band_id is not null and public.has_band_role(band_id, array['admin', 'director'])));

-- Partituras: cada banda mantiene su propia relación y solo sus líderes la administran.
drop policy if exists "band_song_scores_read_members" on public.band_song_scores;
create policy "band_song_scores_read_members" on public.band_song_scores for select to authenticated
using (
  exists (
    select 1 from public.songs s
    where s.id = band_song_scores.song_id
      and (
        public.is_band_member(band_song_scores.band_id)
        and (
          s.band_id = band_song_scores.band_id
          or (s.band_id is null and s.visibility = 'public')
        )
      )
  )
);
drop policy if exists "band_song_scores_read_public" on public.band_song_scores;
create policy "band_song_scores_read_public" on public.band_song_scores for select to anon, authenticated
using (
  visibility = 'public'
  and exists (
    select 1 from public.songs s
    where s.id = band_song_scores.song_id
      and s.visibility = 'public'
      and s.band_id is null
  )
);
drop policy if exists "band_song_scores_insert_leaders" on public.band_song_scores;
create policy "band_song_scores_insert_leaders" on public.band_song_scores for insert to authenticated
with check (
  public.has_band_role(band_id, array['admin', 'director'])
  and attached_by = auth.uid()
  and exists (
    select 1 from public.songs s
    where s.id = band_song_scores.song_id
      and (s.band_id = band_song_scores.band_id or (s.band_id is null and s.visibility = 'public'))
  )
);
drop policy if exists "band_song_scores_update_leaders" on public.band_song_scores;
create policy "band_song_scores_update_leaders" on public.band_song_scores for update to authenticated
using (
  public.has_band_role(band_id, array['admin', 'director'])
  and exists (
    select 1 from public.songs s
    where s.id = band_song_scores.song_id
      and (s.band_id = band_song_scores.band_id or (s.band_id is null and s.visibility = 'public'))
  )
)
with check (
  public.has_band_role(band_id, array['admin', 'director'])
  and attached_by = auth.uid()
  and exists (
    select 1 from public.songs s
    where s.id = band_song_scores.song_id
      and (s.band_id = band_song_scores.band_id or (s.band_id is null and s.visibility = 'public'))
  )
);
drop policy if exists "band_song_scores_delete_leaders" on public.band_song_scores;
create policy "band_song_scores_delete_leaders" on public.band_song_scores for delete to authenticated
using (
  public.has_band_role(band_id, array['admin', 'director'])
  and exists (
    select 1 from public.songs s
    where s.id = band_song_scores.song_id
      and (s.band_id = band_song_scores.band_id or (s.band_id is null and s.visibility = 'public'))
  )
);
grant select, insert, update, delete on public.band_song_scores to authenticated;
revoke all on public.band_song_scores from public, anon;
grant select (band_id, song_id, part_key, part_name, visibility, score_path, file_name, updated_at)
on public.band_song_scores to anon;

create or replace function public.track_deleted_band_song_score()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if not exists (
    select 1 from public.band_song_scores bss
    where bss.score_path = old.score_path
  ) then
    insert into public.score_storage_orphan_candidates (band_id, song_id, score_path)
    values (old.band_id, old.song_id, old.score_path)
    on conflict (score_path) do update
      set detected_at = excluded.detected_at,
          status = 'pending',
          resolved_at = null,
          resolution_note = null;
  end if;
  return old;
end;
$$;
revoke all on function public.track_deleted_band_song_score() from public, anon, authenticated;

create or replace function public.track_replaced_band_song_score()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if old.score_path is distinct from new.score_path
    and not exists (
      select 1 from public.band_song_scores bss
      where bss.score_path = old.score_path
    )
  then
    insert into public.score_storage_orphan_candidates (band_id, song_id, score_path)
    values (old.band_id, old.song_id, old.score_path)
    on conflict (score_path) do update
      set detected_at = excluded.detected_at,
          status = 'pending',
          resolved_at = null,
          resolution_note = null;
  end if;
  return new;
end;
$$;
revoke all on function public.track_replaced_band_song_score() from public, anon, authenticated;

drop trigger if exists band_song_scores_track_orphans on public.band_song_scores;
create trigger band_song_scores_track_orphans
after delete on public.band_song_scores
for each row execute function public.track_deleted_band_song_score();

drop trigger if exists band_song_scores_track_replaced_score on public.band_song_scores;
create trigger band_song_scores_track_replaced_score
after update of score_path on public.band_song_scores
for each row
when (old.score_path is distinct from new.score_path)
execute function public.track_replaced_band_song_score();

create or replace function public.track_deleted_song_legacy_score()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  score_path text;
  path_parts text[];
  score_band uuid;
begin
  if nullif(btrim(old.score_url), '') is null then return old; end if;
  if old.band_id is null and old.visibility <> 'public' then return old; end if;

  if left(old.score_url, length('storage://scores/')) = 'storage://scores/' then
    score_path := substr(old.score_url, length('storage://scores/') + 1);
  else
    score_path := (regexp_match(
      old.score_url,
      '/storage/v1/object/(public|sign|authenticated)/scores/([^?]+)'
    ))[2];
  end if;

  if score_path is null
    or score_path !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+[.]pdf$'
  then
    return old;
  end if;

  path_parts := storage.foldername(score_path);
  if coalesce(cardinality(path_parts), 0) <> 2
    or lower(path_parts[2]) <> old.id::text
    or (old.band_id is not null and lower(path_parts[1]) <> old.band_id::text)
  then
    return old;
  end if;

  score_band := path_parts[1]::uuid;
  insert into public.score_storage_orphan_candidates (band_id, song_id, score_path)
  values (score_band, old.id, score_path)
  on conflict (score_path) do update
    set detected_at = excluded.detected_at,
        status = 'pending',
        resolved_at = null,
        resolution_note = null;
  return old;
exception
  when invalid_text_representation then return old;
end;
$$;
revoke all on function public.track_deleted_song_legacy_score() from public, anon, authenticated;

create or replace function public.track_deleted_band_score_objects()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  insert into public.score_storage_orphan_candidates (band_id, song_id, score_path)
  select old.id, (storage.foldername(o.name))[2]::uuid, o.name
  from storage.objects o
  where o.bucket_id = 'scores'
    and o.name like old.id::text || '/%'
    and o.name ~* (
      '^' || old.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+[.]pdf$'
    )
    and not exists (
      select 1 from public.band_song_scores bss where bss.score_path = o.name
    )
  on conflict (score_path) do update
    set detected_at = excluded.detected_at,
        status = 'pending',
        resolved_at = null,
        resolution_note = null;
  return old;
end;
$$;
revoke all on function public.track_deleted_band_score_objects() from public, anon, authenticated;

drop trigger if exists songs_track_legacy_score_orphans on public.songs;
create trigger songs_track_legacy_score_orphans
after delete on public.songs
for each row execute function public.track_deleted_song_legacy_score();

drop trigger if exists bands_track_score_orphans on public.bands;
create trigger bands_track_score_orphans
after delete on public.bands
for each row execute function public.track_deleted_band_score_objects();

-- Repertorio.
drop policy if exists "repertoire_read_members" on public.active_repertoire;
create policy "repertoire_read_members" on public.active_repertoire for select to authenticated
using (public.is_band_member(band_id));
drop policy if exists "repertoire_manage_leaders" on public.active_repertoire;
create policy "repertoire_manage_leaders" on public.active_repertoire for all to authenticated
using (public.has_band_role(band_id, array['admin', 'director']))
with check (public.has_band_role(band_id, array['admin', 'director']) and added_by = auth.uid());

-- Mensajes: todos los integrantes pueden leer y publicar; cada usuario elimina sus mensajes.
drop policy if exists "messages_read_members" on public.messages;
create policy "messages_read_members" on public.messages for select to authenticated
using (public.is_band_member(band_id));
drop policy if exists "messages_insert_members" on public.messages;
create policy "messages_insert_members" on public.messages for insert to authenticated
with check (user_id = auth.uid() and public.is_band_member(band_id));
drop policy if exists "messages_delete_own_or_admin" on public.messages;
create policy "messages_delete_own_or_admin" on public.messages for delete to authenticated
using (user_id = auth.uid() or public.has_band_role(band_id, array['admin', 'director']));

-- Eventos: integrantes consultan; líderes crean/actualizan/eliminan.
drop policy if exists "events_read_members" on public.events;
create policy "events_read_members" on public.events for select to authenticated
using (public.is_band_member(band_id));
drop policy if exists "events_insert_leaders" on public.events;
create policy "events_insert_leaders" on public.events for insert to authenticated
with check (created_by = auth.uid() and public.has_band_role(band_id, array['admin', 'director']));
drop policy if exists "events_update_leaders" on public.events;
create policy "events_update_leaders" on public.events for update to authenticated
using (public.has_band_role(band_id, array['admin', 'director'])) with check (public.has_band_role(band_id, array['admin', 'director']));
drop policy if exists "events_delete_leaders" on public.events;
create policy "events_delete_leaders" on public.events for delete to authenticated
using (public.has_band_role(band_id, array['admin', 'director']));

-- Favoritos privados por usuario.
drop policy if exists "favorites_own" on public.favorites;
create policy "favorites_own" on public.favorites for all to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Realtime para mensajes y eventos.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then alter publication supabase_realtime add table public.messages; end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'events'
  ) then alter publication supabase_realtime add table public.events; end if;
end $$;

-- Fin del esquema inicial.

-- Almacenamiento de partituras PDF. Ejecutar también en proyectos ya creados.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scores', 'scores', false, 8388608, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 8388608, allowed_mime_types = array['application/pdf'];

drop policy if exists "scores_read_band_members" on storage.objects;
create policy "scores_read_band_members" on storage.objects for select to authenticated
using (
  bucket_id = 'scores'
  and exists (
    select 1
    from public.band_song_scores bss
    join public.songs s on s.id = bss.song_id
    where bss.score_path = name
      and public.is_band_member(bss.band_id)
      and (
        s.band_id = bss.band_id
        or (s.band_id is null and s.visibility = 'public')
      )
  )
);
drop policy if exists "scores_read_public_parts" on storage.objects;
create policy "scores_read_public_parts" on storage.objects for select to anon, authenticated
using (
  bucket_id = 'scores'
  and exists (
    select 1
    from public.band_song_scores bss
    join public.songs s on s.id = bss.song_id
    where bss.score_path = name
      and bss.visibility = 'public'
      and s.visibility = 'public'
      and s.band_id is null
  )
);
grant select on storage.objects to anon;
drop policy if exists "scores_upload_band_members" on storage.objects;
drop policy if exists "scores_upload_band_leaders" on storage.objects;
create policy "scores_upload_band_leaders" on storage.objects for insert to authenticated
with check (
  bucket_id = 'scores'
  and public.has_band_role(public.score_object_band_id(name), array['admin', 'director'])
  and public.score_object_matches_song(name, public.score_object_band_id(name))
);
drop policy if exists "scores_update_band_leaders_or_owner" on storage.objects;
drop policy if exists "scores_update_band_leaders" on storage.objects;
create policy "scores_update_band_leaders" on storage.objects for update to authenticated
using (
  bucket_id = 'scores'
  and public.has_band_role(public.score_object_band_id(name), array['admin', 'director'])
  and public.score_object_matches_song(name, public.score_object_band_id(name))
)
with check (
  bucket_id = 'scores'
  and public.has_band_role(public.score_object_band_id(name), array['admin', 'director'])
  and public.score_object_matches_song(name, public.score_object_band_id(name))
);
drop policy if exists "scores_delete_band_leaders_or_owner" on storage.objects;
drop policy if exists "scores_delete_band_leaders" on storage.objects;
create policy "scores_delete_band_leaders" on storage.objects for delete to authenticated
using (
  bucket_id = 'scores'
  and public.has_band_role(public.score_object_band_id(name), array['admin', 'director'])
  and public.score_object_matches_song(name, public.score_object_band_id(name))
);

notify pgrst, 'reload schema';
