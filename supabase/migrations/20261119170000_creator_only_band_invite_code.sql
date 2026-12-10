-- Evitar que los miembros lean directamente el código de invitación.
revoke select on table public.bands from public, anon, authenticated;

grant select (id, name, description, created_by, created_at)
on table public.bands to authenticated;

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
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  select b.invite_code
  into band_invite_code
  from public.bands b
  where b.id = target_band_id
    and (
      b.created_by = auth.uid()
      or public.has_band_role(b.id, ARRAY['admin']::text[])
    );

  if band_invite_code is null then
    raise exception 'No tienes permiso para consultar este código de invitación.';
  end if;

  return band_invite_code;
end;
$$;

revoke all on function public.get_creator_band_invite_code(uuid)
from public, anon, authenticated;

grant execute on function public.get_creator_band_invite_code(uuid)
to authenticated;

notify pgrst, 'reload schema';