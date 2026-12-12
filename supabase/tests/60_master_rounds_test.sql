-- Master Pack rounds: Master Packs first, then only packs their rares and mythics unlocked.
reset role;
create temp table mr (k text primary key, v uuid);
grant all on mr to authenticated;
create function test.mv(key text) returns uuid language sql as $$ select v from mr where k = key $$;
-- Carol designs these, so the earlier tests' packs don't get in the way.
set role authenticated;
select test.as_user('carol');

-- Lands: rare L-R. Aggro: rare A-R. Control: commons only (can't be unlocked).
insert into mr select 'lands', save_pack_type(null, $j${"name":"Lands","size":1,
  "odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":0},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":0}},
  "cards":[{"name":"L-C","img":"https://cards.scryfall.io/lc.jpg","rarity":"common"},
           {"name":"L-R","img":"https://cards.scryfall.io/lr.jpg","rarity":"rare"}]}$j$);
insert into mr select 'aggro', save_pack_type(null, $j${"name":"Aggro","size":1,
  "odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":0},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":0}},
  "cards":[{"name":"A-C","img":"https://cards.scryfall.io/ac.jpg","rarity":"common"},
           {"name":"A-R","img":"https://cards.scryfall.io/ar.jpg","rarity":"rare"}]}$j$);
insert into mr select 'control', save_pack_type(null, $j${"name":"Control","size":1,
  "odds":{"common":{"g":1,"w":1},"uncommon":{"g":0,"w":0},"rare":{"g":0,"w":0},"mythic":{"g":0,"w":0}},
  "cards":[{"name":"K-C","img":"https://cards.scryfall.io/kc.jpg","rarity":"common"}]}$j$);
-- Not in the league: its rare must not end up in the league's Master Pack.
select save_pack_type(null, $j${"name":"Unused","size":1,
  "odds":{"common":{"g":0,"w":0},"uncommon":{"g":0,"w":0},"rare":{"g":1,"w":1},"mythic":{"g":0,"w":0}},
  "cards":[{"name":"U-R","img":"https://cards.scryfall.io/ur.jpg","rarity":"rare"}]}$j$);

