-- Master Packs only exist inside leagues.
--
-- 1. Designers no longer have a Master Pack. Existing ones are deleted (leagues
--    already running keep their own copy, which is unaffected), and saving a
--    pack no longer rebuilds one, so saving is quick however many packs you have.
-- 2. Starting a league in Master Pack mode makes the league's Master Pack
--    itself: one copy of every card from the packs the league launched with.
--    Its size and guaranteed rares are league settings (masterSize, masterRares).
-- 3. The home screen art comes back as one list (no 1000-card limit): the
--    featured pack (site_config.home_pack) if set, else every card in the
--    default packs.

-- ------------------------------------------------------------ 1. designer masters
drop trigger if exists master_pack_after_delete on public.pack_types;
drop function if exists public.master_pack_after_delete();
drop function if exists public.create_master_pack();

update public.site_config set home_pack = null
 where home_pack in (select id from public.pack_types where is_master);
delete from public.pack_types where is_master;   -- cards and league choices go with them

drop function if exists public.sync_master_pack(uuid);

-- No new ones: a pack can't be marked as a Master Pack any more.
alter table public.pack_types add constraint no_designer_master check (not is_master);

create or replace function public.save_pack_type(p_id uuid, p_pack jsonb) returns uuid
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

-- ------------------------------------------------------------ 2. league masters
create or replace function public.start_league(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  players int;
  lo int;
  hi int;
  empty_pack text;
  master_mode boolean;
  msize int;
  mrares int;
  mid uuid;
begin
  select * into l from public.leagues where id = p_league for update;
  if not found or l.creator_id is distinct from auth.uid() then
    raise exception 'Only the league creator can start the league.';
  end if;
  if l.status <> 'setup' then raise exception 'This league has already started.'; end if;
  master_mode := l.settings ->> 'openingMode' = 'master';
  msize := least(greatest(coalesce((l.settings ->> 'masterSize')::int, 15), 1), 100);
  mrares := least(greatest(coalesce((l.settings ->> 'masterRares')::int, 1), 1), msize);

  select count(*) into players from public.league_players where league_id = p_league;
  lo := coalesce((l.settings ->> 'minPlayers')::int, 2);
  hi := coalesce((l.settings ->> 'maxPlayers')::int, 1000);
  if players < lo then raise exception 'At least % players are needed to start. % have joined.', lo, players; end if;
  if players > hi then raise exception 'Too many players: at most % are allowed.', hi; end if;
  if not exists (select 1 from public.league_pack_types where league_id = p_league) then
    raise exception 'Choose at least one pack on the Packs tab first.';
  end if;
  select pt.name into empty_pack
    from public.league_pack_types lpt join public.pack_types pt on pt.id = lpt.pack_type_id
   where lpt.league_id = p_league
     and not exists (select 1 from public.pack_type_cards c where c.pack_type_id = pt.id)
   limit 1;
  if empty_pack is not null then raise exception 'The pack “%” has no cards yet.', empty_pack; end if;
  if master_mode and not exists (
       select 1 from public.league_pack_types lpt join public.pack_type_cards c on c.pack_type_id = lpt.pack_type_id
        where lpt.league_id = p_league and c.rarity in ('rare', 'mythic')) then
    raise exception 'The league’s packs have no rares or mythics, so the Master Pack can’t unlock anything.';
  end if;

  -- The league's own copies of its packs (after the Master Pack, if any).
  insert into public.league_packs (league_id, source_id, name, size, odds, cover_art, cover_artist, position, is_master)
  select p_league, pt.id, pt.name, pt.size, pt.odds, pt.cover_art, pt.cover_artist,
         row_number() over (order by lpt.added_at), false
    from public.league_pack_types lpt join public.pack_types pt on pt.id = lpt.pack_type_id
   where lpt.league_id = p_league;

  insert into public.league_pack_cards (league_pack_id, card_name, rarity, position)
  select lp.id, c.card_name, c.rarity, c.position
    from public.league_packs lp join public.pack_type_cards c on c.pack_type_id = lp.source_id
   where lp.league_id = p_league;

  if master_mode then
    -- One of every card in the league's packs. A card in several packs takes
    -- its rarity from the first of them.
    insert into public.league_packs (league_id, source_id, name, size, odds, position, is_master)
    values (p_league, null, 'Master Pack', msize,
            jsonb_build_object(
              'common',   jsonb_build_object('g', greatest(msize - mrares - 4, 0), 'w', 70),
              'uncommon', jsonb_build_object('g', least(3, greatest(msize - mrares - 1, 0)), 'w', 20),
              'rare',     jsonb_build_object('g', mrares, 'w', 8),
              'mythic',   jsonb_build_object('g', 0, 'w', 2)),
            0, true)
    returning id into mid;

    insert into public.league_pack_cards (league_pack_id, card_name, rarity, position)
    select mid, x.card_name, x.rarity, row_number() over (order by x.pos_pack, x.pos_card, x.card_name)
      from (select distinct on (c.card_name) c.card_name, c.rarity, lp.position pos_pack, c.position pos_card
              from public.league_pack_cards c join public.league_packs lp on lp.id = c.league_pack_id
             where lp.league_id = p_league and not lp.is_master
             order by c.card_name, lp.position, c.position) x;

    -- Cover: the art of its first mythic (or rare) that has art.
    update public.league_packs m
       set cover_art = a.art, cover_artist = a.artist
      from (select cd.art, coalesce(cd.artist, '') artist
              from public.league_pack_cards c join public.cards cd on cd.name = c.card_name
             where c.league_pack_id = mid and cd.art is not null and c.rarity in ('mythic', 'rare')
             order by c.rarity = 'mythic' desc, c.position
             limit 1) a
     where m.id = mid;
  end if;

  update public.leagues set status = 'active', started_at = now(), current_round = 1 where id = p_league;
  insert into public.rounds (league_id, number, state) values (p_league, 1, 'opening');
end $$;

-- ------------------------------------------------------------ 3. home art
-- One jsonb array, so the API's 1000-row limit doesn't cut it short.
create function public.home_art() returns jsonb
language sql stable security definer set search_path = '' as $$
  with src as (
    select ptc.card_name from public.pack_type_cards ptc
     where ptc.pack_type_id = (select home_pack from public.site_config)
    union
    select ptc.card_name from public.pack_type_cards ptc
      join public.pack_types pt on pt.id = ptc.pack_type_id
     where (select home_pack from public.site_config) is null
       and pt.owner_id = (select default_packs_owner from public.site_config)
  ), arts as (
    select c.name,
           coalesce(c.art, case when c.img ~ '^https://cards\.scryfall\.io/normal/front/.*\.jpg'
                                then replace(c.img, 'https://cards.scryfall.io/normal/', 'https://cards.scryfall.io/art_crop/') end) as art,
           coalesce(c.artist, '') as artist
      from src join public.cards c on c.name = src.card_name
  )
  select coalesce(jsonb_agg(jsonb_build_object('name', a.name, 'art', a.art, 'artist', a.artist) order by a.name), '[]')
    from arts a
   where a.art is not null
$$;
revoke execute on function public.home_art() from public;
grant execute on function public.home_art() to anon, authenticated;

-- The old one, for the app until it updates; same cards.
create or replace function public.home_art_pool()
returns table (name text, art text, artist text)
language sql stable security definer set search_path = '' as $$
  select x ->> 'name', x ->> 'art', x ->> 'artist' from jsonb_array_elements(public.home_art()) x
$$;
