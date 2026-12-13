-- Master Packs:
--   1. The same odds as every designed pack (0031): 10 cards = 6 commons,
--      3 uncommons and 1 rare or mythic (70% / 30%); each common or uncommon
--      slot has a 7% chance to be a rare or mythic instead. The league setting
--      masterUpgrade now defaults to 7.
--   2. Power cards: the Power Nine, Sol Ring, Mana Crypt and Gleemox. With the
--      league setting masterPower on (the default), 1 Master Pack in
--      masterPowerOdds (default 300) swaps a common or uncommon for one of
--      them, picked at random. They're pulled as mythics.
--   3. Every Master Pack's cover is Black Lotus.
-- Leagues already running keep their Master Pack's odds (no power cards),
-- only the cover changes.

-- The cards, oldest printing (Gleemox exists only on Magic Online). A card
-- already in the cache is left as it is.
insert into public.cards (name, img, art, artist, type_line, mana_cost, cmc, colors) values
  ('Time Walk', 'https://cards.scryfall.io/normal/front/e/0/e0139f60-d48e-46fb-9f5a-1e3d7558c834.jpg?1783948701', 'https://cards.scryfall.io/art_crop/front/e/0/e0139f60-d48e-46fb-9f5a-1e3d7558c834.jpg?1783948701', 'Amy Weber', 'Sorcery', '{1}{U}', 2.0, array['U']::text[]),
  ('Ancestral Recall', 'https://cards.scryfall.io/normal/front/7/0/70e7ddf2-5604-41e7-bb9d-ddd03d3e9d0b.jpg?1783948708', 'https://cards.scryfall.io/art_crop/front/7/0/70e7ddf2-5604-41e7-bb9d-ddd03d3e9d0b.jpg?1783948708', 'Mark Poole', 'Instant', '{U}', 1.0, array['U']::text[]),
  ('Mox Emerald', 'https://cards.scryfall.io/normal/front/b/0/b0e1427c-05cd-465b-be59-97ed6e39f7ba.jpg?1783948663', 'https://cards.scryfall.io/art_crop/front/b/0/b0e1427c-05cd-465b-be59-97ed6e39f7ba.jpg?1783948663', 'Dan Frazier', 'Artifact', '{0}', 0.0, array[]::text[]),
  ('Mox Ruby', 'https://cards.scryfall.io/normal/front/8/9/8945585f-4773-493d-a0fe-d707db910b38.jpg?1783948662', 'https://cards.scryfall.io/art_crop/front/8/9/8945585f-4773-493d-a0fe-d707db910b38.jpg?1783948662', 'Dan Frazier', 'Artifact', '{0}', 0.0, array[]::text[]),
  ('Mox Sapphire', 'https://cards.scryfall.io/normal/front/8/2/82da0972-b17b-4600-9efd-e9430a0db04b.jpg?1783948662', 'https://cards.scryfall.io/art_crop/front/8/2/82da0972-b17b-4600-9efd-e9430a0db04b.jpg?1783948662', 'Dan Frazier', 'Artifact', '{0}', 0.0, array[]::text[]),
  ('Mox Jet', 'https://cards.scryfall.io/normal/front/9/2/92bcd1ce-19b1-4d78-8b09-95242ca08d76.jpg?1783948663', 'https://cards.scryfall.io/art_crop/front/9/2/92bcd1ce-19b1-4d78-8b09-95242ca08d76.jpg?1783948663', 'Dan Frazier', 'Artifact', '{0}', 0.0, array[]::text[]),
  ('Mox Pearl', 'https://cards.scryfall.io/normal/front/8/e/8ebe4be7-e12a-4596-a899-fbd5b152e879.jpg?1783948663', 'https://cards.scryfall.io/art_crop/front/8/e/8ebe4be7-e12a-4596-a899-fbd5b152e879.jpg?1783948663', 'Dan Frazier', 'Artifact', '{0}', 0.0, array[]::text[]),
  ('Sol Ring', 'https://cards.scryfall.io/normal/front/c/4/c4300d24-1cae-4dd5-be7e-38cc677cf5bd.jpg?1783948661', 'https://cards.scryfall.io/art_crop/front/c/4/c4300d24-1cae-4dd5-be7e-38cc677cf5bd.jpg?1783948661', 'Mark Tedin', 'Artifact', '{1}', 1.0, array[]::text[]),
  ('Mana Crypt', 'https://cards.scryfall.io/normal/front/1/6/160cf235-6463-4e16-a426-8b5be76b10d2.jpg?1783947530', 'https://cards.scryfall.io/art_crop/front/1/6/160cf235-6463-4e16-a426-8b5be76b10d2.jpg?1783947530', 'Mark Tedin', 'Artifact', '{0}', 0.0, array[]::text[]),
  ('Black Lotus', 'https://cards.scryfall.io/normal/front/b/0/b0faa7f2-b547-42c4-a810-839da50dadfe.jpg?1783948669', 'https://cards.scryfall.io/art_crop/front/b/0/b0faa7f2-b547-42c4-a810-839da50dadfe.jpg?1783948669', 'Christopher Rush', 'Artifact', '{0}', 0.0, array[]::text[]),
  ('Gleemox', 'https://cards.scryfall.io/normal/front/e/6/e6d7fba8-a157-4d81-9d6b-bd210a96b248.jpg?1783941672', 'https://cards.scryfall.io/art_crop/front/e/6/e6d7fba8-a157-4d81-9d6b-bd210a96b248.jpg?1783941672', 'Dan Frazier', 'Artifact', '{0}', 0.0, array[]::text[])
