-- Rewards (x-0: extra pack, 0-x: craft) and the Master Pack.
reset role;
delete from matches;
create temp table r (k text primary key, v uuid);
grant all on r to authenticated;
create function test.rv(key text) returns uuid language sql as $$ select v from r where k = key $$;
create function test.lock_both_r() returns void language sql as $$
  select test.as_user('alice');
  select save_deck(test.rv('league'), '[{"name":"Island","qty":3}]');
  select lock_my_deck(test.rv('league'));
  select test.as_user('bob');
  select save_deck(test.rv('league'), '[{"name":"Swamp","qty":3}]');
  select lock_my_deck(test.rv('league'));
$$;
set role authenticated;

-- A 2-card pack that always gives C1 and C2, and also holds a rare and a mythic.
select test.as_user('alice');
with x as (insert into leagues (name, settings) values ('Reward test',
  '{"minPlayers":2,"maxPlayers":4,"packsByRound":[1],"minDeckSize":3,"winsToWin":5,"opponentsPerRound":1}') returning id)
insert into r select 'league', id from x;
insert into r select 'P', save_pack_type(null, $j${"name":"Fixed","size":2,
  "odds":{"common":{"g":2,"w":1},"uncommon":{"g":0,"w":0},"rare":{"g":0,"w":0},"mythic":{"g":0,"w":0}},
  "cards":[{"name":"C1","img":"https://cards.scryfall.io/c1.jpg","rarity":"common"},
           {"name":"C2","img":"https://cards.scryfall.io/c2.jpg","rarity":"common"},
           {"name":"R1","img":"https://cards.scryfall.io/r1.jpg","rarity":"rare"},
           {"name":"M1","img":"https://cards.scryfall.io/m1.jpg","rarity":"mythic"}]}$j$);
insert into league_pack_types (league_id, pack_type_id) values (test.rv('league'), test.rv('P'));
create temp table inv5 as select invite_code from leagues where id = test.rv('league');
grant select on inv5 to authenticated;
select test.as_user('bob');
select join_league((select invite_code from inv5));
select test.as_user('alice');
select start_league(test.rv('league'));
insert into r select 'LP', id from league_packs where league_id = test.rv('league');

-- Round 1: Alice beats Bob, so she's 1-0 and he's 0-1.
select test.lock_both_r();
select test.as_user('alice');
select report_result((select id from matches where league_id = test.rv('league')), 'win');
select test.as_user('bob');
select confirm_result((select id from matches where league_id = test.rv('league')));
select test.as_user('alice');
select start_next_round(test.rv('league'));
select test.ok((select current_round from leagues where id = test.rv('league')) = 2, 'round 2');
select test.as_user('bob');

-- Alice: one extra pack. Bob: one craft, no extra pack.
select test.ok((select allowed from round_progress(test.rv('league')) where user_id = '00000000-0000-0000-0000-00000000000a') = 2, 'unbeaten: extra pack');
select test.ok((select allowed from round_progress(test.rv('league')) where user_id = '00000000-0000-0000-0000-00000000000b') = 1, 'winless: no extra pack');
select test.ok((select count(*) from crafts) = 1, 'bob sees his craft');
select test.as_user('alice');
select test.ok((select count(*) from crafts) = 0, 'alice has no craft, and can''t see bob''s');
select test.must_fail($$select craft_card(test.rv('league'), test.rv('LP'), 'R1')$$, 'no crafts left');

-- Bob crafts: only from a pack he's opened this round, and only a rare or mythic in it.
select test.as_user('bob');
select test.must_fail($$select craft_card(test.rv('league'), test.rv('LP'), 'R1')$$, 'open that pack');
select open_pack(test.rv('league'), test.rv('LP'), gen_random_uuid());
select test.must_fail($$select craft_card(test.rv('league'), test.rv('LP'), 'C1')$$, 'only craft a rare');
select test.must_fail($$select craft_card(test.rv('league'), test.rv('LP'), 'M1')$$, 'only craft a rare');
select test.must_fail($$select craft_card(test.rv('league'), test.rv('LP'), 'Sol Ring')$$, 'isn’t in that pack');
select craft_card(test.rv('league'), test.rv('LP'), 'R1');
select test.ok((select crafted and rarity = 'rare' from pulls where user_id = auth.uid() and card_name = 'R1'), 'crafted into the collection');
select test.ok((select card_name from crafts) = 'R1', 'craft used');
select test.must_fail($$select craft_card(test.rv('league'), test.rv('LP'), 'R1')$$, 'no crafts left');
select test.must_fail($$insert into pulls (opened_pack_id, league_id, user_id, round, card_name, rarity, position) select id, league_id, user_id, round, 'R1', 'rare', 9 from opened_packs where user_id = auth.uid() limit 1$$, 'permission denied');
-- The crafted card can go in his deck.
select save_deck(test.rv('league'), '[{"name":"R1","qty":1},{"name":"Swamp","qty":2}]');

