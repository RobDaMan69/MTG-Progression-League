-- Default packs: every pack of one account (the site owner's) is shown to every
-- player, live: they see the owner's current version, never a copy, so edits
-- show up for everyone straight away. Only the owner can edit them. League
-- creators can choose them for a league like their own packs; a league still
-- copies its packs when it starts, so edits never change a league in progress.
--
-- The owner defaults to whoever owns the featured home pack (site_config.home_pack).
-- To pick a different account, run in the SQL Editor:
--   update public.site_config set default_packs_owner = (select owner_id from public.pack_types where id = '<one of their pack ids>');
-- To turn default packs off:
--   update public.site_config set default_packs_owner = null;

alter table public.site_config add column default_packs_owner uuid references public.profiles (id) on delete set null;
update public.site_config
   set default_packs_owner = (select owner_id from public.pack_types where id = home_pack)
 where default_packs_owner is null;

create function public.default_packs_owner() returns uuid
language sql stable security definer set search_path = '' as $$
  select default_packs_owner from public.site_config
$$;

create function public.is_default_pack(pt uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pack_types p join public.site_config s on s.default_packs_owner = p.owner_id where p.id = pt)
$$;

-- Everyone signed in can see default packs and their cards.
create or replace function public.can_see_pack(pt uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.owns_pack(pt) or public.is_default_pack(pt) or exists (
    select 1 from public.league_pack_types lpt
    where lpt.pack_type_id = pt and public.is_league_member(lpt.league_id))
$$;

-- League creators may choose default packs as well as their own.
drop policy "creator adds own packs during setup" on public.league_pack_types;
create policy "creator adds own or default packs during setup" on public.league_pack_types
  for insert to authenticated
  with check (public.is_league_creator(league_id) and public.league_in_setup(league_id)
              and (public.owns_pack(pack_type_id) or public.is_default_pack(pack_type_id)));

-- The default packs (empty for the owner, whose packs are already theirs).
-- Runs as the caller, so row-level security still decides what's returned.
create function public.default_packs() returns setof public.pack_types
language sql stable security invoker set search_path = '' as $$
  select p.* from public.pack_types p
   where p.owner_id = public.default_packs_owner() and p.owner_id is distinct from auth.uid()
   order by p.position, p.created_at
$$;

revoke execute on function public.default_packs_owner(), public.is_default_pack(uuid), public.default_packs() from public, anon;
grant execute on function public.default_packs_owner(), public.is_default_pack(uuid), public.default_packs() to authenticated;