with x as (insert into leagues (name, settings) values ('Master test',
  '{"minPlayers":2,"maxPlayers":4,"openingMode":"master","masterPacks":2,"packsByRound":[3],"minDeckSize":3,
    "rewards":{"unbeatenPacks":0,"winlessCrafts":0}}') returning id)
insert into mr select 'league', id from x;
create temp table inv6 as select invite_code from leagues where id = test.mv('league');
grant select on inv6 to authenticated;
insert into league_pack_types (league_id, pack_type_id) values (test.mv('league'), test.mv('lands')), (test.mv('league'), test.mv('aggro')), (test.mv('league'), test.mv('control'));
select test.as_user('dave');
select join_league((select invite_code from inv6));
select test.as_user('carol');

-- The league makes its own Master Pack: size 1, one guaranteed rare, so every
-- Master Pack gives exactly one rare.
update leagues set settings = settings || '{"masterSize":1,"masterRares":1}' where id = test.mv('league');
select start_league(test.mv('league'));
insert into mr select 'LM', id from league_packs where league_id = test.mv('league') and is_master;
insert into mr select 'LL', id from league_packs where league_id = test.mv('league') and name = 'Lands';
insert into mr select 'LA', id from league_packs where league_id = test.mv('league') and name = 'Aggro';
insert into mr select 'LK', id from league_packs where league_id = test.mv('league') and name = 'Control';
select test.ok((select string_agg(card_name, ',' order by card_name) from league_pack_cards where league_pack_id = test.mv('LM'))
  = 'A-C,A-R,K-C,L-C,L-R', 'league master pack: only the league''s cards');
select test.ok((select name || size || (odds -> 'rare' ->> 'g') from league_packs where id = test.mv('LM')) = 'Master Pack11', 'master pack from the league settings');
select test.ok((select source_id is null and position = 0 from league_packs where id = test.mv('LM')), 'made by the league, shown first');
select test.ok((select odds -> 'upgrade' = '{"chance":10,"rare":70,"mythic":30,"rareSlots":true}' from league_packs where id = test.mv('LM')), 'master pack upgrade odds');
select test.ok((select count(*) from league_packs where league_id = test.mv('league')) = 4, 'three packs and the master');
select test.ok((select allowed from round_progress(test.mv('league')) where user_id = auth.uid()) = 5, '2 master + 3 packs');

-- Master Packs first.
select test.must_fail($$select open_pack(test.mv('league'), test.mv('LL'), gen_random_uuid())$$, 'open your master packs first');
select open_pack(test.mv('league'), test.mv('LM'), gen_random_uuid());
select test.must_fail($$select open_pack(test.mv('league'), test.mv('LL'), gen_random_uuid())$$, 'open your master packs first');
select open_pack(test.mv('league'), test.mv('LM'), gen_random_uuid());
select test.must_fail($$select open_pack(test.mv('league'), test.mv('LM'), gen_random_uuid())$$, 'all your master packs');
select test.ok((select count(*) from pulls where user_id = auth.uid() and league_id = test.mv('league') and rarity = 'rare') = 2, 'a rare in each master pack');

-- Whatever rares came out unlock exactly their packs; Control never unlocks.
select test.ok((select count(*) from unlocked_packs(test.mv('league'), auth.uid(), 1) where league_pack_id = test.mv('LK')) = 0, 'control locked');
select test.must_fail($$select open_pack(test.mv('league'), test.mv('LK'), gen_random_uuid())$$, 'isn’t unlocked');
create temp table unl as select distinct league_pack_id id from unlocked_packs(test.mv('league'), '00000000-0000-0000-0000-00000000000c', 1);
grant select on unl to authenticated;
select test.ok((select count(*) from unl) between 1 and 2, 'unlocked by the rares pulled');
select test.ok((select bool_and(exists (select 1 from pulls p join league_pack_cards c on c.card_name = p.card_name
                  where p.user_id = auth.uid() and p.league_id = test.mv('league') and p.rarity = 'rare' and c.league_pack_id = unl.id))
                from unl), 'each unlocked pack holds a pulled rare');
-- Three packs from what's unlocked, in any mix.
select open_pack(test.mv('league'), (select id from unl limit 1), gen_random_uuid()) from generate_series(1, 3);
select test.must_fail($$select open_pack(test.mv('league'), (select id from unl limit 1), gen_random_uuid())$$, 'opened all your packs');
-- Someone else's unlocks aren't visible.
select test.as_user('dave');
select test.ok((select count(*) from unlocked_packs(test.mv('league'), '00000000-0000-0000-0000-00000000000c', 1)) = 0, 'unlocks are private');
reset role;
select 'master round tests passed';

-- The roller's upgrades: 10 cards = 6 commons, 3 uncommons, 1 guaranteed rare;
-- each common or uncommon slot has 10% to be a rare (70%) or mythic (30%).
reset role;
create temp table _rolls as
  with pool as (
    select array_agg(r order by n) rars from (
      select n, case when n <= 400 then 'common' when n <= 700 then 'uncommon' when n <= 900 then 'rare' else 'mythic' end r
        from generate_series(1, 1000) n) x)
  select t, (select array_agg(pool.rars[i]) from unnest(roll_indexes(pool.rars, 10,
           '{"common":{"g":6,"w":70},"uncommon":{"g":3,"w":20},"rare":{"g":1,"w":8},"mythic":{"g":0,"w":2},
             "upgrade":{"chance":10,"rare":70,"mythic":30}}')) i) got
    from pool, generate_series(1, 3000) t;
select test.ok((select bool_and(array_length(got, 1) = 10) from _rolls), 'always 10 cards');
select test.ok((select bool_and((select count(*) from unnest(got) x where x in ('rare', 'mythic')) >= 1) from _rolls), 'always a rare or better');
select test.ok((select bool_and((select count(*) from unnest(got) x where x = 'common') <= 6
                            and (select count(*) from unnest(got) x where x = 'uncommon') <= 3) from _rolls), 'commons and uncommons only lose slots');
create temp table _up as
  select (select count(*) from _rolls, unnest(got) x where x in ('rare', 'mythic')) - (select count(*) from _rolls) as upgraded,
         (select count(*) from _rolls, unnest(got) x where x = 'mythic') as mythics,
         (select count(*) * 9 from _rolls) as slots;
select test.ok((select upgraded::numeric / slots between 0.085 and 0.115 from _up), 'about 10% of slots upgraded');
select test.ok((select mythics::numeric / upgraded between 0.25 and 0.35 from _up), 'about 30% of upgrades are mythic');
-- Without upgrade odds nothing changes.
select test.ok((select bool_and(x = 'common') from unnest((select array_agg(r) from (select 'common'::text r from generate_series(1, 6)) y)) x), 'sanity');
select test.ok((with pool as (select array['common','common','common','rare','mythic'] rars)
  select (select array_agg(pool.rars[i] order by pool.rars[i]) from unnest(roll_indexes(pool.rars, 3, '{"common":{"g":3,"w":0},"uncommon":{"g":0,"w":0},"rare":{"g":0,"w":0},"mythic":{"g":0,"w":0}}')) i)
    = array['common','common','common'] from pool), 'no upgrade odds: rolls as before');
-- rareSlots: the guaranteed rare is a mythic about 30% of the time.
create temp table _rs as
  with pool as (
    select array_agg(r order by n) rars from (
      select n, case when n <= 400 then 'common' when n <= 700 then 'uncommon' when n <= 900 then 'rare' else 'mythic' end r
        from generate_series(1, 1000) n) x)
  select (select array_agg(pool.rars[i]) from unnest(roll_indexes(pool.rars, 10,
           '{"common":{"g":6,"w":70},"uncommon":{"g":3,"w":20},"rare":{"g":1,"w":8},"mythic":{"g":0,"w":2},
             "upgrade":{"chance":0,"rare":70,"mythic":30,"rareSlots":true}}')) i) got
    from pool, generate_series(1, 3000) t;
select test.ok((select bool_and((select count(*) from unnest(got) x where x in ('rare', 'mythic')) = 1) from _rs), 'rareSlots: one rare or mythic');
select test.ok((select avg((select count(*) from unnest(got) x where x = 'mythic')) between 0.26 and 0.34 from _rs), 'rareSlots: about 30% mythic');
select test.ok((select pool.rars[i] from unnest(roll_indexes(array['common','mythic'], 2,
  '{"common":{"g":1,"w":0},"uncommon":{"g":0,"w":0},"rare":{"g":1,"w":0},"mythic":{"g":0,"w":0},"upgrade":{"chance":0,"rare":100,"mythic":0,"rareSlots":true}}')) i,
  (select array['common','mythic'] rars) pool where pool.rars[i] = 'mythic') = 'mythic', 'rareSlots: a mythic when no rares are left');
select 'upgrade tests passed';