-- Round 2: a draw. Nobody is x-0 or 0-x, so no rewards in round 3.
select test.as_user('alice');
select save_deck(test.rv('league'), '[{"name":"Island","qty":3}]');
select lock_my_deck(test.rv('league'));
select test.as_user('bob');
select lock_my_deck(test.rv('league'));
select report_result((select id from matches where league_id = test.rv('league') and round = 2), 'draw');
select test.as_user('alice');
select confirm_result((select id from matches where league_id = test.rv('league') and round = 2));
select start_next_round(test.rv('league'));
select test.ok((select current_round from leagues where id = test.rv('league')) = 3, 'round 3');
select test.ok((select bool_and(allowed = 1) from round_progress(test.rv('league'))), 'draw: no extra packs');
reset role;
select test.ok((select count(*) from crafts where round = 3) = 0, 'draw: no crafts');

-- Crafts close when your deck is locked.
insert into crafts (league_id, user_id, round, earned_in) values (test.rv('league'), '00000000-0000-0000-0000-00000000000b', 3, 2);
insert into round_bonus (league_id, user_id, round, packs, reasons) values (test.rv('league'), '00000000-0000-0000-0000-00000000000b', 3, 1, array['catch_up']);
set role authenticated;
select test.as_user('bob');
select open_pack(test.rv('league'), test.rv('LP'), gen_random_uuid());
select test.must_fail($$select craft_card(test.rv('league'), test.rv('LP'), 'R1')$$, 'Open all your packs');
select open_pack(test.rv('league'), test.rv('LP'), gen_random_uuid());
select save_deck(test.rv('league'), '[{"name":"Swamp","qty":3}]');
select lock_my_deck(test.rv('league'));
select test.must_fail($$select craft_card(test.rv('league'), test.rv('LP'), 'R1')$$, 'deck is locked');

-- ------------------------------------------------------------ master pack
select test.as_user('alice');
-- A second pack: C1 again (as uncommon here) and a new card.
insert into r select 'Q', save_pack_type(null, $j${"name":"Second","size":2,
  "odds":{"common":{"g":0,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},
  "cards":[{"name":"C1","img":"https://cards.scryfall.io/c1.jpg","rarity":"uncommon"},
           {"name":"Z1","img":"https://cards.scryfall.io/z1.jpg","rarity":"rare"}]}$j$);
insert into r select 'M', create_master_pack();
select test.ok(create_master_pack() = test.rv('M'), 'only one master pack');
select test.ok((select name from pack_types where id = test.rv('M')) = 'Master Pack', 'named Master Pack');
select test.ok((select count(*) = count(distinct card_name) from pack_type_cards where pack_type_id = test.rv('M')), 'one copy each');
select test.ok((select count(distinct c.card_name) from pack_type_cards c join pack_types t on t.id = c.pack_type_id
                 where t.owner_id = auth.uid() and not t.is_master)
             = (select count(*) from pack_type_cards where pack_type_id = test.rv('M')), 'every card from every pack');
select test.ok((select count(*) from pack_type_cards where pack_type_id = test.rv('M') and card_name in ('C1', 'C2', 'R1', 'M1', 'Z1')) = 5, 'all five');
select test.ok((select rarity from pack_type_cards where pack_type_id = test.rv('M') and card_name = 'C1') = 'common', 'rarity from the first pack');
-- Adding a card to a pack adds it to the master; its own list can't be edited.
select save_pack_type(test.rv('Q'), $j${"name":"Second","size":2,
  "odds":{"common":{"g":0,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},
  "cards":[{"name":"C1","img":"https://cards.scryfall.io/c1.jpg","rarity":"uncommon"},
           {"name":"Z1","img":"https://cards.scryfall.io/z1.jpg","rarity":"rare"},
           {"name":"Z2","img":"https://cards.scryfall.io/z2.jpg","rarity":"mythic"}]}$j$);
select test.ok((select count(*) from pack_type_cards where pack_type_id = test.rv('M') and card_name = 'Z2') = 1, 'new card added');
select save_pack_type(test.rv('M'), '{"name":"Everything","size":10,"odds":{"common":{"g":5,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}');
select test.ok((select name || size from pack_types where id = test.rv('M')) = 'Everything10', 'master settings editable');
select test.ok((select count(*) from pack_type_cards where pack_type_id = test.rv('M')) >= 6, 'master cards kept');
-- Deleting a pack takes away cards only it had.
delete from pack_types where id = test.rv('Q');
select test.ok((select count(*) from pack_type_cards where pack_type_id = test.rv('M') and card_name in ('Z1', 'Z2')) = 0, 'deleted pack''s cards gone');
select test.ok((select count(*) from pack_type_cards where pack_type_id = test.rv('M') and card_name = 'C1') = 1, 'shared card kept');
-- Bob can't see it.
select test.as_user('bob');
select test.ok((select count(*) from pack_types where id = test.rv('M')) = 0, 'master pack private');
reset role;
select 'reward tests passed';
