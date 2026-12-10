-- Master Pack rounds (league setting openingMode = 'master').
--
-- Each round, every player first opens masterPacks Master Packs. Every rare or
-- mythic they pull from those unlocks each of the league's other packs that
-- contains that card. Their remaining packs that round (packsByRound, plus any
-- extra packs) can be any mix of unlocked packs.
--
-- In a league, the Master Pack holds one copy of every card from the league's
-- other packs (not the designer's whole collection), so every rare or mythic
-- it gives unlocks something. It must guarantee at least one rare or mythic.

alter table public.league_packs add column is_master boolean not null default false;

-- Packs a player may open in a round: Master Packs, the round's packs, and extras.
create or replace function public.packs_allowed(p_league uuid, p_user uuid, p_round int) returns int
language sql stable security definer set search_path = '' as $$
  select public.packs_for_round(l.settings, p_round)
         + case when l.settings ->> 'openingMode' = 'master'
                then coalesce((l.settings ->> 'masterPacks')::int, 2) else 0 end
         + coalesce((select b.packs from public.round_bonus b
                      where b.league_id = p_league and b.user_id = p_user and b.round = p_round), 0)
    from public.leagues l where l.id = p_league
$$;

-- Which packs your Master Pack rares and mythics unlocked this round, and by which card.
create function public.unlocked_packs(p_league uuid, p_user uuid, p_round int)
returns table (league_pack_id uuid, card_name text)
language sql stable security definer set search_path = '' as $$
  select distinct c.league_pack_id, c.card_name
    from public.pulls pu
    join public.opened_packs o on o.id = pu.opened_pack_id
    join public.league_packs m on m.id = o.league_pack_id and m.is_master
    join public.league_pack_cards c on c.card_name = pu.card_name
    join public.league_packs lp on lp.id = c.league_pack_id and lp.league_id = p_league and not lp.is_master
   where pu.league_id = p_league and pu.user_id = p_user and pu.round = p_round
     and pu.rarity in ('rare', 'mythic') and not pu.crafted
     and p_user = auth.uid()
$$;

-- Starting a league: in Master Pack mode, check the Master Pack and give the
-- league's copy the cards of the league's other packs.
create or replace function public.start_league(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  players int;
  lo int;
  hi int;
  empty_pack text;
  master_mode boolean;
  mid uuid;
  mo jsonb;
begin
  select * into l from public.leagues where id = p_league for update;
  if not found or l.creator_id is distinct from auth.uid() then
    raise exception 'Only the league creator can start the league.';
  end if;
  if l.status <> 'setup' then raise exception 'This league has already started.'; end if;
  master_mode := l.settings ->> 'openingMode' = 'master';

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
   where lpt.league_id = p_league and not pt.is_master
     and not exists (select 1 from public.pack_type_cards c where c.pack_type_id = pt.id)
   limit 1;
  if empty_pack is not null then raise exception 'The pack “%” has no cards yet.', empty_pack; end if;

  if master_mode then
    select pt.id, pt.odds into mid, mo
      from public.league_pack_types lpt join public.pack_types pt on pt.id = lpt.pack_type_id
     where lpt.league_id = p_league and pt.is_master;
    if mid is null then raise exception 'This league opens Master Packs first: add your Master Pack on the Packs tab.'; end if;
    if not exists (select 1 from public.league_pack_types lpt join public.pack_types pt on pt.id = lpt.pack_type_id
                    where lpt.league_id = p_league and not pt.is_master) then
      raise exception 'Add at least one pack besides the Master Pack: its rares and mythics unlock those packs.';
    end if;
    if coalesce((mo -> 'rare' ->> 'g')::int, 0) + coalesce((mo -> 'mythic' ->> 'g')::int, 0) < 1 then
      raise exception 'The Master Pack has to guarantee at least 1 rare or mythic. Set it in the Master Pack’s odds.';
    end if;
    if not exists (select 1 from public.league_pack_types lpt join public.pack_type_cards c on c.pack_type_id = lpt.pack_type_id
                    join public.pack_types pt on pt.id = lpt.pack_type_id
                   where lpt.league_id = p_league and not pt.is_master and c.rarity in ('rare', 'mythic')) then
      raise exception 'The league’s packs have no rares or mythics, so the Master Pack can’t unlock anything.';
    end if;
  end if;

  insert into public.league_packs (league_id, source_id, name, size, odds, cover_art, cover_artist, position, is_master)
  select p_league, pt.id, pt.name, pt.size, pt.odds, pt.cover_art, pt.cover_artist,
         row_number() over (order by pt.is_master and master_mode desc, lpt.added_at),
         -- Without Master Pack rounds, a Master Pack is just another pack (with all the designer's cards).
         pt.is_master and master_mode
    from public.league_pack_types lpt join public.pack_types pt on pt.id = lpt.pack_type_id
   where lpt.league_id = p_league;

  insert into public.league_pack_cards (league_pack_id, card_name, rarity, position)
  select lp.id, c.card_name, c.rarity, c.position
    from public.league_packs lp join public.pack_type_cards c on c.pack_type_id = lp.source_id
   where lp.league_id = p_league and not lp.is_master;

  -- The league's Master Pack: one of every card in the league's other packs.
  insert into public.league_pack_cards (league_pack_id, card_name, rarity, position)
  select m.id, x.card_name, x.rarity, row_number() over (order by x.pos_pack, x.pos_card, x.card_name)
    from public.league_packs m,
         (select distinct on (c.card_name) c.card_name, c.rarity, lp.position pos_pack, c.position pos_card
            from public.league_pack_cards c join public.league_packs lp on lp.id = c.league_pack_id
           where lp.league_id = p_league and not lp.is_master
           order by c.card_name, lp.position, c.position) x
   where m.league_id = p_league and m.is_master;

  update public.leagues set status = 'active', started_at = now(), current_round = 1 where id = p_league;
  insert into public.rounds (league_id, number, state) values (p_league, 1, 'opening');
end $$;

-- Opening: in Master Pack mode, Master Packs come first, then only unlocked packs.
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
  return opened;
end $$;

revoke execute on function public.unlocked_packs(uuid, uuid, int) from public, anon;
grant execute on function public.unlocked_packs(uuid, uuid, int) to authenticated;
