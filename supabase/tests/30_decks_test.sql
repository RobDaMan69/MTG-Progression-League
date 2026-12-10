-- Step 4 tests: round flow into deck building, deck validation, locking.
reset role;
create temp table d (k text primary key, v uuid);
grant all on d to authenticated;
set role authenticated;

-- A league where each player opens one 3-card pack containing exactly X1, X2, X3.
select test.as_user('alice');
with x as (insert into leagues (name, settings) values ('Deck test',
  '{"minPlayers":2,"maxPlayers":4,"packsByRound":[1],"minDeckSize":5,"freeBasics":true,"visibility":"after_lock"}') returning id)
insert into d select 'league', id from x;
create temp table inv2 as select invite_code from leagues where id = (select v from d where k = 'league');
insert into d select 'P', save_pack_type(null, $j${"name":"Fixed","size":3,
  "odds":{"common":{"g":3,"w":1},"uncommon":{"g":0,"w":0},"rare":{"g":0,"w":0},"mythic":{"g":0,"w":0}},
  "cards":[{"name":"X1","img":"https://cards.scryfall.io/x1.jpg","rarity":"common"},
           {"name":"X2","img":"https://cards.scryfall.io/x2.jpg","rarity":"common"},
           {"name":"X3","img":"https://cards.scryfall.io/x3.jpg","rarity":"common"}]}$j$);
insert into league_pack_types (league_id, pack_type_id) values ((select v from d where k = 'league'), (select v from d where k = 'P'));
select test.as_user('bob');
select join_league((select invite_code from inv2));
select test.as_user('alice');
select start_league((select v from d where k = 'league'));
insert into d select 'LP', id from league_packs where league_id = (select v from d where k = 'league');

-- Decks can be saved while packs are still being opened: Bob saves basics before opening anything.
select test.as_user('bob');
select save_deck((select v from d where k = 'league'), '[{"name":"Island","qty":5}]');
select test.must_fail($$select save_deck((select v from d where k = 'league'), '[{"name":"X1","qty":1},{"name":"Island","qty":4}]')$$, 'haven’t pulled X1');
select test.as_user('alice');

-- Bob opens his pack; Alice hasn't yet, so the round is still opening.
select test.as_user('bob');
select open_pack((select v from d where k = 'league'), (select v from d where k = 'LP'), gen_random_uuid());
select test.ok((select state from rounds where league_id = (select v from d where k = 'league')) = 'opening', 'still opening');
select save_deck((select v from d where k = 'league'), '[{"name":"X1","qty":1},{"name":"Island","qty":4}]');
select test.ok((select count(*) from deck_cards where card_name = 'X1') = 1, 'built with new pulls while others still open');
select test.must_fail($$select start_building((select v from d where k = 'league'))$$, 'only the league creator');

-- Alice opens hers: everyone is done, so deck building starts by itself.
select test.as_user('alice');
select open_pack((select v from d where k = 'league'), (select v from d where k = 'LP'), gen_random_uuid());
select test.ok((select state from rounds where league_id = (select v from d where k = 'league')) = 'building', 'building started automatically');
select test.must_fail($$select start_building((select v from d where k = 'league'))$$, 'isn’t in pack opening');

-- Validation.
select test.as_user('bob');
select test.must_fail($$select save_deck((select v from d where k = 'league'), '[{"name":"X1","qty":1},{"name":"X2","qty":1}]')$$, 'has 2 cards. It needs at least 5');
select test.must_fail($$select save_deck((select v from d where k = 'league'), '[{"name":"X1","qty":2},{"name":"Island","qty":3}]')$$, '2 copies of X1, but you pulled 1');
select test.must_fail($$select save_deck((select v from d where k = 'league'), '[{"name":"Sol Ring","qty":1},{"name":"Island","qty":4}]')$$, 'haven’t pulled Sol Ring');
select test.must_fail($$select save_deck((select v from d where k = 'league'), '[{"name":"X1","qty":0},{"name":"Island","qty":5}]')$$, 'isn’t valid');
select test.must_fail($$select save_deck((select v from d where k = 'league'), '{"X1":1}')$$, 'isn’t valid');
-- Free basics: any number, any basic. The same card listed twice is added up.
select save_deck((select v from d where k = 'league'), '[{"name":"X1","qty":1},{"name":"X2","qty":1},{"name":"Island","qty":2},{"name":"Island","qty":1}]');
select test.ok((select sum(qty) from deck_cards) = 5, 'deck saved');
select test.ok((select qty from deck_cards where card_name = 'Island') = 3, 'duplicate lines added up');
-- Saving again replaces it.
select save_deck((select v from d where k = 'league'), '[{"name":"X1","qty":1},{"name":"X2","qty":1},{"name":"X3","qty":1},{"name":"Forest","qty":2}]');
select test.ok((select string_agg(card_name || ':' || qty, ',' order by card_name) from deck_cards) = 'Forest:2,X1:1,X2:1,X3:1', 'deck replaced');
select test.must_fail($$insert into deck_cards (deck_id, card_name, qty) select id, 'X1', 9 from decks$$, 'permission denied');

-- Bob locks his deck. Then he can't change it, and the round waits for Alice.
select test.ok((select count(*) from decks where locked_at is not null) = 0, 'nothing locked yet');
select lock_my_deck((select v from d where k = 'league'));
select lock_my_deck((select v from d where k = 'league'));
select test.ok((select locked_at is not null from decks where user_id = auth.uid()), 'bob''s deck locked');
select test.must_fail($$select save_deck((select v from d where k = 'league'), '[{"name":"Swamp","qty":5}]')$$, 'your deck is locked');
select test.ok((select state from rounds where league_id = (select v from d where k = 'league')) = 'building', 'still building: alice hasn''t locked');

-- Alice can't see Bob's deck, and can't lock without saving one.
select test.as_user('alice');
select test.ok((select count(*) from decks where user_id <> auth.uid()) = 0, 'decks hidden before lock');
select test.ok((select bool_or(deck_locked) from round_progress((select v from d where k = 'league'))), 'progress shows bob locked');
select test.must_fail($$select lock_my_deck((select v from d where k = 'league'))$$, 'save your deck before locking');
select save_deck((select v from d where k = 'league'), '[{"name":"X3","qty":1},{"name":"Swamp","qty":4}]');
select save_deck((select v from d where k = 'league'), '[{"name":"X3","qty":1},{"name":"Swamp","qty":3},{"name":"Plains","qty":1}]');
select lock_my_deck((select v from d where k = 'league'));
select test.ok((select state from rounds where league_id = (select v from d where k = 'league')) = 'playing', 'everyone locked: playing');
select test.must_fail($$select save_deck((select v from d where k = 'league'), '[{"name":"Swamp","qty":5}]')$$, 'locked for this round');
select test.must_fail($$select lock_my_deck((select v from d where k = 'league'))$$, 'already locked');

-- Locked decks stay hidden from other players until the round ends.
select test.ok((select count(*) from decks where league_id = (select v from d where k = 'league')) = 1, 'bob''s deck hidden while playing');
reset role;
update rounds set state = 'complete' where league_id = (select v from d where k = 'league');
set role authenticated;
select test.as_user('alice');
select test.ok((select count(*) from decks where league_id = (select v from d where k = 'league')) = 2, 'bob''s deck visible after the round');
select test.ok((select count(*) from deck_cards dc join decks dd on dd.id = dc.deck_id where dd.league_id = (select v from d where k = 'league')) = 7, 'with its cards');
select test.ok((select count(*) from pulls where league_id = (select v from d where k = 'league')) = 6, 'bob''s pulls visible after the round');
reset role;
select 'deck tests passed';