on conflict (name) do nothing;

create table public.power_cards (
  name text primary key references public.cards (name) on update cascade,
  position int not null
);
alter table public.power_cards enable row level security;
create policy "power cards are public" on public.power_cards for select using (true);
grant select on public.power_cards to anon, authenticated;
insert into public.power_cards (name, position) values
  ('Time Walk', 1),
  ('Ancestral Recall', 2),
  ('Mox Emerald', 3),
  ('Mox Ruby', 4),
  ('Mox Sapphire', 5),
  ('Mox Jet', 6),
  ('Mox Pearl', 7),
  ('Sol Ring', 8),
  ('Mana Crypt', 9),
  ('Black Lotus', 10),
  ('Gleemox', 11);

create or replace function public.master_cover_art() returns text
language sql immutable set search_path = '' as $$
  select 'https://cards.scryfall.io/art_crop/front/b/0/b0faa7f2-b547-42c4-a810-839da50dadfe.jpg?1783948669'::text
$$;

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
  mup numeric;
  mmyth numeric;
  mid uuid;
  mpower boolean;
  mpone int;
begin
  select * into l from public.leagues where id = p_league for update;
  if not found or l.creator_id is distinct from auth.uid() then
    raise exception 'Only the league creator can start the league.';
  end if;
  if l.status <> 'setup' then raise exception 'This league has already started.'; end if;
  master_mode := l.settings ->> 'openingMode' = 'master';
  msize := least(greatest(coalesce((l.settings ->> 'masterSize')::int, 15), 1), 100);
  mrares := least(greatest(coalesce((l.settings ->> 'masterRares')::int, 1), 1), msize);
  mup := least(greatest(coalesce((l.settings ->> 'masterUpgrade')::numeric, 7), 0), 100);
  mmyth := least(greatest(coalesce((l.settings ->> 'masterMythic')::numeric, 30), 0), 100);
  mpower := coalesce((l.settings ->> 'masterPower')::boolean, true);
  mpone := least(greatest(coalesce((l.settings ->> 'masterPowerOdds')::int, 300), 2), 100000);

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
            -- The same odds as every designed pack (0031): 10 cards = 6 commons,
            -- 3 uncommons, 1 rare or mythic (70% / 30%); each common or uncommon
            -- slot has a 7% chance to be a rare or mythic instead.
            -- With power cards on, 1 pack in mpone also swaps a common or
            -- uncommon for one of them (open_pack).
            jsonb_build_object(
              'common',   jsonb_build_object('g', greatest(msize - mrares - 3, 0), 'w', 0),
              'uncommon', jsonb_build_object('g', least(3, greatest(msize - mrares, 0)), 'w', 0),
              'rare',     jsonb_build_object('g', mrares, 'w', 7),
              'mythic',   jsonb_build_object('g', 0, 'w', 3),
              'upgrade',  jsonb_build_object('chance', mup, 'rare', 100 - mmyth, 'mythic', mmyth, 'rareSlots', true))
            || case when mpower then jsonb_build_object('power', jsonb_build_object(
                 'oneIn', mpone,
                 'cards', (select coalesce(jsonb_agg(pc.name order by pc.position), '[]') from public.power_cards pc)))
               else '{}' end,
            0, true)
    returning id into mid;

    insert into public.league_pack_cards (league_pack_id, card_name, rarity, position)
    select mid, x.card_name, x.rarity, row_number() over (order by x.pos_pack, x.pos_card, x.card_name)
      from (select distinct on (c.card_name) c.card_name, c.rarity, lp.position pos_pack, c.position pos_card
              from public.league_pack_cards c join public.league_packs lp on lp.id = c.league_pack_id
             where lp.league_id = p_league and not lp.is_master
             order by c.card_name, lp.position, c.position) x;

    -- Cover: Black Lotus.
    update public.league_packs set cover_art = public.master_cover_art(), cover_artist = 'Christopher Rush' where id = mid;
  end if;

  update public.leagues set status = 'active', started_at = now(), current_round = 1 where id = p_league;
  insert into public.rounds (league_id, number, state) values (p_league, 1, 'opening');
