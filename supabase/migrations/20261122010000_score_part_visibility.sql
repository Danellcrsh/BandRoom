
-- Agrega visibilidad explícita por parte sin cambiar el PDF ni su ruta.
-- Las partes nuevas y existentes permanecen privadas salvo decisión explícita.

alter table public.band_song_scores
  add column if not exists visibility text;

update public.band_song_scores
set visibility = 'private'
where nullif(btrim(visibility), '') is null;

alter table public.band_song_scores
  alter column visibility set default 'private',
  alter column visibility set not null;

alter table public.band_song_scores
  drop constraint if exists band_song_scores_visibility_check;

alter table public.band_song_scores
  add constraint band_song_scores_visibility_check
  check (visibility in ('private', 'public'));

-- Acceso al esquema para consultas públicas.
grant usage on schema public, storage to anon;

-- Retirar permisos generales de anon y PUBLIC.
-- No modifica los permisos de authenticated.
revoke all privileges on table public.songs from public, anon;
revoke all privileges on table public.band_song_scores from public, anon;
revoke all privileges on table storage.objects from public, anon;

-- Retirar también permisos por columna, que un REVOKE de tabla
-- no necesariamente elimina.
-- Se consultan las columnas reales para no depender de una lista fija.
do $$
declare
  v_table record;
  v_column record;
  v_privilege text;
  v_grantee text;
  v_grantee_sql text;
begin
  for v_table in
    select *
    from (values
      ('public', 'songs'),
      ('public', 'band_song_scores'),
      ('storage', 'objects')
    ) as t(schema_name, table_name)
  loop
    for v_column in
      select column_name
      from information_schema.columns
      where table_schema = v_table.schema_name
        and table_name = v_table.table_name
    loop
      foreach v_privilege in array array[
        'SELECT', 'INSERT', 'UPDATE', 'REFERENCES'
      ]
      loop
        foreach v_grantee in array array['anon', 'PUBLIC']
        loop
          if v_grantee = 'PUBLIC' then
            v_grantee_sql := 'PUBLIC';
          else
            v_grantee_sql := quote_ident(v_grantee);
          end if;

          execute format(
            'REVOKE %s (%I) ON TABLE %I.%I FROM %s',
            v_privilege,
            v_column.column_name,
            v_table.schema_name,
            v_table.table_name,
            v_grantee_sql
          );
        end loop;
      end loop;
    end loop;
  end loop;
end;
$$;

-- Canciones públicas globales: solo se exponen los campos necesarios.
grant select (
  id, band_id, title, composer, bpm, time_signature,
  musical_key, instrument, difficulty, visibility,
  created_by, created_at
) on public.songs to anon;

grant select on public.songs to authenticated;

drop policy if exists "songs_read_public_anon" on public.songs;

create policy "songs_read_public_anon"
on public.songs
for select
to anon
using (
  visibility = 'public'
  and band_id is null
);

-- Los miembros pueden consultar las partes asociadas a su banda,
-- incluso si son privadas y la canción es global.
drop policy if exists "band_song_scores_read_members"
on public.band_song_scores;

create policy "band_song_scores_read_members"
on public.band_song_scores
for select
to authenticated
using (
  exists (
    select 1
    from public.songs s
    where s.id = band_song_scores.song_id
      and public.is_band_member(band_song_scores.band_id)
      and (
        s.band_id = band_song_scores.band_id
        or (
          s.band_id is null
          and s.visibility = 'public'
        )
      )
  )
);

-- Los usuarios anónimos y autenticados pueden consultar
-- únicamente partes públicas de canciones públicas globales.
drop policy if exists "band_song_scores_read_public"
on public.band_song_scores;

create policy "band_song_scores_read_public"
on public.band_song_scores
for select
to anon, authenticated
using (
  visibility = 'public'
  and exists (
    select 1
    from public.songs s
    where s.id = band_song_scores.song_id
      and s.visibility = 'public'
      and s.band_id is null
  )
);

-- Permisos mínimos para consultar las partes públicas.
grant select (
  band_id, song_id, part_key, part_name,
  visibility, score_path, file_name, updated_at
) on public.band_song_scores to anon;

grant select, insert, update, delete
on public.band_song_scores to authenticated;

-- Storage: los miembros consultan las partes asociadas a su banda.
drop policy if exists "scores_read_band_members"
on storage.objects;

create policy "scores_read_band_members"
on storage.objects
for select
to authenticated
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
        or (
          s.band_id is null
          and s.visibility = 'public'
        )
      )
  )
);

-- Storage: acceso público únicamente a PDFs marcados como públicos
-- y asociados a canciones públicas globales.
drop policy if exists "scores_read_public_parts"
on storage.objects;

create policy "scores_read_public_parts"
on storage.objects
for select
to anon, authenticated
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

-- Storage necesita SELECT para comprobar las políticas RLS
-- al generar enlaces firmados. El bucket sigue siendo privado.
grant select on storage.objects to anon;

update storage.buckets
set public = false
where id = 'scores';

notify pgrst, 'reload schema';
