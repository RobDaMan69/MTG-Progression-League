-- Master Packs (0032): designed-pack odds, Black Lotus cover, and power cards.
reset role;
create temp table pw (k text primary key, v uuid);
grant all on pw to authenticated;
create function test.pw(key text) returns uuid language sql as $$ select v from pw where k = key $$;
set role authenticated;
select test.as_user('carol');

insert into pw select 'pack', save_pack_type(null, $j${"name":"Power test","size":3,
  "odds":{"common":{"g":2,"w":0},"uncommon":{"g":0,"w":0},"rare":{"g":1,"w":1},"mythic":{"g":0,"w":0}},
  "cards":[{"name":"P-C1","img":"https://cards.scryfall.io/pc1.jpg","rarity":"common"},
           {"name":"P-C2","img":"https://cards.scryfall.io/pc2.jpg","rarity":"common"},
           {"name":"P-U1","img":"https://cards.scryfall.io/pu1.jpg","rarity":"uncommon"},
           {"name":"P-U2","img":"https://cards.scryfall.io/pu2.jpg","rarity":"uncommon"},
           {"name":"P-U3","img":"https://cards.scryfall.io/pu3.jpg","rarity":"uncommon"},
           {"name":"P-R","img":"https://cards.scryfall.io/pr.jpg","rarity":"rare"},
           {"name":"P-R2","img":"https://cards.scryfall.io/pr2.jpg","rarity":"rare"},
           {"name":"P-R3","img":"https://cards.scryfall.io/pr3.jpg","rarity":"rare"}]}$j$);

-- Two leagues: power cards on (the default) and off.
with x as (insert into leagues (name, settings) values ('Power on',
  '{"minPlayers":1,"maxPlayers":4,"openingMode":"master","masterPacks":3,"masterSize":5,"masterRares":1,"packsByRound":[0],"rewards":{"unbeatenPacks":0,"winlessCrafts":0}}') returning id)
insert into pw select 'on', id from x;
with x as (insert into leagues (name, settings) values ('Power off',
  '{"minPlayers":1,"maxPlayers":4,"openingMode":"master","masterPower":false,"packsByRound":[1]}') returning id)
insert into pw select 'off', id from x;
insert into league_pack_types (league_id, pack_type_id) values (test.pw('on'), test.pw('pack')), (test.pw('off'), test.pw('pack'));
select start_league(test.pw('on'));
select start_league(test.pw('off'));
insert into pw select 'mon', id from league_packs where league_id = test.pw('on') and is_master;
insert into pw select 'moff', id from league_packs where league_id = test.pw('off') and is_master;

select test.ok((select odds -> 'power' ->> 'oneIn' = '300' and jsonb_array_length(odds -> 'power' -> 'cards') = 11
                  and odds -> 'power' -> 'cards' ? 'Black Lotus' and odds -> 'power' -> 'cards' ? 'Gleemox'
                from league_packs where id = test.pw('mon')), 'power cards on: 1 in 300, all eleven');
select test.ok((select not (odds ? 'power') from league_packs where id = test.pw('moff')), 'power cards off');
select test.ok((select odds -> 'upgrade' ->> 'chance' = '7' and odds -> 'common' ->> 'w' = '0' and odds -> 'rare' ->> 'w' = '7'
                  and odds -> 'mythic' ->> 'w' = '3' from league_packs where id = test.pw('moff')), 'master odds match designed packs');
select test.ok((select bool_and(cover_art like '%b0faa7f2-b547-42c4-a810-839da50dadfe%' and cover_artist = 'Christopher Rush')
                from league_packs where is_master and league_id in (test.pw('on'), test.pw('off'))), 'Black Lotus cover');
select test.ok((select count(*) from power_cards) = 11, 'power card list is readable');

-- Make every pack hit: each Master Pack then holds exactly one power card, as a
-- mythic in place of a common, and keeps its guaranteed rare and its size.
reset role;
update league_packs set odds = jsonb_set(odds, '{power,oneIn}', '1') where id = test.pw('mon');
set role authenticated;
select test.as_user('carol');
select open_pack(test.pw('on'), test.pw('mon'), gen_random_uuid()) from generate_series(1, 3);
create temp table pwp as
  select p.opened_pack_id, p.card_name, p.rarity from pulls p
   where p.league_id = test.pw('on') and p.user_id = auth.uid();
select (select count(distinct opened_pack_id) || ' packs ' || count(*) || ' cards ' || string_agg(card_name || ':' || rarity, ',') from pwp) as dbg \gset
\echo :dbg
select test.ok((select count(distinct opened_pack_id) = 3 and count(*) = 15 from pwp), 'three packs of five');
select test.ok((select bool_and(n = 1) from (select count(*) filter (where card_name in (select name from power_cards)) n
                                               from pwp group by opened_pack_id) x), 'one power card in each pack');
select test.ok((select bool_and(rarity = 'mythic') from pwp where card_name in (select name from power_cards)), 'pulled as a mythic');
select test.ok((select bool_and(n >= 1) from (select count(*) filter (where rarity in ('rare', 'mythic') and card_name not in (select name from power_cards)) n
                                               from pwp group by opened_pack_id) x), 'the guaranteed rare stays');
select test.ok((select bool_and(c = 0) from (select count(*) filter (where rarity = 'common') c from pwp group by opened_pack_id) x),
  'the common made way for it');
reset role;
select 'power card tests passed';