end $$;

create or replace function public.open_pack(p_league uuid, p_pack uuid, p_request uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  round_state text;
  allowed int;
  used int;
  per_type int;
  opened uuid;
  lp public.league_packs;
  names text[];
  rars text[];
  picks int[];
  masters int;
  masters_done int;
  pw_one numeric;
  pw_card text;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  perform 1 from public.league_players where league_id = p_league and user_id = auth.uid() for update;
  if not found then raise exception 'You’re not in this league.'; end if;

  select id into opened from public.opened_packs
   where league_id = p_league and user_id = auth.uid() and request_id = p_request;
  if found then return opened; end if;

  select * into l from public.leagues where id = p_league;
  if l.status <> 'active' then raise exception 'This league isn’t running.'; end if;
  select state into round_state from public.rounds where league_id = p_league and number = l.current_round;
  if round_state is distinct from 'opening' then raise exception 'Pack opening is closed for this round.'; end if;

  select * into lp from public.league_packs where id = p_pack and league_id = p_league;
  if not found then raise exception 'That pack isn’t part of this league.'; end if;

  allowed := public.packs_allowed(p_league, auth.uid(), l.current_round);
  select count(*) into used from public.opened_packs
   where league_id = p_league and user_id = auth.uid() and round = l.current_round;
  if used >= allowed then raise exception 'You’ve opened all your packs for this round.'; end if;

  if l.settings ->> 'openingMode' = 'master' then
    masters := coalesce((l.settings ->> 'masterPacks')::int, 2);
    select count(*) into masters_done
      from public.opened_packs o join public.league_packs m on m.id = o.league_pack_id and m.is_master
     where o.league_id = p_league and o.user_id = auth.uid() and o.round = l.current_round;
    if lp.is_master then
      if masters_done >= masters then raise exception 'You’ve opened all your Master Packs for this round.'; end if;
    else
      if masters_done < masters then raise exception 'Open your Master Packs first.'; end if;
      if not exists (select 1 from public.unlocked_packs(p_league, auth.uid(), l.current_round) u where u.league_pack_id = p_pack) then
        raise exception '“%” isn’t unlocked. Pull one of its rares or mythics from a Master Pack to unlock it.', lp.name;
      end if;
    end if;
  elsif lp.is_master then
    raise exception 'This league doesn’t use Master Packs.';
  end if;

  if l.settings ->> 'packChoice' = 'limited' and not lp.is_master then
    per_type := coalesce((l.settings ->> 'maxPerPackType')::int, 2);
    if (select count(*) from public.opened_packs
         where league_id = p_league and user_id = auth.uid() and round = l.current_round and league_pack_id = p_pack) >= per_type then
      raise exception 'You can open at most % of “%” per round.', per_type, lp.name;
    end if;
  end if;

  insert into public.opened_packs (league_id, user_id, round, league_pack_id, request_id)
  values (p_league, auth.uid(), l.current_round, p_pack, p_request)
  returning id into opened;

  select array_agg(card_name order by position, card_name), array_agg(rarity order by position, card_name)
    into names, rars
    from public.league_pack_cards where league_pack_id = p_pack;
  picks := public.roll_indexes(coalesce(rars, '{}'), lp.size, lp.odds);

  insert into public.pulls (opened_pack_id, league_id, user_id, round, card_name, rarity, position)
  select opened, p_league, auth.uid(), l.current_round, names[picks[k]], rars[picks[k]], k
    from generate_subscripts(picks, 1) k;

  -- Power cards (Master Packs, migration 0032): 1 pack in oneIn swaps one of
  -- its commons (or, failing that, uncommons) for a random power card.
  pw_one := coalesce((lp.odds -> 'power' ->> 'oneIn')::numeric, 0);
  if pw_one >= 1 and random() * pw_one < 1 then
    select x into pw_card
      from jsonb_array_elements_text(coalesce(lp.odds -> 'power' -> 'cards', '[]')) x
     where exists (select 1 from public.cards c where c.name = x)
       and not exists (select 1 from public.pulls p where p.opened_pack_id = opened and p.card_name = x)
     order by random() limit 1;
    if pw_card is not null then
      update public.pulls set card_name = pw_card, rarity = 'mythic'
       where id = (select p.id from public.pulls p
                    where p.opened_pack_id = opened and p.rarity in ('common', 'uncommon')
                    order by p.rarity = 'common' desc, p.position desc limit 1);
    end if;
  end if;
  return opened;
end $$;

update public.league_packs set cover_art = public.master_cover_art(), cover_artist = 'Christopher Rush' where is_master;
