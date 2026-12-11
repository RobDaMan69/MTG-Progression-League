-- 1. Crafts: only a rare, only from a pack (not the Master Pack) the player
--    opened this round, and only once they've opened all their packs.
-- 2. When every match of a round is in, the round is complete and waits for the
--    creator to start the next one (start_next_round). Rewards and catch-up
--    packs are handed out then. Winning the league and playoffs stay automatic.

create or replace function public.craft_card(p_league uuid, p_pack uuid, p_card text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  st text;
  cid uuid;
  op uuid;
  rar text;
  pid bigint;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  perform 1 from public.league_players where league_id = p_league and user_id = auth.uid() for update;
  if not found then raise exception 'You’re not in this league.'; end if;
  select * into l from public.leagues where id = p_league;
  select state into st from public.rounds where league_id = p_league and number = l.current_round;
  if l.status <> 'active' or st not in ('opening', 'building') then
    raise exception 'Crafting is closed for this round.';
  end if;
  if exists (select 1 from public.decks where league_id = p_league and user_id = auth.uid()
               and round = l.current_round and locked_at is not null) then
    raise exception 'Your deck is locked, so crafting is closed for this round.';
  end if;
  select id into cid from public.crafts
   where league_id = p_league and user_id = auth.uid() and round = l.current_round and card_name is null
   order by id limit 1;
  if cid is null then raise exception 'You have no crafts left this round.'; end if;
  select id into op from public.opened_packs
   where league_id = p_league and user_id = auth.uid() and round = l.current_round and league_pack_id = p_pack
   order by opened_at desc limit 1;
  if op is null then raise exception 'Open that pack this round first, then craft from it.'; end if;
  if (select is_master from public.league_packs where id = p_pack) then
    raise exception 'Crafts come from the packs you open after your Master Packs, not the Master Pack.';
  end if;
  if (select count(*) from public.opened_packs where league_id = p_league and user_id = auth.uid() and round = l.current_round)
     < public.packs_allowed(p_league, auth.uid(), l.current_round) then
    raise exception 'Open all your packs for this round first, then craft.';
  end if;
  select rarity into rar from public.league_pack_cards where league_pack_id = p_pack and card_name = p_card;
  if rar is null then raise exception 'That card isn’t in that pack.'; end if;
  if rar <> 'rare' then raise exception 'You can only craft a rare.'; end if;

  insert into public.pulls (opened_pack_id, league_id, user_id, round, card_name, rarity, position, crafted)
  values (op, p_league, auth.uid(), l.current_round, p_card, rar,
          (select coalesce(max(position), 0) + 1 from public.pulls where opened_pack_id = op), true)
  returning id into pid;
  update public.crafts set card_name = p_card, league_pack_id = p_pack, pull_id = pid, crafted_at = now() where id = cid;
  return pid;
end $$;


create or replace function public.finish_round_if_done(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  rd public.rounds;
  target int;
  top_wins int;
  top uuid[];
  rule text;
  behind int;
  bonus int;
  nxt int;
begin
  select * into l from public.leagues where id = p_league for update;
  if l.status <> 'active' then return; end if;
  select * into rd from public.rounds where league_id = p_league and number = l.current_round;
  if rd.state is distinct from 'playing' then return; end if;
  if exists (select 1 from public.matches where league_id = p_league and round = rd.number and not confirmed) then
    return;
  end if;
  update public.rounds set state = 'complete' where league_id = p_league and number = rd.number;

  if rd.kind = 'playoff' then
    with w as (
      select x as user_id, (select count(*) from public.matches m
                             where m.league_id = p_league and m.round = rd.number and m.winner = x) as n
        from (select player_a x from public.matches where league_id = p_league and round = rd.number
              union select player_b from public.matches where league_id = p_league and round = rd.number) s
       where x is not null)
    select array_agg(user_id order by user_id) into top from w where n = (select max(n) from w);
    if array_length(top, 1) = 1 then
      perform public.finish_league(p_league, top);
    else
      perform public.start_playoff(p_league, top);
    end if;
    return;
  end if;

  create temp table if not exists _st (user_id uuid primary key, wins int, losses int) on commit drop;
  truncate _st;
  insert into _st select s.user_id, s.wins, s.losses from public.league_standings(p_league) s;
  target := coalesce((l.settings ->> 'winsToWin')::int, 10);
  select max(wins) into top_wins from _st;

  if top_wins >= target then
    select array_agg(user_id order by user_id) into top from _st where wins = top_wins;
    rule := coalesce(l.settings ->> 'tiebreak', 'head_to_head');
    if array_length(top, 1) > 1 and rule = 'fewest_losses' then
      select array_agg(user_id order by user_id) into top from _st
       where user_id = any (top) and losses = (select min(losses) from _st where user_id = any (top));
    elsif array_length(top, 1) > 1 and rule = 'head_to_head' then
      with h as (
        select t as user_id, (select count(*) from public.matches m
                               join public.rounds r on r.league_id = m.league_id and r.number = m.round and r.kind = 'normal'
                              where m.league_id = p_league and m.confirmed and m.winner = t
                                and m.player_b is not null
                                and m.player_a = any (top) and m.player_b = any (top)) as n
          from unnest(top) t)
      select array_agg(user_id order by user_id) into top from h where n = (select max(n) from h);
    end if;
    if array_length(top, 1) = 1 or rule = 'shared' then
      perform public.finish_league(p_league, top);
    else
      perform public.start_playoff(p_league, top);
    end if;
    return;
  end if;

  -- The round is over. The creator starts the next one with start_next_round().
end $$;


create function public.start_next_round(p_league uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  rd public.rounds;
  nxt int;
  top_wins int;
  behind int;
  bonus int;
begin
  select * into l from public.leagues where id = p_league for update;
  if not found or l.creator_id is distinct from auth.uid() then
    raise exception 'Only the league creator can start the next round.';
  end if;
  if l.status <> 'active' then raise exception 'The league isn’t running.'; end if;
  select * into rd from public.rounds where league_id = p_league and number = l.current_round;
  if rd.state is distinct from 'complete' then raise exception 'This round isn’t finished yet.'; end if;

  nxt := rd.number + 1;
  update public.leagues set current_round = nxt where id = p_league;
  insert into public.rounds (league_id, number, state) values (p_league, nxt, 'opening');
  if coalesce((l.settings -> 'catchUp' ->> 'enabled')::boolean, false) then
    behind := coalesce((l.settings -> 'catchUp' ->> 'behindBy')::int, 3);
    bonus := coalesce((l.settings -> 'catchUp' ->> 'packs')::int, 1);
    select max(wins) into top_wins from public.league_standings(p_league);
    insert into public.round_bonus (league_id, user_id, round, packs, reasons)
    select p_league, s.user_id, nxt, bonus, array['catch_up'] from public.league_standings(p_league) s
     where s.wins <= top_wins - behind;
  end if;
  perform public.grant_round_rewards(p_league, rd.number, nxt);
  return nxt;
end $$;

revoke execute on function public.start_next_round(uuid), public.craft_card(uuid, uuid, text) from public, anon;
grant execute on function public.start_next_round(uuid), public.craft_card(uuid, uuid, text) to authenticated;
