-- Apply first to the existing Antevisan project, after verifying its existing
-- invite tables, admin policies, UUID resolver and grants; schema-only, no row changes.
begin;
set local lock_timeout = '3s';
alter table public.community_invite_settings
  add column if not exists event_date date,
  add column if not exists event_time time without time zone;
alter table public.community_invite_links
  add column if not exists event_date date,
  add column if not exists event_time time without time zone,
  add column if not exists public_slug text;
alter table public.community_invite_settings
  add constraint community_invite_settings_event_pair
  check ((event_date is null) = (event_time is null));
alter table public.community_invite_links
  add constraint community_invite_links_event_pair
  check ((event_date is null) = (event_time is null)),
  add constraint community_invite_links_public_slug_format
  check (public_slug is null or (
    length(public_slug) between 3 and 80
    and public_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and public_slug !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    and event_date is not null and event_time is not null
  ));
create unique index community_invite_links_public_slug_unique
  on public.community_invite_links(public_slug) where public_slug is not null;
-- Keep published aliases stable; an administrator can still edit name, date,
-- time or destination. Existing UUIDs and the original RPC are untouched.
create function public.community_invite_keep_public_slug_v2()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if old.public_slug is not null and new.public_slug is distinct from old.public_slug then
    raise exception 'O endereço de um convite publicado não pode ser alterado.';
  end if;
  return new;
end;
$$;
revoke execute on function public.community_invite_keep_public_slug_v2() from public;
create trigger community_invite_keep_public_slug_v2
before update of public_slug on public.community_invite_links
for each row execute function public.community_invite_keep_public_slug_v2();

grant update (event_date,event_time) on public.community_invite_settings to authenticated;
grant insert (public_slug,event_date,event_time), update (public_slug,event_date,event_time) on public.community_invite_links to authenticated;

-- Like the existing public UUID lookup, only resolve ONE public invitation by
-- its exact key. No list, IDs of other records, or private data are exposed.
-- This narrow public read intentionally bypasses table RLS; admin writes retain
-- the existing policies and authentication. Null means the public primary invitation.
create function public.community_invite_public_v2(invite_key text)
returns table(inviter text, button_url text, event_date date,event_time time without time zone)
language sql stable security definer set search_path = '' as $$
  select s.inviter::text, s.button_url::text, s.event_date, s.event_time
  from public.community_invite_settings s
  where invite_key is null and s.id = 1
  union all
  select l.inviter::text,l.button_url::text,l.event_date,l.event_time
  from public.community_invite_links l
  where invite_key is not null and length(invite_key) between 3 and 80
    and (l.slug::text=lower(invite_key) or l.public_slug=invite_key)
  limit 1;
$$;
revoke all on function public.community_invite_public_v2(text) from public;
grant execute on function public.community_invite_public_v2(text) to anon,authenticated;
notify pgrst, 'reload schema';
commit;
