-- Step 3 tests: the database pack roller, starting a league, opening packs.
-- Uses the helpers and users from 10_leagues_test.sql.
reset role;

-- ---------------------------------------------------------------- roller
create function test.pool(c int, u int, r int, m int) returns text[] language sql as $$
  select array_cat(array_cat(array_fill('common'::text, array[greatest(c,0)]), array_fill('uncommon'::text, array[greatest(u,0)])),
                   array_cat(array_fill('rare'::text, array[greatest(r,0)]), array_fill('mythic'::text, array[greatest(m,0)])))
$$;
create function test.odds(cg int, cw int, ug int, uw int, rg int, rw int, mg int, mw int) returns jsonb language sql as $$
  select jsonb_build_object('common', jsonb_build_object('g', cg, 'w', cw), 'uncommon', jsonb_build_object('g', ug, 'w', uw),
                            'rare', jsonb_build_object('g', rg, 'w', rw), 'mythic', jsonb_build_object('g', mg, 'w', mw))
$$;

do $$
declare
  pool text[] := test.pool(40, 20, 10, 5);
  d jsonb := test.odds(10, 70, 3, 20, 1, 8, 0, 2);
  picks int[];
  rs text[];
  mythics int := 0;
begin
  -- Fills the pack, honours guarantees, never repeats a card.
  for n in 1 .. 300 loop
    picks := public.roll_indexes(pool, 15, d);
    rs := array(select pool[i] from unnest(picks) i);
    perform test.ok(array_length(picks, 1) = 15, 'pack filled');
    perform test.ok((select count(distinct i) from unnest(picks) i) = 15, 'no repeats');
    perform test.ok((select count(*) from unnest(rs) x where x = 'common') >= 10, 'commons guaranteed');
    perform test.ok((select count(*) from unnest(rs) x where x = 'uncommon') >= 3, 'uncommons guaranteed');
    perform test.ok((select count(*) from unnest(rs) x where x in ('rare', 'mythic')) >= 1, 'rare slot');
  end loop;

  -- Guarantees come first, in rarity order.
  rs := test.pool(10, 10, 10, 0);
  picks := public.roll_indexes(rs, 5, test.odds(2, 1, 0, 0, 1, 0, 0, 0));
  perform test.ok(rs[picks[1]] = 'common' and rs[picks[2]] = 'common', 'commons first');
  perform test.ok(rs[picks[3]] = 'rare', 'then the rare');
  perform test.ok(rs[picks[4]] = 'common' and rs[picks[5]] = 'common', 'rest by weight: only common has weight');

  -- Short pool: short pack. Empty pool: empty pack.
  perform test.ok(array_length(public.roll_indexes(test.pool(3, 0, 1, 0), 15, d), 1) = 4, 'short pack');
  perform test.ok(coalesce(array_length(public.roll_indexes('{}', 15, d), 1), 0) = 0, 'empty pool');

  -- A rarity with no cards is skipped and the weights renormalize.
  for n in 1 .. 100 loop
    perform test.ok(array_length(public.roll_indexes(test.pool(50, 50, 0, 0), 10, test.odds(0, 1, 0, 1, 0, 0, 0, 1000)), 1) = 10, 'renormalized');
  end loop;

  -- Weight 0 is never drawn in the weighted slots.
  for n in 1 .. 100 loop
    picks := public.roll_indexes(test.pool(50, 0, 0, 50), 10, test.odds(0, 1, 0, 0, 0, 0, 0, 0));
    perform test.ok((select count(*) from unnest(picks) i where i > 50) = 0, 'no weight-0 mythics');
  end loop;

  -- Rare 7 vs mythic 1: a mythic about 1 pack in 8.
  pool := test.pool(0, 0, 20, 5);
  for n in 1 .. 20000 loop
    if pool[(public.roll_indexes(pool, 1, test.odds(0, 0, 0, 0, 0, 7, 0, 1)))[1]] = 'mythic' then mythics := mythics + 1; end if;
  end loop;
  perform test.ok(mythics between 20000 * 0.11 and 20000 * 0.14, format('mythic rate %s / 20000', mythics));
