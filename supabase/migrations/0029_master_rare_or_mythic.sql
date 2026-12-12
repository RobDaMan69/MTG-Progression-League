-- Master Packs: the guaranteed slot is a rare or a mythic (70% rare, 30% mythic,
-- by the league's masterMythic setting), not always a rare.
--
-- 1. Upgrade odds learn "rareSlots": each guaranteed rare is a rare or mythic by
--    the upgrade's rare : mythic weights (one with no cards left is skipped; if
--    the weights leave nothing, it takes whichever of the two has cards). Same
--    rules as lib/roll.ts.
-- 2. New league Master Packs get rareSlots.
-- 3. Master Packs of leagues already running get it too, with the league's share.

-- ------------------------------------------------------------ 1. roller
create or replace function public.rare_slot(rars text[], taken boolean[], odds jsonb) returns text
language plpgsql volatile set search_path = '' as $$
declare
  wr numeric := greatest(0, coalesce((odds -> 'upgrade' ->> 'rare')::numeric, 0));
  wm numeric := greatest(0, coalesce((odds -> 'upgrade' ->> 'mythic')::numeric, 0));
  has_r boolean := exists (select 1 from generate_subscripts(rars, 1) i where rars[i] = 'rare' and not taken[i]);
  has_m boolean := exists (select 1 from generate_subscripts(rars, 1) i where rars[i] = 'mythic' and not taken[i]);
begin
  if not has_r then wr := 0; end if;
  if not has_m then wm := 0; end if;
  if wr + wm = 0 then return case when has_r then 'rare' else 'mythic' end; end if;
  return case when random() * (wr + wm) < wr then 'rare' else 'mythic' end;
end $$;
revoke execute on function public.rare_slot(text[], boolean[], jsonb) from public, anon, authenticated;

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
      exit when not exists (select 1 from generate_subscripts(rars, 1) i where not taken[i]
                              and (rars[i] = r or (r = 'rare' and rars[i] = 'mythic'
                                   and coalesce((odds -> 'upgrade' ->> 'rareSlots')::boolean, false))));
      s := case when r = 'rare' and coalesce((odds -> 'upgrade' ->> 'rareSlots')::boolean, false)
                then public.rare_slot(rars, taken, odds)
                else public.upgrade_slot(r, rars, taken, odds) end;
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
            -- 10 cards: 6 commons, 3 uncommons, 1 rare or mythic (70% / 30%);
            -- each common or uncommon slot has a 10% chance to be a rare or mythic instead.
            jsonb_build_object(
              'common',   jsonb_build_object('g', greatest(msize - mrares - 3, 0), 'w', 70),
              'uncommon', jsonb_build_object('g', least(3, greatest(msize - mrares, 0)), 'w', 20),
              'rare',     jsonb_build_object('g', mrares, 'w', 8),
              'mythic',   jsonb_build_object('g', 0, 'w', 2),
              'upgrade',  jsonb_build_object('chance', mup, 'rare', 100 - mmyth, 'mythic', mmyth, 'rareSlots', true)),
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

-- ------------------------------------------------------------ 3. running leagues
update public.league_packs lp
   set odds = jsonb_set(lp.odds, '{upgrade}',
         coalesce(lp.odds -> 'upgrade',
                  jsonb_build_object('chance', 0,
                                     'rare', 100 - least(greatest(coalesce((l.settings ->> 'masterMythic')::numeric, 30), 0), 100),
                                     'mythic', least(greatest(coalesce((l.settings ->> 'masterMythic')::numeric, 30), 0), 100)))
         || '{"rareSlots": true}')
  from public.leagues l
 where l.id = lp.league_id and lp.is_master;
