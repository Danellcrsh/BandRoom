-- Convierte band_song_scores en una tabla de múltiples partes por canción.
-- Los registros existentes quedan conservados como la parte predeterminada "General".

alter table public.band_song_scores
  add column if not exists part_key text,
  add column if not exists part_name text;

update public.band_song_scores
set part_key = 'general'
where nullif(btrim(part_key), '') is null;

update public.band_song_scores
set part_name = 'General'
where nullif(btrim(part_name), '') is null;

alter table public.band_song_scores
  alter column part_key set default 'general',
  alter column part_key set not null,
  alter column part_name set default 'General',
  alter column part_name set not null;

alter table public.band_song_scores
  drop constraint if exists band_song_scores_pkey;

alter table public.band_song_scores
  add constraint band_song_scores_pkey
  primary key (band_id, song_id, part_key);

alter table public.band_song_scores
  drop constraint if exists band_song_scores_part_key_check;
alter table public.band_song_scores
  add constraint band_song_scores_part_key_check
  check (part_key ~ '^[a-z0-9][a-z0-9_-]{0,63}$');

create index if not exists band_song_scores_song_idx
  on public.band_song_scores(song_id);
create index if not exists band_song_scores_band_song_idx
  on public.band_song_scores(band_id, song_id);

notify pgrst, 'reload schema';
