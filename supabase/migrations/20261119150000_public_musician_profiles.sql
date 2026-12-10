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

notify pgrst, 'reload schema';
