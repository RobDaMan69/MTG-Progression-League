-- Step 5: pairings, results, standings, the win condition and next rounds.
--
-- Flow: when the last player locks their deck, the round moves to playing and
-- make_pairings() schedules the matches. Players report a result; the
-- opponent confirms it (or reports a different one, which the first player
-- then confirms). The creator can set any result. When every match of the
-- round is confirmed the round is complete, and either the next round opens
-- (with catch-up packs for players who are behind) or the league is decided.
-- Players only read these tables; every write goes through the functions here.

-- ------------------------------------------------------------- schema
alter table public.leagues
  add column winner_ids uuid[],
  add column finished_at timestamptz;

-- A playoff round has no packs or decks: tied players just play each other.
alter table public.rounds
  add column kind text not null default 'normal' check (kind in ('normal', 'playoff'));

-- Extra packs for one player in one round (catch-up packs).
create table public.round_bonus (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  round int not null,
  packs int not null check (packs > 0),
  primary key (league_id, user_id, round)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null,
  round int not null,
  -- Which pass of the schedule this match came from (1 = first opponent).
  slot int not null default 1,
  player_a uuid not null references public.profiles (id) on delete cascade,
  -- null: a bye for player_a.
  player_b uuid references public.profiles (id) on delete cascade,
  -- null once confirmed: a draw (or a bye that doesn't count as a win).
  winner uuid references public.profiles (id) on delete set null,
  games_a int check (games_a between 0 and 3),
  games_b int check (games_b between 0 and 3),
  reported_by uuid references public.profiles (id) on delete set null,
  reported_at timestamptz,
  confirmed boolean not null default false,
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (league_id, round) references public.rounds (league_id, number) on delete cascade,
  check (player_b is null or player_b <> player_a),
  check (winner is null or winner = player_a or winner = player_b)
);
create index on public.matches (league_id, round);

-- ------------------------------------------------------------- rules
-- Packs a player may open in a round: the league's number plus any catch-up packs.
create function public.packs_allowed(p_league uuid, p_user uuid, p_round int) returns int
language sql stable security definer set search_path = '' as $$
  select public.packs_for_round(l.settings, p_round)
         + coalesce((select b.packs from public.round_bonus b
                      where b.league_id = p_league and b.user_id = p_user and b.round = p_round), 0)
    from public.leagues l where l.id = p_league
$$;

-- Standings from confirmed results in normal rounds. Byes count as wins only
-- when the league says so (the bye's winner is set then).
create function public.league_standings(p_league uuid)
returns table (user_id uuid, wins int, losses int, draws int, byes int, played int)
language sql stable security definer set search_path = '' as $$
  select lp.user_id,
         count(*) filter (where m.winner = lp.user_id)::int,
         count(*) filter (where m.player_b is not null and m.winner is not null and m.winner <> lp.user_id)::int,
         count(*) filter (where m.player_b is not null and m.winner is null)::int,
         count(*) filter (where m.player_b is null)::int,
         count(*) filter (where m.player_b is not null)::int
    from public.league_players lp
    left join public.matches m
      on m.league_id = lp.league_id and m.confirmed
     and lp.user_id in (m.player_a, m.player_b)
     and exists (select 1 from public.rounds r
                  where r.league_id = m.league_id and r.number = m.round and r.kind = 'normal')
   where lp.league_id = p_league
   group by lp.user_id
$$;

-- What members call: the same, only for leagues they're in.
create function public.standings(p_league uuid)
returns table (user_id uuid, wins int, losses int, draws int, byes int, played int)
language sql stable security definer set search_path = '' as $$
  select * from public.league_standings(p_league) where public.is_league_member(p_league)
$$;

/*
  Schedule a round. Players are shuffled, then paired with the circle method:
  the first player stays put and the rest rotate one place each pass, so no
  two players meet twice while passes < players. Each player gets up to
  p_passes opponents. With an odd count, a "ghost" fills the circle; whoever
  meets it gets a bye, or (oddPlayers = extra_match) an extra match against
  someone they haven't played this round with the fewest matches so far.
  p_playoff: tied players play everyone once; no byes at all.
*/
create function public.make_pairings(p_league uuid, p_round int, p_players uuid[], p_passes int, p_playoff boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  arr uuid[];
  rest uuid[];
  circle uuid[];
  m int;
  n int;
  k int;
  r int;
  i int;
  a uuid;
  b uuid;
  p uuid;
  q uuid;
  alone uuid[] := '{}';
  bye_win boolean;
begin
  select * into l from public.leagues where id = p_league;
  select array_agg(x order by random()) into arr from unnest(p_players) x;
  n := coalesce(array_length(arr, 1), 0);
  if n < 2 then
    if n = 1 and not p_playoff then alone := arr; end if;
  else
    if n % 2 = 1 then arr := arr || null::uuid; end if;
    m := array_length(arr, 1);
    k := least(greatest(p_passes, 1), m - 1);
    rest := arr[2:m];
    for r in 0 .. k - 1 loop
      circle := array[arr[1]];
      for i in 1 .. m - 1 loop
        circle := circle || rest[1 + ((i - 1 + r) % (m - 1))];
      end loop;
      for i in 1 .. m / 2 loop
        a := circle[i];
        b := circle[m + 1 - i];
        if a is not null and b is not null then
          insert into public.matches (league_id, round, slot, player_a, player_b)
          values (p_league, p_round, r + 1, a, b);
        elsif not p_playoff then
          alone := alone || coalesce(a, b);
        end if;
      end loop;
    end loop;
  end if;

  bye_win := coalesce((l.settings ->> 'byeIsWin')::boolean, false);
  foreach p in array alone loop
    q := null;
    if coalesce(l.settings ->> 'oddPlayers', 'bye') = 'extra_match' then
      -- Already given an extra match as someone else's opponent: that's enough.
      continue when (select count(*) from public.matches mm
                      where mm.league_id = p_league and mm.round = p_round and p in (mm.player_a, mm.player_b)) >= k;
      select x into q from unnest(p_players) x
       where x <> p
         and not exists (select 1 from public.matches mm
                          where mm.league_id = p_league and mm.round = p_round
                            and ((mm.player_a = p and mm.player_b = x) or (mm.player_a = x and mm.player_b = p)))
       order by (select count(*) from public.matches mm
                  where mm.league_id = p_league and mm.round = p_round and x in (mm.player_a, mm.player_b)),
                random()
       limit 1;
    end if;
    if q is not null then
      insert into public.matches (league_id, round, slot, player_a, player_b)
      values (p_league, p_round, (select coalesce(max(slot), 0) + 1 from public.matches
                                   where league_id = p_league and round = p_round and p in (player_a, player_b)), p, q);
    else
      insert into public.matches (league_id, round, slot, player_a, player_b, winner, confirmed, confirmed_at)
      values (p_league, p_round, (select coalesce(max(slot), 0) + 1 from public.matches
                                   where league_id = p_league and round = p_round and p in (player_a, player_b)),
              p, null, case when bye_win then p end, true, now());
    end if;
  end loop;
end $$;

-- A playoff round between tied players.
create function public.start_playoff(p_league uuid, p_players uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  nxt int;
begin
  update public.leagues set current_round = current_round + 1 where id = p_league returning current_round into nxt;
  insert into public.rounds (league_id, number, state, kind) values (p_league, nxt, 'playing', 'playoff');
  perform public.make_pairings(p_league, nxt, p_players, array_length(p_players, 1) - 1, true);
end $$;

create function public.finish_league(p_league uuid, p_winners uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.leagues set status = 'complete', winner_ids = p_winners, finished_at = now() where id = p_league
$$;

-- Called after every confirmed result: completes the round once all its
-- matches are confirmed, then starts the next round or decides the league.
create function public.finish_round_if_done(p_league uuid) returns void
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
    -- Most playoff wins takes it; still tied means another playoff.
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

  -- Next round. Catch-up packs for anyone far enough behind the leader.
  nxt := rd.number + 1;
  update public.leagues set current_round = nxt where id = p_league;
  insert into public.rounds (league_id, number, state) values (p_league, nxt, 'opening');
  if coalesce((l.settings -> 'catchUp' ->> 'enabled')::boolean, false) then
    behind := coalesce((l.settings -> 'catchUp' ->> 'behindBy')::int, 3);
    bonus := coalesce((l.settings -> 'catchUp' ->> 'packs')::int, 1);
    insert into public.round_bonus (league_id, user_id, round, packs)
    select p_league, user_id, nxt, bonus from _st where wins <= top_wins - behind;
  end if;
end $$;

-- ------------------------------------------------------------- actions
-- Report a match you played, from your side: 'win', 'loss' or 'draw'. Best of
-- three also needs the game score. Reporting again (by either player) replaces
-- the report, and the other player has to confirm it.
create function public.report_result(p_match uuid, p_outcome text, p_my_games int default null, p_their_games int default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  mt public.matches;
  l public.leagues;
  me uuid := auth.uid();
  them uuid;
  bo3 boolean;
  mine int := p_my_games;
  theirs int := p_their_games;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mt from public.matches where id = p_match;
  if not found or me not in (mt.player_a, coalesce(mt.player_b, mt.player_a)) then
    raise exception 'That isn’t one of your matches.';
  end if;
  select * into l from public.leagues where id = mt.league_id for update;
  select * into mt from public.matches where id = p_match;
  if mt.player_b is null then raise exception 'A bye has nothing to report.'; end if;
  if l.status <> 'active' or mt.round <> l.current_round
     or (select state from public.rounds where league_id = mt.league_id and number = mt.round) <> 'playing' then
    raise exception 'This match can’t be reported now.';
  end if;
  if mt.confirmed then raise exception 'This result is already confirmed. Ask the league creator to fix it.'; end if;
  if p_outcome not in ('win', 'loss', 'draw') then raise exception 'Choose win, loss or draw.'; end if;

  bo3 := coalesce(l.settings ->> 'matchFormat', 'bo1') = 'bo3';
  if bo3 then
    if mine is null or theirs is null or mine not between 0 and 2 or theirs not between 0 and 2 then
      raise exception 'Enter the game score.';
    end if;
    if (p_outcome = 'win' and not (mine = 2 and theirs < 2))
       or (p_outcome = 'loss' and not (theirs = 2 and mine < 2))
       or (p_outcome = 'draw' and not (mine = theirs and mine < 2)) then
      raise exception 'That game score doesn’t match the result.';
    end if;
  else
    mine := case p_outcome when 'win' then 1 else 0 end;
    theirs := case p_outcome when 'loss' then 1 else 0 end;
  end if;

  them := case when me = mt.player_a then mt.player_b else mt.player_a end;
  update public.matches set
    winner = case p_outcome when 'win' then me when 'loss' then them end,
    games_a = case when me = mt.player_a then mine else theirs end,
    games_b = case when me = mt.player_a then theirs else mine end,
    reported_by = me,
    reported_at = now()
  where id = p_match;
end $$;

-- The opponent agrees with the reported result.
create function public.confirm_result(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  mt public.matches;
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into mt from public.matches where id = p_match;
  if not found or me not in (mt.player_a, coalesce(mt.player_b, mt.player_a)) then
    raise exception 'That isn’t one of your matches.';
  end if;
  perform 1 from public.leagues where id = mt.league_id for update;
  select * into mt from public.matches where id = p_match;
  if mt.confirmed then return; end if;
  if mt.reported_by is null then raise exception 'Nobody has reported this match yet.'; end if;
  if mt.reported_by = me then raise exception 'Your opponent has to confirm your report.'; end if;
  update public.matches set confirmed = true, confirmed_by = me, confirmed_at = now() where id = p_match;
  perform public.finish_round_if_done(mt.league_id);
end $$;

-- The creator sets (or fixes) any result in a running league. p_winner null is
-- a draw; for a bye, it means the bye doesn't count as a win.
create function public.set_result(p_match uuid, p_winner uuid, p_games_a int default null, p_games_b int default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  mt public.matches;
  l public.leagues;
begin
  select * into mt from public.matches where id = p_match;
  if not found or not public.is_league_creator(mt.league_id) then
    raise exception 'Only the league creator can change results.';
  end if;
  select * into l from public.leagues where id = mt.league_id for update;
  if l.status <> 'active' then raise exception 'Results can only be changed while the league is running.'; end if;
  if p_winner is not null and p_winner not in (mt.player_a, coalesce(mt.player_b, mt.player_a)) then
    raise exception 'The winner has to be one of the players.';
  end if;
  if p_games_a not between 0 and 3 or p_games_b not between 0 and 3 then
    raise exception 'That game score isn’t valid.';
  end if;
  update public.matches set
    winner = p_winner,
    games_a = case when player_b is null then null
                   else coalesce(p_games_a, case when p_winner = player_a then 1 else 0 end) end,
    games_b = case when player_b is null then null
                   else coalesce(p_games_b, case when p_winner = player_b then 1 else 0 end) end,
    reported_by = coalesce(reported_by, auth.uid()),
    reported_at = coalesce(reported_at, now()),
    confirmed = true, confirmed_by = auth.uid(), confirmed_at = now()
  where id = p_match;
  perform public.finish_round_if_done(mt.league_id);
end $$;

-- ------------------------------------------- earlier functions, updated
-- Locking: when the last player locks, the round is paired and played.
create or replace function public.lock_my_deck(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  st text;
  did uuid;
  everyone uuid[];
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  perform 1 from public.league_players where league_id = p_league and user_id = auth.uid();
  if not found then raise exception 'You’re not in this league.'; end if;
  select * into l from public.leagues where id = p_league for update;
  select state into st from public.rounds where league_id = p_league and number = l.current_round;
  if l.status <> 'active' or st not in ('opening', 'building') then
    raise exception 'Decks are already locked for this round.';
  end if;
  select id into did from public.decks where league_id = p_league and user_id = auth.uid() and round = l.current_round;
  if did is null then raise exception 'Save your deck before locking it.'; end if;
  update public.decks set locked_at = now() where id = did and locked_at is null;

  if not exists (
    select 1 from public.league_players lp
     where lp.league_id = p_league
       and not exists (select 1 from public.decks d
                        where d.league_id = p_league and d.user_id = lp.user_id
                          and d.round = l.current_round and d.locked_at is not null)) then
    update public.rounds set state = 'playing' where league_id = p_league and number = l.current_round;
    select array_agg(user_id) into everyone from public.league_players where league_id = p_league;
    perform public.make_pairings(p_league, l.current_round, everyone,
                                 coalesce((l.settings ->> 'opponentsPerRound')::int, 3), false);
    perform public.finish_round_if_done(p_league);
  end if;
end $$;

-- Opening uses each player's own allowance (including catch-up packs).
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

  if l.settings ->> 'packChoice' = 'limited' then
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

create or replace function public.finish_opening_when_done() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
begin
  select * into l from public.leagues where id = new.league_id;
  if not exists (
    select 1 from public.league_players lp
     where lp.league_id = new.league_id
       and (select count(*) from public.opened_packs o
             where o.league_id = new.league_id and o.user_id = lp.user_id and o.round = l.current_round)
           < public.packs_allowed(new.league_id, lp.user_id, l.current_round)) then
    update public.rounds set state = 'building'
     where league_id = new.league_id and number = l.current_round and state = 'opening';
  end if;
  return null;
end $$;

create or replace function public.round_progress(p_league uuid)
returns table (user_id uuid, opened bigint, allowed int, has_deck boolean, deck_locked boolean)
language sql stable security definer set search_path = '' as $$
  select lp.user_id,
         (select count(*) from public.opened_packs o
           where o.league_id = l.id and o.user_id = lp.user_id and o.round = l.current_round),
         public.packs_allowed(l.id, lp.user_id, l.current_round),
         exists (select 1 from public.decks d where d.league_id = l.id and d.user_id = lp.user_id and d.round = l.current_round),
         exists (select 1 from public.decks d where d.league_id = l.id and d.user_id = lp.user_id
                   and d.round = l.current_round and d.locked_at is not null)
    from public.leagues l join public.league_players lp on lp.league_id = l.id
   where l.id = p_league and public.is_league_member(p_league)
$$;

-- ------------------------------------------------------------- access
alter table public.matches enable row level security;
alter table public.round_bonus enable row level security;
create policy "members see matches" on public.matches
  for select to authenticated using (public.is_league_member(league_id));
create policy "members see catch-up packs" on public.round_bonus
  for select to authenticated using (public.is_league_member(league_id));
grant select on public.matches, public.round_bonus to authenticated;

revoke execute on function
  public.packs_allowed(uuid, uuid, int), public.league_standings(uuid),
  public.make_pairings(uuid, int, uuid[], int, boolean), public.start_playoff(uuid, uuid[]),
  public.finish_league(uuid, uuid[]), public.finish_round_if_done(uuid),
  public.standings(uuid), public.report_result(uuid, text, int, int),
  public.confirm_result(uuid), public.set_result(uuid, uuid, int, int)
from public, anon;
grant execute on function
  public.standings(uuid), public.report_result(uuid, text, int, int),
  public.confirm_result(uuid), public.set_result(uuid, uuid, int, int)
to authenticated;
