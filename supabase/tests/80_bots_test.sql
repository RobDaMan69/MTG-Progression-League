-- Test bots: a creator plays a league alone.
reset role;
delete from matches;
create temp table b (k text primary key, v uuid);
grant all on b to authenticated;
create function test.bv(key text) returns uuid language sql as $$ select v from b where k = key $$;
set role authenticated;

select test.as_user('carol');
with x as (insert into leagues (name, settings) values ('Solo test',
  '{"openingMode":"free","minPlayers":2,"maxPlayers":4,"packsByRound":[1],"minDeckSize":3,"winsToWin":5,"opponentsPerRound":1,"rewards":{"unbeatenPacks":0,"winlessCrafts":0}}') returning id)
insert into b select 'league', id from x;
insert into b select 'P', save_pack_type(null, $j${"name":"Solo","size":1,
  "odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":0},"rare":{"g":0,"w":0},"mythic":{"g":0,"w":0}},
  "cards":[{"name":"C1","img":"https://cards.scryfall.io/c1.jpg","rarity":"common"}]}$j$);
insert into league_pack_types (league_id, pack_type_id) values (test.bv('league'), test.bv('P'));

insert into b select 'bot1', add_test_player(test.bv('league'));
insert into b select 'bot2', add_test_player(test.bv('league'));
select test.ok((select count(*) from league_players where league_id = test.bv('league')) = 3, 'two bots joined');
select test.ok((select is_bot and display_name = 'Test bot 2' from profiles where id = test.bv('bot2')), 'bots are named and flagged');
select test.ok((select count(*) from search_players(test.bv('league'), 'Test bot')) = 0, 'bots can''t be invited');

select test.as_user('bob');
select test.must_fail($$select add_test_player(test.bv('league'))$$, 'Only the league creator');

-- Removing a bot and adding again reuses it.
select test.as_user('carol');
delete from league_players where league_id = test.bv('league') and user_id = test.bv('bot2');
select test.ok(add_test_player(test.bv('league')) = test.bv('bot2'), 'reuses a free bot');
select add_test_player(test.bv('league'));

select start_league(test.bv('league'));
select test.must_fail($$select add_test_player(test.bv('league'))$$, 'before the league starts');
insert into b select 'LP', id from league_packs where league_id = test.bv('league');

-- The round only waits for Carol.
select test.ok((select bool_and(opened = allowed and deck_locked) from round_progress(test.bv('league')) where user_id <> auth.uid()), 'bots count as done');
select open_pack(test.bv('league'), test.bv('LP'), gen_random_uuid());
select test.ok((select state from rounds where league_id = test.bv('league') and number = 1) = 'building', 'building once carol opened');
select save_deck(test.bv('league'), '[{"name":"Island","qty":3}]');
select lock_my_deck(test.bv('league'));
select test.ok((select state from rounds where league_id = test.bv('league') and number = 1) = 'playing', 'playing once carol locked');
select test.ok((select count(*) from matches where league_id = test.bv('league') and player_b is not null) >= 2, 'matches made');
select test.ok((select bool_and(confirmed and winner is not null) from matches
                 where league_id = test.bv('league') and auth.uid() not in (player_a, player_b)), 'bot vs bot decided');

-- Carol reports; the bot confirms and the round finishes.
select report_result(id, 'win') from matches where league_id = test.bv('league') and player_b is not null and auth.uid() in (player_a, player_b);
select test.ok((select bool_and(confirmed) from matches where league_id = test.bv('league')), 'bots confirm');
select test.ok((select state from rounds where league_id = test.bv('league') and number = 1) = 'complete', 'round done');
select start_next_round(test.bv('league'));
select test.ok((select current_round from leagues where id = test.bv('league')) = 2, 'next round');
reset role;
