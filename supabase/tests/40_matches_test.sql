-- Step 5 tests: pairings, results, standings, next rounds, catch-up, the win condition.
reset role;
-- Start clean: the deck tests above left a paired round behind.
delete from matches;

-- ---------------------------------------------------------------- pairings
-- Check make_pairings directly on scratch leagues with fake players.
create function test.pairing_league(n int, settings jsonb) returns uuid language plpgsql as $$
declare
  lid uuid;
  i int;
  uid uuid;
begin
  insert into leagues (name, creator_id, status, settings, current_round)
  values ('Pairing test', '00000000-0000-0000-0000-00000000000a', 'active', settings, 1) returning id into lid;
  delete from league_players where league_id = lid;  -- only the fake players below
  for i in 1 .. n loop
    uid := ('00000000-0000-0000-0001-' || lpad(i::text, 12, '0'))::uuid;
    insert into auth.users (id, email, raw_user_meta_data) values (uid, 'p' || i || '@example.com', '{}') on conflict do nothing;
    insert into league_players (league_id, user_id) values (lid, uid) on conflict do nothing;
  end loop;
  insert into rounds (league_id, number, state) values (lid, 1, 'playing');
  perform make_pairings(lid, 1, (select array_agg(user_id) from league_players where league_id = lid),
                        coalesce((settings ->> 'opponentsPerRound')::int, 3), false);
  return lid;
end $$;

-- Every player's (real) opponent count, and whether anyone repeats an opponent.
create function test.pairing_report(lid uuid) returns table (min_opp int, max_opp int, repeats int, byes int)
language sql as $$
  with games as (
    select player_a p, player_b o from matches where league_id = lid and player_b is not null
    union all select player_b, player_a from matches where league_id = lid and player_b is not null),
  per as (select lp.user_id, count(g.o) n from league_players lp left join games g on g.p = lp.user_id
           where lp.league_id = lid group by lp.user_id)
  select min(n)::int, max(n)::int,
         (select count(*)::int from (select p, o from games group by p, o having count(*) > 1) x),
         (select count(*)::int from matches where league_id = lid and player_b is null)
    from per
$$;

do $$
declare
  lid uuid;
  rep record;
  t int;
begin
  for t in 1 .. 20 loop
    -- 4 players, 3 opponents: a full round robin.
    lid := test.pairing_league(4, '{"opponentsPerRound":3}');
    select * into rep from test.pairing_report(lid);
    perform test.ok(rep.min_opp = 3 and rep.max_opp = 3 and rep.repeats = 0 and rep.byes = 0, '4 players: 3 each');
    -- 6 players, 3 opponents.
    lid := test.pairing_league(6, '{"opponentsPerRound":3}');
    select * into rep from test.pairing_report(lid);
    perform test.ok(rep.min_opp = 3 and rep.max_opp = 3 and rep.repeats = 0 and rep.byes = 0, '6 players: 3 each');
    -- 3 players, 3 opponents asked: only 2 others exist. Odd: one bye per pass.
    lid := test.pairing_league(3, '{"opponentsPerRound":3}');
    select * into rep from test.pairing_report(lid);
    perform test.ok(rep.min_opp = 2 and rep.max_opp = 2 and rep.repeats = 0 and rep.byes = 3, '3 players: 2 each + byes');
    -- 5 players with byes: 3 passes, 3 byes, each to a different player.
    lid := test.pairing_league(5, '{"opponentsPerRound":3}');
    select * into rep from test.pairing_report(lid);
    perform test.ok(rep.repeats = 0 and rep.byes = 3 and rep.min_opp = 2 and rep.max_opp = 3, '5 players with byes');
    perform test.ok((select count(distinct player_a) from matches where league_id = lid and player_b is null) = 3, 'byes to different players');
    perform test.ok((select bool_and(confirmed and winner is null) from matches where league_id = lid and player_b is null), 'byes confirmed, no win');
    -- 5 players, extra matches instead: no byes, everyone gets 3, nobody repeats.
    lid := test.pairing_league(5, '{"opponentsPerRound":3,"oddPlayers":"extra_match"}');
    select * into rep from test.pairing_report(lid);
    perform test.ok(rep.repeats = 0 and rep.byes = 0 and rep.min_opp = 3 and rep.max_opp = 4, '5 players with extra matches');
    -- 7 players, 1 opponent, byes count as wins.
    lid := test.pairing_league(7, '{"opponentsPerRound":1,"byeIsWin":true}');
    select * into rep from test.pairing_report(lid);
    perform test.ok(rep.byes = 1 and rep.max_opp = 1 and rep.repeats = 0, '7 players, 1 opponent');
    perform test.ok((select winner = player_a from matches where league_id = lid and player_b is null), 'bye is a win');
  end loop;
  delete from leagues where name = 'Pairing test';
