-- Packs belong to the person who designs them (their pack collection).
-- A league's creator chooses which of their packs the league's players can open.
-- Existing league packs move to the league creator's collection and stay chosen.

-- 1. Owner on every pack type.
alter table public.pack_types add column owner_id uuid references public.profiles (id) on delete cascade;
update public.pack_types pt set owner_id = l.creator_id from public.leagues l where l.id = pt.league_id;
alter table public.pack_types alter column owner_id set not null, alter column owner_id set default auth.uid();
create index on public.pack_types (owner_id);

-- 2. Which packs each league uses.
create table public.league_pack_types (
  league_id uuid not null references public.leagues (id) on delete cascade,
  pack_type_id uuid not null references public.pack_types (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (league_id, pack_type_id)
);
create index on public.league_pack_types (pack_type_id);

insert into public.league_pack_types (league_id, pack_type_id)
select pt.league_id, pt.id
from public.pack_types pt join public.leagues l on l.id = pt.league_id
where not (coalesce(l.settings -> 'disabledPackTypes', '[]') ? pt.id::text);

update public.leagues set settings = settings - 'disabledPackTypes';

-- 3. Remove the old league-based rules, then the column.
drop policy "members see pack types" on public.pack_types;
drop policy "creator designs packs during setup" on public.pack_types;
drop policy "members see pack cards" on public.pack_type_cards;
drop policy "creator edits pack cards during setup" on public.pack_type_cards;
drop function public.save_pack_type(uuid, uuid, jsonb);
drop function public.pack_type_league(uuid);
alter table public.pack_types drop column league_id;

-- 4. New rules.
create function public.owns_pack(pt uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pack_types where id = pt and owner_id = auth.uid())
$$;

-- You see your own packs, and the packs chosen for leagues you're in.
create function public.can_see_pack(pt uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.owns_pack(pt) or exists (
    select 1 from public.league_pack_types lpt
    where lpt.pack_type_id = pt and public.is_league_member(lpt.league_id))
$$;

create policy "see your packs and your leagues' packs" on public.pack_types
  for select to authenticated using (owner_id = auth.uid() or public.can_see_pack(id));
create policy "create your own packs" on public.pack_types
  for insert to authenticated with check (owner_id = auth.uid());
create policy "edit your own packs" on public.pack_types
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "delete your own packs" on public.pack_types
  for delete to authenticated using (owner_id = auth.uid());

create policy "see cards of packs you can see" on public.pack_type_cards
  for select to authenticated using (public.can_see_pack(pack_type_id));
create policy "edit cards of your own packs" on public.pack_type_cards
  for all to authenticated using (public.owns_pack(pack_type_id)) with check (public.owns_pack(pack_type_id));

alter table public.league_pack_types enable row level security;
create policy "members see the league's packs" on public.league_pack_types
  for select to authenticated using (public.is_league_member(league_id) or public.is_league_creator(league_id));
-- During setup, the creator chooses from their own collection.
create policy "creator adds own packs during setup" on public.league_pack_types
  for insert to authenticated
  with check (public.is_league_creator(league_id) and public.league_in_setup(league_id) and public.owns_pack(pack_type_id));
create policy "creator removes packs during setup" on public.league_pack_types
  for delete to authenticated using (public.is_league_creator(league_id) and public.league_in_setup(league_id));

-- Save one whole pack (settings + card list) in one transaction, as the caller.
create function public.save_pack_type(p_id uuid, p_pack jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid uuid := p_id;
begin
  if pid is null then
    insert into public.pack_types (name, size, odds, cover_art, cover_artist, position)
    values (p_pack ->> 'name', (p_pack ->> 'size')::int, p_pack -> 'odds',
            p_pack -> 'cover' ->> 'art', p_pack -> 'cover' ->> 'artist',
            coalesce((select max(position) + 1 from public.pack_types where owner_id = auth.uid()), 0))
    returning id into pid;
  else
    update public.pack_types
       set name = p_pack ->> 'name', size = (p_pack ->> 'size')::int, odds = p_pack -> 'odds',
           cover_art = p_pack -> 'cover' ->> 'art', cover_artist = p_pack -> 'cover' ->> 'artist'
     where id = pid and owner_id = auth.uid();
    if not found then raise exception 'You can''t edit this pack.'; end if;
  end if;

  insert into public.cards (name, img)
  select distinct on (c.name) c.name, c.img
  from jsonb_to_recordset(coalesce(p_pack -> 'cards', '[]')) as c(name text, img text)
  on conflict do nothing;

  delete from public.pack_type_cards where pack_type_id = pid;
  insert into public.pack_type_cards (pack_type_id, card_name, rarity, position)
  select distinct on (c.name) pid, c.name, c.rarity, c.n
  from rows from (jsonb_to_recordset(coalesce(p_pack -> 'cards', '[]')) as (name text, rarity text))
       with ordinality as c(name, rarity, n)
  order by c.name, c.n;
  return pid;
end $$;

-- 5. Access for the app's roles (row-level security above still applies).
grant select, insert, delete on public.league_pack_types to authenticated;
revoke execute on function public.owns_pack(uuid), public.can_see_pack(uuid), public.save_pack_type(uuid, jsonb) from public, anon;
grant execute on function public.owns_pack(uuid), public.can_see_pack(uuid), public.save_pack_type(uuid, jsonb) to authenticated;
