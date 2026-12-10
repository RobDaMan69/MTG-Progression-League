-- Step 2: profiles, leagues, players, pack types and the card cache.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
--
-- Security model: the app only ever uses the public (publishable) key, so
-- every rule lives here, in row-level security and in functions.

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(new.raw_user_meta_data -> 'custom_claims' ->> 'global_name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Player'), 40))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Anyone who signed in before this script ran.
insert into public.profiles (id, display_name)
select id, left(coalesce(nullif(split_part(coalesce(email, ''), '@', 1), ''), 'Player'), 40)
from auth.users
on conflict (id) do nothing;

-- ----------------------------------------------------------------- leagues
create function public.new_invite_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, 8)
$$;

create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  creator_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- setup -> active -> complete. Rounds and their own states arrive in step 3.
  status text not null default 'setup' check (status in ('setup', 'active', 'complete')),
  invite_code text not null unique default public.new_invite_code(),
  -- Every league rule. Shape and defaults: lib/settings.ts.
  settings jsonb not null default '{}' check (jsonb_typeof(settings) = 'object'),
  created_at timestamptz not null default now(),
  started_at timestamptz
);

create table public.league_players (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index on public.league_players (user_id);

-- Helpers for policies. security definer so policies don't recurse.
create function public.is_league_member(l uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.league_players where league_id = l and user_id = auth.uid())
$$;

create function public.is_league_creator(l uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.leagues where id = l and creator_id = auth.uid())
$$;

create function public.league_in_setup(l uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.leagues where id = l and status = 'setup')
$$;

-- The creator is always a player.
create function public.add_creator_as_player() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.league_players (league_id, user_id) values (new.id, new.creator_id);
  return new;
end $$;

create trigger on_league_created
  after insert on public.leagues
  for each row execute function public.add_creator_as_player();

-- What someone holding an invite code may see before joining.
create function public.league_preview(code text)
returns table (id uuid, name text, creator_name text, players bigint, max_players int, status text)
language sql stable security definer set search_path = '' as $$
  select l.id, l.name, p.display_name,
         (select count(*) from public.league_players lp where lp.league_id = l.id),
         nullif(l.settings ->> 'maxPlayers', '')::int,
         l.status
  from public.leagues l join public.profiles p on p.id = l.creator_id
  where l.invite_code = upper(trim(code))
$$;

-- Joining only works with the code, during setup, while there is room.
create function public.join_league(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  n int;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select * into l from public.leagues where invite_code = upper(trim(code)) for update;
  if not found then raise exception 'No league has that invite code.'; end if;
  if exists (select 1 from public.league_players where league_id = l.id and user_id = auth.uid()) then
    return l.id;
  end if;
  if l.status <> 'setup' then raise exception 'This league has already started.'; end if;
  select count(*) into n from public.league_players where league_id = l.id;
  if n >= coalesce(nullif(l.settings ->> 'maxPlayers', '')::int, 1000) then
    raise exception 'This league is full.';
  end if;
  insert into public.league_players (league_id, user_id) values (l.id, auth.uid());
  return l.id;
end $$;

-- ------------------------------------------------------------- card cache
-- Scryfall data saved after the first lookup. Images must be Scryfall's.
create table public.cards (
  name text primary key,
  img text not null check (img like 'https://cards.scryfall.io/%'),
  art text check (art like 'https://cards.scryfall.io/%'),
  artist text,
  fetched_at timestamptz not null default now()
);
create unique index cards_name_lower on public.cards (lower(name));

-- ------------------------------------------------------------- pack types
create function public.valid_odds(o jsonb) returns boolean
language sql immutable set search_path = '' as $$
  -- All four rarities, each with a guaranteed count (g) and weight (w) >= 0.
  select jsonb_typeof(o) = 'object' and (
    select count(*) from unnest(array['common', 'uncommon', 'rare', 'mythic']) r
    where case when jsonb_typeof(o -> r -> 'g') = 'number' and jsonb_typeof(o -> r -> 'w') = 'number'
               then (o -> r ->> 'g')::numeric >= 0 and (o -> r ->> 'w')::numeric >= 0
               else false end) = 4
$$;

create table public.pack_types (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  size int not null check (size between 1 and 100),
  odds jsonb not null check (public.valid_odds(odds)),
  cover_art text check (cover_art like 'https://cards.scryfall.io/%'),
  cover_artist text,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.pack_types (league_id);

create table public.pack_type_cards (
  pack_type_id uuid not null references public.pack_types (id) on delete cascade,
  card_name text not null references public.cards (name) on update cascade,
  rarity text not null check (rarity in ('common', 'uncommon', 'rare', 'mythic')),
  position int not null default 0,
  primary key (pack_type_id, card_name)
);

create function public.pack_type_league(pt uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select league_id from public.pack_types where id = pt
$$;

-- Save one whole pack type (settings + card list) in one transaction.
-- Runs as the caller, so the policies below decide who may do it.
create function public.save_pack_type(p_league uuid, p_id uuid, p_pack jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid uuid := p_id;
begin
  if pid is null then
    insert into public.pack_types (league_id, name, size, odds, cover_art, cover_artist, position)
    values (p_league, p_pack ->> 'name', (p_pack ->> 'size')::int, p_pack -> 'odds',
            p_pack -> 'cover' ->> 'art', p_pack -> 'cover' ->> 'artist',
            coalesce((select max(position) + 1 from public.pack_types where league_id = p_league), 0))
    returning id into pid;
  else
    update public.pack_types
       set name = p_pack ->> 'name', size = (p_pack ->> 'size')::int, odds = p_pack -> 'odds',
           cover_art = p_pack -> 'cover' ->> 'art', cover_artist = p_pack -> 'cover' ->> 'artist'
     where id = pid and league_id = p_league;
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

-- --------------------------------------------------------------- policies
alter table public.profiles enable row level security;
alter table public.leagues enable row level security;
alter table public.league_players enable row level security;
alter table public.cards enable row level security;
alter table public.pack_types enable row level security;
alter table public.pack_type_cards enable row level security;

create policy "signed-in users see names" on public.profiles
  for select to authenticated using (true);
create policy "change your own name" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "members see their leagues" on public.leagues
  for select to authenticated using (creator_id = auth.uid() or public.is_league_member(id));
create policy "anyone signed in can create a league" on public.leagues
  for insert to authenticated with check (creator_id = auth.uid() and status = 'setup');
-- Settings are editable until the league starts. Starting it will be a
-- server function (step 3), so status can't be changed by a plain update.
create policy "creator edits during setup" on public.leagues
  for update to authenticated
  using (creator_id = auth.uid() and status = 'setup')
  with check (creator_id = auth.uid() and status = 'setup');
create policy "creator deletes during setup" on public.leagues
  for delete to authenticated using (creator_id = auth.uid() and status = 'setup');

create policy "members see the player list" on public.league_players
  for select to authenticated using (public.is_league_member(league_id) or public.is_league_creator(league_id));
-- Players join through join_league(). During setup a player may leave,
-- and the creator may remove anyone except themselves.
create policy "leave or remove during setup" on public.league_players
  for delete to authenticated using (
    public.league_in_setup(league_id) and (
      (user_id = auth.uid() and not public.is_league_creator(league_id)) or
      (user_id <> auth.uid() and public.is_league_creator(league_id))));

create policy "card cache is public" on public.cards
  for select to anon, authenticated using (true);
create policy "signed-in users fill the card cache" on public.cards
  for insert to authenticated with check (true);
create policy "signed-in users refresh the card cache" on public.cards
  for update to authenticated using (true) with check (true);

create policy "members see pack types" on public.pack_types
  for select to authenticated using (public.is_league_member(league_id));
create policy "creator designs packs during setup" on public.pack_types
  for all to authenticated
  using (public.is_league_creator(league_id) and public.league_in_setup(league_id))
  with check (public.is_league_creator(league_id) and public.league_in_setup(league_id));

create policy "members see pack cards" on public.pack_type_cards
  for select to authenticated using (public.is_league_member(public.pack_type_league(pack_type_id)));
create policy "creator edits pack cards during setup" on public.pack_type_cards
  for all to authenticated
  using (public.is_league_creator(public.pack_type_league(pack_type_id))
         and public.league_in_setup(public.pack_type_league(pack_type_id)))
  with check (public.is_league_creator(public.pack_type_league(pack_type_id))
              and public.league_in_setup(public.pack_type_league(pack_type_id)));

-- Only signed-in users may call the join functions.
revoke execute on function public.join_league(text) from public, anon;
revoke execute on function public.league_preview(text) from public, anon;
grant execute on function public.join_league(text), public.league_preview(text) to authenticated;