end $$;

-- ---------------------------------------------------------------- full flow
create temp table m (k text primary key, v uuid);
grant all on m to authenticated;
create function test.lock_both() returns void language sql as $$
  select test.as_user('alice');
  select save_deck((select v from m where k = 'league'), '[{"name":"Island","qty":3}]');
  select lock_my_deck((select v from m where k = 'league'));
  select test.as_user('bob');
  select save_deck((select v from m where k = 'league'), '[{"name":"Swamp","qty":3}]');
  select lock_my_deck((select v from m where k = 'league'));
$$;
set role authenticated;

-- Alice and Bob, best of three, 2 wins to win, catch-up after being 1 behind.
select test.as_user('alice');
with x as (insert into leagues (name, settings) values ('Match test',
  '{"minPlayers":2,"maxPlayers":4,"packsByRound":[1],"minDeckSize":3,"winsToWin":2,"opponentsPerRound":3,
    "matchFormat":"bo3","tiebreak":"head_to_head","catchUp":{"enabled":true,"behindBy":1,"packs":2},
    "rewards":{"unbeatenPacks":0,"winlessCrafts":0}}') returning id)
insert into m select 'league', id from x;
insert into m select 'P', save_pack_type(null, $j${"name":"Fixed","size":3,
  "odds":{"common":{"g":3,"w":1},"uncommon":{"g":0,"w":0},"rare":{"g":0,"w":0},"mythic":{"g":0,"w":0}},
  "cards":[{"name":"X1","img":"https://cards.scryfall.io/x1.jpg","rarity":"common"},
           {"name":"X2","img":"https://cards.scryfall.io/x2.jpg","rarity":"common"},
           {"name":"X3","img":"https://cards.scryfall.io/x3.jpg","rarity":"common"}]}$j$);
insert into league_pack_types (league_id, pack_type_id) values ((select v from m where k = 'league'), (select v from m where k = 'P'));
create temp table inv3 as select invite_code from leagues where id = (select v from m where k = 'league');
select test.as_user('bob');
select join_league((select invite_code from inv3));
select test.as_user('alice');
select start_league((select v from m where k = 'league'));


-- No matches until everyone locks; then exactly one (only 2 players).
select test.as_user('alice');
select save_deck((select v from m where k = 'league'), '[{"name":"Island","qty":3}]');
select lock_my_deck((select v from m where k = 'league'));
select test.ok((select count(*) from matches) = 0, 'no pairings before everyone locks');
select test.as_user('bob');
select save_deck((select v from m where k = 'league'), '[{"name":"Swamp","qty":3}]');
select lock_my_deck((select v from m where k = 'league'));
select test.ok((select count(*) from matches) = 1, 'one match for two players');
insert into m select 'm1', id from matches;

-- Nobody writes matches directly.
select test.must_fail($$update matches set winner = auth.uid(), confirmed = true$$, 'permission denied');
select test.must_fail($$insert into matches (league_id, round, player_a) select v, 1, auth.uid() from m where k = 'league'$$, 'permission denied');

-- Reporting rules.
select test.must_fail($$select confirm_result((select v from m where k = 'm1'))$$, 'nobody has reported');
select test.must_fail($$select report_result((select v from m where k = 'm1'), 'win')$$, 'enter the game score');
select test.must_fail($$select report_result((select v from m where k = 'm1'), 'win', 1, 0)$$, 'doesn’t match');
select test.must_fail($$select report_result((select v from m where k = 'm1'), 'loss', 2, 1)$$, 'doesn’t match');
select test.must_fail($$select report_result((select v from m where k = 'm1'), 'maybe', 2, 1)$$, 'win, loss or draw');
select test.as_user('carol');
select test.must_fail($$select report_result((select v from m where k = 'm1'), 'win', 2, 0)$$, 'isn’t one of your matches');

-- Bob says he won 2-1; Alice disagrees and reports her own 2-0 win; Bob confirms.
select test.as_user('bob');
select report_result((select v from m where k = 'm1'), 'win', 2, 1);
select test.must_fail($$select confirm_result((select v from m where k = 'm1'))$$, 'opponent has to confirm');
select test.as_user('alice');
select report_result((select v from m where k = 'm1'), 'win', 2, 0);
select test.must_fail($$select confirm_result((select v from m where k = 'm1'))$$, 'opponent has to confirm');
select test.as_user('bob');
select confirm_result((select v from m where k = 'm1'));
select test.ok((select winner from matches where id = (select v from m where k = 'm1')) = '00000000-0000-0000-0000-00000000000a', 'alice won');
select test.must_fail($$select report_result((select v from m where k = 'm1'), 'win', 2, 0)$$, 'already confirmed|can’t be reported now');

-- Round 1 done: round 2 opens. Bob is 1 behind, so he gets 2 catch-up packs.
select test.ok((select state from rounds where league_id = (select v from m where k = 'league') and number = 1) = 'complete', 'round 1 complete');
select test.ok((select current_round from leagues where id = (select v from m where k = 'league')) = 1, 'round 2 waits for the creator');
select test.must_fail($$select start_next_round((select v from m where k = 'league'))$$, 'Only the league creator');
select test.as_user('alice');
select start_next_round((select v from m where k = 'league'));
select test.must_fail($$select start_next_round((select v from m where k = 'league'))$$, 'isn’t finished yet');
select test.as_user('bob');
select test.ok((select current_round from leagues where id = (select v from m where k = 'league')) = 2, 'round 2 started');
select test.ok((select state from rounds where league_id = (select v from m where k = 'league') and number = 2) = 'opening', 'round 2 opening');
select test.ok((select wins from standings((select v from m where k = 'league')) where user_id = '00000000-0000-0000-0000-00000000000a') = 1, 'alice 1 win');
select test.ok((select losses from standings((select v from m where k = 'league')) where user_id = '00000000-0000-0000-0000-00000000000b') = 1, 'bob 1 loss');
select test.ok((select allowed from round_progress((select v from m where k = 'league')) where user_id = auth.uid()) = 3, 'bob: 1 + 2 catch-up');
select test.ok((select allowed from round_progress((select v from m where k = 'league')) where user_id <> auth.uid()) = 1, 'alice: 1');
-- Bob opens all 3; the round waits for Alice's pack.
select open_pack((select v from m where k = 'league'), (select id from league_packs where league_id = (select v from m where k = 'league')), gen_random_uuid())
  from generate_series(1, 3);
select test.must_fail($$select open_pack((select v from m where k = 'league'), (select id from league_packs where league_id = (select v from m where k = 'league')), gen_random_uuid())$$, 'opened all your packs');
select test.ok((select state from rounds where league_id = (select v from m where k = 'league') and number = 2) = 'opening', 'still waiting for alice');
-- Round 1 decks are visible now, round 1 being over.
select test.ok((select count(*) from decks where league_id = (select v from m where k = 'league') and round = 1) = 2, 'round 1 decks visible');

-- Round 2: Bob wins (Alice reports her loss, Bob confirms). 1-1: on to round 3.
select test.lock_both();
insert into m select 'm2', id from matches where round = 2;
select test.as_user('alice');
select report_result((select v from m where k = 'm2'), 'loss', 1, 2);
select test.as_user('bob');
select confirm_result((select v from m where k = 'm2'));
select test.as_user('alice');
select start_next_round((select v from m where k = 'league'));
select test.as_user('bob');
select test.ok((select current_round from leagues where id = (select v from m where k = 'league')) = 3, 'round 3 started');
select test.ok((select count(*) from round_bonus where round = 3) = 0, 'nobody behind: no catch-up');

-- Round 3: a 1-1 draw. Still 1-1: on to round 4.
select test.lock_both();
insert into m select 'm3', id from matches where round = 3;
select report_result((select v from m where k = 'm3'), 'draw', 1, 1);
select test.as_user('alice');
select confirm_result((select v from m where k = 'm3'));
select test.ok((select draws from standings((select v from m where k = 'league')) where user_id = auth.uid()) = 1, 'draw counted');
select start_next_round((select v from m where k = 'league'));
select test.ok((select current_round from leagues where id = (select v from m where k = 'league')) = 4, 'round 4 started');

-- The creator fixes round 3: Bob actually won. Only the creator can.
select test.as_user('bob');
select test.must_fail($$select set_result((select v from m where k = 'm3'), auth.uid(), 2, 1)$$, 'only the league creator');
select test.as_user('alice');
select test.must_fail($$select set_result((select v from m where k = 'm3'), '00000000-0000-0000-0000-00000000000c')$$, 'one of the players');
select set_result((select v from m where k = 'm3'), '00000000-0000-0000-0000-00000000000b',
  (select case when player_a = '00000000-0000-0000-0000-00000000000b' then 2 else 1 end from matches where id = (select v from m where k = 'm3')),
  (select case when player_b = '00000000-0000-0000-0000-00000000000b' then 2 else 1 end from matches where id = (select v from m where k = 'm3')));
select test.ok((select wins from standings((select v from m where k = 'league')) where user_id = '00000000-0000-0000-0000-00000000000b') = 2, 'bob now has 2');
select test.ok((select current_round from leagues where id = (select v from m where k = 'league')) = 4, 'fixing an old round doesn''t start another');

-- Round 4: Alice wins, so both have 2. Head to head is also 2-2 (Alice won
-- rounds 1 and 4, Bob rounds 2 and 3): still tied, so a playoff.
select test.lock_both();
insert into m select 'm4', id from matches where round = 4;
select test.as_user('alice');
select report_result((select v from m where k = 'm4'), 'win', 2, 0);
select test.as_user('bob');
select confirm_result((select v from m where k = 'm4'));
select test.ok((select kind from rounds where league_id = (select v from m where k = 'league') and number = 5) = 'playoff', 'tied: playoff round');
select test.ok((select state from rounds where league_id = (select v from m where k = 'league') and number = 5) = 'playing', 'playoff is playing');
select test.ok((select count(*) from matches where round = 5) = 1, 'one playoff match');
select test.must_fail($$select lock_my_deck((select v from m where k = 'league'))$$, 'already locked');

-- Playoff: Bob wins. The league is over; playoff wins aren't league wins.
insert into m select 'm5', id from matches where round = 5;
select report_result((select v from m where k = 'm5'), 'win', 2, 1);
select test.as_user('alice');
select confirm_result((select v from m where k = 'm5'));
select test.ok((select status from leagues where id = (select v from m where k = 'league')) = 'complete', 'league complete');
select test.ok((select winner_ids from leagues where id = (select v from m where k = 'league')) = '{00000000-0000-0000-0000-00000000000b}', 'bob wins the league');
select test.ok((select wins from standings((select v from m where k = 'league')) where user_id = '00000000-0000-0000-0000-00000000000b') = 2, 'playoff not in standings');
select test.must_fail($$select set_result((select v from m where k = 'm5'), auth.uid())$$, 'while the league is running');

-- ------------------------------------------------- tiebreak rules, directly
reset role;
create function test.tie_league(rule text) returns uuid language plpgsql as $$
declare
  lid uuid;
  a uuid := '00000000-0000-0000-0000-00000000000a';
  b uuid := '00000000-0000-0000-0000-00000000000b';
  c uuid := '00000000-0000-0000-0000-00000000000c';
begin
  -- A beats B and C (2-0); B beats C twice (2-1). Both reach 2 wins together.
  insert into leagues (name, creator_id, status, settings, current_round)
  values ('Tie test', a, 'active', jsonb_build_object('winsToWin', 2, 'tiebreak', rule), 1) returning id into lid;
  insert into league_players (league_id, user_id) values (lid, a), (lid, b), (lid, c) on conflict do nothing;
  insert into rounds (league_id, number, state) values (lid, 1, 'playing');
  insert into matches (league_id, round, player_a, player_b, winner, confirmed) values
    (lid, 1, a, b, a, true),   -- A beats B
    (lid, 1, a, c, a, true),   -- A beats C
    (lid, 1, b, c, b, true),   -- B beats C
    (lid, 1, b, c, b, false);  -- B beats C again (unconfirmed yet)
  return lid;
end $$;

do $$
declare
  lid uuid;
  a uuid := '00000000-0000-0000-0000-00000000000a';
  b uuid := '00000000-0000-0000-0000-00000000000b';
begin
  -- A: 2-0, B: 2-1 after the last match. Head to head: A beat B. A wins.
  lid := test.tie_league('head_to_head');
  update matches set confirmed = true where league_id = lid;
  perform finish_round_if_done(lid);
  perform test.ok((select winner_ids from leagues where id = lid) = array[a], 'head to head');
  -- Fewest losses: A has 0, B has 1. A wins.
  lid := test.tie_league('fewest_losses');
  update matches set confirmed = true where league_id = lid;
  perform finish_round_if_done(lid);
  perform test.ok((select winner_ids from leagues where id = lid) = array[a], 'fewest losses');
  -- Shared: both.
  lid := test.tie_league('shared');
  update matches set confirmed = true where league_id = lid;
  perform finish_round_if_done(lid);
  perform test.ok((select winner_ids from leagues where id = lid) = array[a, b], 'shared');
  -- Playoff: a playoff round between A and B only.
  lid := test.tie_league('playoff');
  update matches set confirmed = true where league_id = lid;
  perform finish_round_if_done(lid);
  perform test.ok((select status from leagues where id = lid) = 'active', 'playoff: still running');
  perform test.ok((select count(*) from matches where league_id = lid and round = 2 and player_a in (a, b) and player_b in (a, b)) = 1, 'playoff A vs B');
  -- A drawn playoff means another one.
  update matches set confirmed = true where league_id = lid and round = 2;
  perform finish_round_if_done(lid);
  perform test.ok((select kind from rounds where league_id = lid and number = 3) = 'playoff', 'drawn playoff: again');
  update matches set confirmed = true, winner = b where league_id = lid and round = 3;
  perform finish_round_if_done(lid);
  perform test.ok((select winner_ids from leagues where id = lid) = array[b], 'playoff winner');
  delete from leagues where name = 'Tie test';
end $$;

select 'match tests passed';