end $$;

-- ---------------------------------------------------------------- flow
create temp table o (k text primary key, v uuid);
grant all on o to authenticated;
set role authenticated;

select test.as_user('alice');
with x as (insert into leagues (name, settings) values ('Opening test',
  '{"minPlayers":2,"maxPlayers":4,"packsByRound":[2,1],"packChoice":"limited","maxPerPackType":1,"visibility":"after_lock"}') returning id)
insert into o select 'league', id from x;
create temp table inv as select invite_code from leagues where id = (select v from o where k = 'league');
insert into o select 'A', save_pack_type(null, $j${"name":"Pack A","size":3,
  "odds":{"common":{"g":2,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":1,"w":0},"mythic":{"g":0,"w":0}},
  "cards":[{"name":"A1","img":"https://cards.scryfall.io/a1.jpg","rarity":"common"},
           {"name":"A2","img":"https://cards.scryfall.io/a2.jpg","rarity":"common"},
           {"name":"A3","img":"https://cards.scryfall.io/a3.jpg","rarity":"common"},
           {"name":"A4","img":"https://cards.scryfall.io/a4.jpg","rarity":"rare"}]}$j$);
insert into o select 'B', save_pack_type(null, '{"name":"Pack B","size":2,"odds":{"common":{"g":0,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}');
insert into league_pack_types (league_id, pack_type_id) select (select v from o where k = 'league'), v from o where k in ('A', 'B');

-- Only the creator can start; the league needs players and non-empty packs.
select test.as_user('bob');
select test.must_fail($$select start_league((select v from o where k = 'league'))$$, 'only the league creator');
select test.as_user('alice');
select test.must_fail($$select start_league((select v from o where k = 'league'))$$, 'at least 2 players');
select test.as_user('bob');
select join_league((select invite_code from inv));
select test.as_user('alice');
select test.must_fail($$select start_league((select v from o where k = 'league'))$$, 'has no cards');
select save_pack_type((select v from o where k = 'B'), $j${"name":"Pack B","size":2,
  "odds":{"common":{"g":0,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},
  "cards":[{"name":"B1","img":"https://cards.scryfall.io/b1.jpg","rarity":"common"},
           {"name":"B2","img":"https://cards.scryfall.io/b2.jpg","rarity":"uncommon"}]}$j$);
select start_league((select v from o where k = 'league'));
select test.must_fail($$select start_league((select v from o where k = 'league'))$$, 'already started');
select test.ok((select status = 'active' and current_round = 1 from leagues where id = (select v from o where k = 'league')), 'league active, round 1');
select test.ok((select state from rounds where league_id = (select v from o where k = 'league')) = 'opening', 'round 1 opening');
select test.ok((select count(*) from league_packs where league_id = (select v from o where k = 'league')) = 2, 'packs copied');

-- Editing the original pack afterwards doesn't change the league's copy.
select save_pack_type((select v from o where k = 'A'), '{"name":"Changed","size":1,"odds":{"common":{"g":0,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}},"cards":[]}');
select test.ok((select string_agg(name, ',' order by position) from league_packs where league_id = (select v from o where k = 'league')) = 'Pack A,Pack B', 'league copy unchanged');
insert into o select 'LA', id from league_packs where league_id = (select v from o where k = 'league') and name = 'Pack A';
insert into o select 'LB', id from league_packs where league_id = (select v from o where k = 'league') and name = 'Pack B';

-- Settings and pack choices are locked now.
update leagues set settings = '{}' where id = (select v from o where k = 'league');
select test.ok((select settings ->> 'packChoice' from leagues where id = (select v from o where k = 'league')) = 'limited', 'settings locked');

-- Bob opens Pack A. The same request twice gives the same pack, not a second roll.
select test.as_user('bob');
insert into o select 'open1', open_pack((select v from o where k = 'league'), (select v from o where k = 'LA'), '11111111-1111-1111-1111-111111111111');
select test.ok(open_pack((select v from o where k = 'league'), (select v from o where k = 'LA'), '11111111-1111-1111-1111-111111111111') = (select v from o where k = 'open1'), 'repeat returns same pack');
select test.ok((select count(*) from pulls where opened_pack_id = (select v from o where k = 'open1')) = 3, 'three cards pulled');
select test.ok((select count(*) from pulls where opened_pack_id = (select v from o where k = 'open1') and rarity = 'rare') = 1, 'rare guaranteed');
select test.ok((select count(*) from opened_packs where user_id = auth.uid()) = 1, 'only one pack opened');

-- Limited choice: one of each type per round. Allowance: 2 packs in round 1.
select test.must_fail($$select open_pack((select v from o where k = 'league'), (select v from o where k = 'LA'), gen_random_uuid())$$, 'at most 1 of “Pack A”');
select open_pack((select v from o where k = 'league'), (select v from o where k = 'LB'), gen_random_uuid());
select test.must_fail($$select open_pack((select v from o where k = 'league'), (select v from o where k = 'LB'), gen_random_uuid())$$, 'opened all your packs');
select test.ok((select count(*) from pulls where user_id = auth.uid()) = 5, 'bob has 5 cards');

-- Nobody writes pulls directly, and packs from elsewhere don't work.
select test.must_fail($$insert into pulls (opened_pack_id, league_id, user_id, round, card_name, rarity, position) select v, (select v from o where k = 'league'), auth.uid(), 1, 'A4', 'rare', 9 from o where k = 'open1'$$, 'permission denied');
select test.must_fail($$insert into opened_packs (league_id, user_id, round, league_pack_id, request_id) values ((select v from o where k = 'league'), auth.uid(), 1, (select v from o where k = 'LA'), gen_random_uuid())$$, 'permission denied');
select test.must_fail($$select open_pack((select v from o where k = 'league'), (select v from o where k = 'A'), gen_random_uuid())$$, 'isn’t part of this league');

-- Outsiders can't open or look.
select test.as_user('carol');
select test.must_fail($$select open_pack((select v from o where k = 'league'), (select v from o where k = 'LA'), gen_random_uuid())$$, 'not in this league');
select test.ok((select count(*) from pulls where league_id = (select v from o where k = 'league')) = 0, 'outsider sees no pulls');
select test.ok((select count(*) from league_packs where league_id = (select v from o where k = 'league')) = 0, 'outsider sees no league packs');

-- Alice sees progress counts, but not Bob's cards until decks lock.
select test.as_user('alice');
select test.ok((select opened from round_progress((select v from o where k = 'league')) where user_id = '00000000-0000-0000-0000-00000000000b') = 2, 'progress counts');
select test.ok((select allowed from round_progress((select v from o where k = 'league')) limit 1) = 2, 'allowance shown');
select test.ok((select count(*) from pulls where league_id = (select v from o where k = 'league')) = 0, 'bob''s pulls hidden before lock');
select test.ok((select count(*) from opened_packs where league_id = (select v from o where k = 'league')) = 0, 'bob''s packs hidden before lock');

select test.must_fail($$select lock_my_deck((select v from o where k = 'league'))$$, 'save your deck before locking');

-- Default visibility: other players' cards from a round show once that round ends.
reset role;
update rounds set state = 'playing' where league_id = (select v from o where k = 'league');
set role authenticated;
select test.as_user('alice');
select test.ok((select count(*) from pulls where league_id = (select v from o where k = 'league')) = 0, 'bob''s pulls still hidden while playing');
reset role;
update rounds set state = 'complete' where league_id = (select v from o where k = 'league');
set role authenticated;
select test.as_user('alice');
select test.ok((select count(*) from pulls where league_id = (select v from o where k = 'league')) = 5, 'bob''s pulls visible after the round ends');
select test.must_fail($$select open_pack((select v from o where k = 'league'), (select v from o where k = 'LA'), gen_random_uuid())$$, 'opening is closed');

-- Round allowance: last number repeats.
reset role;
select test.ok(public.packs_for_round('{"packsByRound":[6,3,2]}', 1) = 6 and public.packs_for_round('{"packsByRound":[6,3,2]}', 5) = 2, 'packs per round');
select 'opening tests passed' as result;
