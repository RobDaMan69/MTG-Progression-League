-- Pull rates in leagues: a designed pack's odds (standard booster) reach the
-- league's copy and its Master Pack unchanged, and the server roller gives
-- rares and mythics in common/uncommon slots at the set chance (7% a slot).
reset role;
create temp table rt (k text primary key, v uuid);
grant all on rt to authenticated;
create function test.rt(key text) returns uuid language sql as $$ select v from rt where k = key $$;
set role authenticated;
select test.as_user('carol');

insert into rt select 'pack', save_pack_type(null, $j${"name":"Rates test","size":10,
  "odds":{"common":{"g":6,"w":0},"uncommon":{"g":3,"w":0},"rare":{"g":1,"w":7},"mythic":{"g":0,"w":3},
          "upgrade":{"chance":7,"rare":70,"mythic":30,"rareSlots":true}},
  "cards":[
  {"name":"RT-C0","img":"https://cards.scryfall.io/rtc0.jpg","rarity":"common"},
  {"name":"RT-C1","img":"https://cards.scryfall.io/rtc1.jpg","rarity":"common"},
  {"name":"RT-C2","img":"https://cards.scryfall.io/rtc2.jpg","rarity":"common"},
  {"name":"RT-C3","img":"https://cards.scryfall.io/rtc3.jpg","rarity":"common"},
  {"name":"RT-C4","img":"https://cards.scryfall.io/rtc4.jpg","rarity":"common"},
  {"name":"RT-C5","img":"https://cards.scryfall.io/rtc5.jpg","rarity":"common"},
  {"name":"RT-C6","img":"https://cards.scryfall.io/rtc6.jpg","rarity":"common"},
  {"name":"RT-C7","img":"https://cards.scryfall.io/rtc7.jpg","rarity":"common"},
  {"name":"RT-C8","img":"https://cards.scryfall.io/rtc8.jpg","rarity":"common"},
  {"name":"RT-C9","img":"https://cards.scryfall.io/rtc9.jpg","rarity":"common"},
  {"name":"RT-C10","img":"https://cards.scryfall.io/rtc10.jpg","rarity":"common"},
  {"name":"RT-C11","img":"https://cards.scryfall.io/rtc11.jpg","rarity":"common"},
  {"name":"RT-C12","img":"https://cards.scryfall.io/rtc12.jpg","rarity":"common"},
  {"name":"RT-C13","img":"https://cards.scryfall.io/rtc13.jpg","rarity":"common"},
  {"name":"RT-C14","img":"https://cards.scryfall.io/rtc14.jpg","rarity":"common"},
  {"name":"RT-C15","img":"https://cards.scryfall.io/rtc15.jpg","rarity":"common"},
  {"name":"RT-C16","img":"https://cards.scryfall.io/rtc16.jpg","rarity":"common"},
  {"name":"RT-C17","img":"https://cards.scryfall.io/rtc17.jpg","rarity":"common"},
  {"name":"RT-C18","img":"https://cards.scryfall.io/rtc18.jpg","rarity":"common"},
  {"name":"RT-C19","img":"https://cards.scryfall.io/rtc19.jpg","rarity":"common"},
  {"name":"RT-C20","img":"https://cards.scryfall.io/rtc20.jpg","rarity":"common"},
  {"name":"RT-C21","img":"https://cards.scryfall.io/rtc21.jpg","rarity":"common"},
  {"name":"RT-C22","img":"https://cards.scryfall.io/rtc22.jpg","rarity":"common"},
  {"name":"RT-C23","img":"https://cards.scryfall.io/rtc23.jpg","rarity":"common"},
  {"name":"RT-C24","img":"https://cards.scryfall.io/rtc24.jpg","rarity":"common"},
  {"name":"RT-C25","img":"https://cards.scryfall.io/rtc25.jpg","rarity":"common"},
  {"name":"RT-C26","img":"https://cards.scryfall.io/rtc26.jpg","rarity":"common"},
  {"name":"RT-C27","img":"https://cards.scryfall.io/rtc27.jpg","rarity":"common"},
  {"name":"RT-C28","img":"https://cards.scryfall.io/rtc28.jpg","rarity":"common"},
  {"name":"RT-C29","img":"https://cards.scryfall.io/rtc29.jpg","rarity":"common"},
  {"name":"RT-U0","img":"https://cards.scryfall.io/rtu0.jpg","rarity":"uncommon"},
  {"name":"RT-U1","img":"https://cards.scryfall.io/rtu1.jpg","rarity":"uncommon"},
  {"name":"RT-U2","img":"https://cards.scryfall.io/rtu2.jpg","rarity":"uncommon"},
  {"name":"RT-U3","img":"https://cards.scryfall.io/rtu3.jpg","rarity":"uncommon"},
  {"name":"RT-U4","img":"https://cards.scryfall.io/rtu4.jpg","rarity":"uncommon"},
  {"name":"RT-U5","img":"https://cards.scryfall.io/rtu5.jpg","rarity":"uncommon"},
  {"name":"RT-U6","img":"https://cards.scryfall.io/rtu6.jpg","rarity":"uncommon"},
  {"name":"RT-U7","img":"https://cards.scryfall.io/rtu7.jpg","rarity":"uncommon"},
  {"name":"RT-U8","img":"https://cards.scryfall.io/rtu8.jpg","rarity":"uncommon"},
  {"name":"RT-U9","img":"https://cards.scryfall.io/rtu9.jpg","rarity":"uncommon"},
  {"name":"RT-U10","img":"https://cards.scryfall.io/rtu10.jpg","rarity":"uncommon"},
  {"name":"RT-U11","img":"https://cards.scryfall.io/rtu11.jpg","rarity":"uncommon"},
  {"name":"RT-U12","img":"https://cards.scryfall.io/rtu12.jpg","rarity":"uncommon"},
  {"name":"RT-U13","img":"https://cards.scryfall.io/rtu13.jpg","rarity":"uncommon"},
  {"name":"RT-U14","img":"https://cards.scryfall.io/rtu14.jpg","rarity":"uncommon"},
  {"name":"RT-R0","img":"https://cards.scryfall.io/rtr0.jpg","rarity":"rare"},
  {"name":"RT-R1","img":"https://cards.scryfall.io/rtr1.jpg","rarity":"rare"},
  {"name":"RT-R2","img":"https://cards.scryfall.io/rtr2.jpg","rarity":"rare"},
  {"name":"RT-R3","img":"https://cards.scryfall.io/rtr3.jpg","rarity":"rare"},
  {"name":"RT-R4","img":"https://cards.scryfall.io/rtr4.jpg","rarity":"rare"},
  {"name":"RT-R5","img":"https://cards.scryfall.io/rtr5.jpg","rarity":"rare"},
  {"name":"RT-R6","img":"https://cards.scryfall.io/rtr6.jpg","rarity":"rare"},
  {"name":"RT-R7","img":"https://cards.scryfall.io/rtr7.jpg","rarity":"rare"},
  {"name":"RT-R8","img":"https://cards.scryfall.io/rtr8.jpg","rarity":"rare"},
  {"name":"RT-R9","img":"https://cards.scryfall.io/rtr9.jpg","rarity":"rare"},
  {"name":"RT-M0","img":"https://cards.scryfall.io/rtm0.jpg","rarity":"mythic"},
  {"name":"RT-M1","img":"https://cards.scryfall.io/rtm1.jpg","rarity":"mythic"},
  {"name":"RT-M2","img":"https://cards.scryfall.io/rtm2.jpg","rarity":"mythic"},
  {"name":"RT-M3","img":"https://cards.scryfall.io/rtm3.jpg","rarity":"mythic"},
  {"name":"RT-M4","img":"https://cards.scryfall.io/rtm4.jpg","rarity":"mythic"}]}$j$);

