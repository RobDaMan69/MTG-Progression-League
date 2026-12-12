-- Master Pack odds: 10 cards = 6 commons, 3 uncommons and 1 guaranteed rare,
-- and every common or uncommon slot has a 10% chance to be a rare or mythic
-- instead (70% rare, 30% mythic). The numbers are league settings
-- (masterSize, masterRares, masterUpgrade, masterMythic).
--
-- 1. The roller learns optional "upgrade" odds: { chance, rare, mythic }. Each
--    common or uncommon slot, guaranteed or not, first has `chance` % to become
--    a rare or mythic slot, by the rare : mythic weights (one with no cards left
--    is skipped; with neither left the slot stays as it was). Packs without
--    "upgrade" roll exactly as before. Same rules as lib/roll.ts.
-- 2. start_league gives new league Master Packs these odds. Leagues already
--    running keep the Master Pack they started with.

-- ------------------------------------------------------------ 1. roller
create or replace function public.upgrade_slot(r text, rars text[], taken boolean[], odds jsonb) returns text
language plpgsql volatile set search_path = '' as $$
declare
  up jsonb := odds -> 'upgrade';
  wr numeric;
  wm numeric;
  has_r boolean;
  has_m boolean;
begin
  if up is null or jsonb_typeof(up) <> 'object' or r not in ('common', 'uncommon') then return r; end if;
  if not (random() * 100 < coalesce((up ->> 'chance')::numeric, 0)) then return r; end if;
  wr := greatest(0, coalesce((up ->> 'rare')::numeric, 0));
  wm := greatest(0, coalesce((up ->> 'mythic')::numeric, 0));
  has_r := wr > 0 and exists (select 1 from generate_subscripts(rars, 1) i where rars[i] = 'rare' and not taken[i]);
  has_m := wm > 0 and exists (select 1 from generate_subscripts(rars, 1) i where rars[i] = 'mythic' and not taken[i]);
  if not has_r then wr := 0; end if;
  if not has_m then wm := 0; end if;
  if wr + wm = 0 then return r; end if;
  return case when random() * (wr + wm) < wr then 'rare' else 'mythic' end;
end $$;

create or replace function public.roll_indexes(rars text[], size int, odds jsonb) returns int[]
language plpgsql volatile set search_path = '' as $$
declare
  order_ text[] := array['common', 'uncommon', 'rare', 'mythic'];
  n int := coalesce(array_length(rars, 1), 0);
  taken boolean[] := array_fill(false, array[greatest(n, 1)]);
  out_ int[] := '{}';
  r text;
  s text;
  g int;
  w numeric;
  total numeric;
  x numeric;
  live text[];
  chosen text;
  idx int;
begin
  foreach r in array order_ loop
    g := floor(greatest(0, coalesce((odds -> r ->> 'g')::numeric, 0)));
    for k in 1 .. g loop
      exit when coalesce(array_length(out_, 1), 0) >= size;
      exit when not exists (select 1 from generate_subscripts(rars, 1) i where rars[i] = r and not taken[i]);
      s := public.upgrade_slot(r, rars, taken, odds);
      select i into idx from generate_subscripts(rars, 1) i
       where rars[i] = s and not taken[i] order by random() limit 1;
      taken[idx] := true;
      out_ := out_ || idx;
    end loop;
  end loop;

  while coalesce(array_length(out_, 1), 0) < size loop
    live := '{}';
    total := 0;
    foreach r in array order_ loop
      w := greatest(0, coalesce((odds -> r ->> 'w')::numeric, 0));
      if w > 0 and exists (select 1 from generate_subscripts(rars, 1) i where rars[i] = r and not taken[i]) then
        live := live || r;
        total := total + w;
      end if;
    end loop;
    exit when total = 0;
    x := random() * total;
    chosen := live[array_length(live, 1)];
    foreach r in array live loop
      x := x - greatest(0, coalesce((odds -> r ->> 'w')::numeric, 0));
      if x < 0 then chosen := r; exit; end if;
    end loop;
    chosen := public.upgrade_slot(chosen, rars, taken, odds);
    select i into idx from generate_subscripts(rars, 1) i
     where rars[i] = chosen and not taken[i] order by random() limit 1;
    taken[idx] := true;
    out_ := out_ || idx;
  end loop;
  return out_;
end $$;
revoke execute on function public.upgrade_slot(text, text[], boolean[], jsonb) from public, anon, authenticated;

-- ------------------------------------------------------------ 2. league master packs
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
begin
  select * into l from public.leagues where id = p_league for update;
  if not found or l.creator_id is distinct from auth.uid() then
    raise exception 'Only the league creator can start the league.';
  end if;
  if l.status <> 'setup' then raise exception 'This league has already started.'; end if;
  master_mode := l.settings ->> 'openingMode' = 'master';
  msize := least(greatest(coalesce((l.settings ->> 'masterSize')::int, 15), 1), 100);
  mrares := least(greatest(coalesce((l.settings ->> 'masterRares')::int, 1), 1), msize);
  mup := least(greatest(coalesce((l.settings ->> 'masterUpgrade')::numeric, 10), 0), 100);
  mmyth := least(greatest(coalesce((l.settings ->> 'masterMythic')::numeric, 30), 0), 100);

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
            -- 10 cards: 6 commons, 3 uncommons, 1 rare; each common or uncommon
            -- slot has a 10% chance to be a rare (70%) or mythic (30%) instead.
            jsonb_build_object(
              'common',   jsonb_build_object('g', greatest(msize - mrares - 3, 0), 'w', 70),
              'uncommon', jsonb_build_object('g', least(3, greatest(msize - mrares, 0)), 'w', 20),
              'rare',     jsonb_build_object('g', mrares, 'w', 8),
              'mythic',   jsonb_build_object('g', 0, 'w', 2),
              'upgrade',  jsonb_build_object('chance', mup, 'rare', 100 - mmyth, 'mythic', mmyth)),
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