with x as (insert into leagues (name, settings) values ('Rates',
  '{"minPlayers":1,"maxPlayers":4,"openingMode":"master","masterPacks":3,"masterSize":10,"masterRares":1,"packsByRound":[3]}') returning id)
insert into rt select 'l', id from x;
insert into league_pack_types (league_id, pack_type_id) values (test.rt('l'), test.rt('pack'));
select start_league(test.rt('l'));
insert into rt select 'lp', id from league_packs where league_id = test.rt('l') and not is_master;
insert into rt select 'mp', id from league_packs where league_id = test.rt('l') and is_master;

select test.ok((select lp.odds = pt.odds and lp.size = pt.size from league_packs lp join pack_types pt on pt.id = lp.source_id
                 where lp.id = test.rt('lp')), 'the league copy keeps the designed odds exactly');

reset role;
-- Roll each pack 3000 times with the server roller.
create temp table rolls as
  select k, n, (select array_agg(c.rarity order by u.o) from unnest(public.roll_indexes(x.rars, lp.size + 0 * n, lp.odds)) with ordinality u(i, o)
                 join lateral (select x.rars[u.i] rarity) c on true) got
    from (values ('lp'), ('mp')) v(k)
    join league_packs lp on lp.id = test.rt(v.k)
    cross join lateral (select array_agg(rarity order by position) rars from league_pack_cards where league_pack_id = lp.id) x
    cross join generate_series(1, 3000) n;
create temp table st as
  select k, n, cardinality(got) size,
         (select count(*) from unnest(got) r where r in ('rare', 'mythic')) top,
         (select count(*) from unnest(got) r where r = 'mythic') myth
    from rolls;
select test.ok((select bool_and(size = 10 and top >= 1) from st), 'every pack: 10 cards, at least one rare or mythic');
-- Expected 1 + 9 x 7% = 1.63 rares or mythics a pack; about 48% of packs have 2 or more.
select test.ok((select avg(top) between 1.5 and 1.76 from st where k = 'lp'), 'designed pack: 1.63 rares/mythics a pack');
select test.ok((select avg(top) between 1.5 and 1.76 from st where k = 'mp'), 'Master Pack: 1.63 rares/mythics a pack');
select test.ok((select avg((top >= 2)::int) between 0.42 and 0.54 from st where k = 'lp'), 'designed pack: about half have an extra one');
select test.ok((select avg((top >= 2)::int) between 0.42 and 0.54 from st where k = 'mp'), 'Master Pack: about half have an extra one');
select test.ok((select sum(myth)::numeric / sum(top) between 0.26 and 0.34 from st where k = 'lp'), 'designed pack: 30% of them mythic');
select test.ok((select sum(myth)::numeric / sum(top) between 0.26 and 0.34 from st where k = 'mp'), 'Master Pack: 30% of them mythic');
