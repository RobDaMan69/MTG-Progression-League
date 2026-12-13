-- Pack colours: saved cleaned up, and copied with the pack into a league.
reset role;
set role authenticated;
select test.as_user('carol');
create temp table colored as select save_pack_type(null,
  '{"name":"Gruul","size":10,"colors":"gxr g","odds":{"common":{"g":6,"w":70},"uncommon":{"g":3,"w":20},"rare":{"g":1,"w":8},"mythic":{"g":0,"w":2},"upgrade":{"chance":0,"rare":70,"mythic":30,"rareSlots":true}},"cards":[{"name":"Grizzly Bears","img":"https://cards.scryfall.io/normal/front/x.jpg","rarity":"common"}]}') as id;
select test.ok((select colors from pack_types where id = (select id from colored)) = 'RG', 'colours saved as mana letters in WUBRG order');
select test.ok((select odds -> 'upgrade' ->> 'rareSlots' from pack_types where id = (select id from colored)) = 'true', 'upgrade odds saved whole');
select save_pack_type((select id from colored), '{"name":"Gruul","size":10,"odds":{"common":{"g":6,"w":70},"uncommon":{"g":3,"w":20},"rare":{"g":1,"w":8},"mythic":{"g":0,"w":2}},"cards":[]}');
select test.ok((select colors from pack_types where id = (select id from colored)) = '', 'no colours given: none');
select save_pack_type((select id from colored), '{"name":"Gruul","size":10,"colors":"BW","odds":{"common":{"g":6,"w":70},"uncommon":{"g":3,"w":20},"rare":{"g":1,"w":8},"mythic":{"g":0,"w":2}},"cards":[]}');

reset role;
select test.must_fail($$update pack_types set colors = 'X' where id = (select id from colored)$$, 'check');
insert into league_packs (league_id, source_id, name, size, odds)
  select (select id from leagues limit 1), id, name, size, odds from pack_types where id = (select id from colored);
select test.ok((select colors from league_packs where source_id = (select id from colored)) = 'WB', 'a league''s copy takes the pack''s colours');

-- A standard booster: 6 commons, 3 uncommons, and one rare-or-mythic slot (about 30% mythic).
create temp table rolls as
  select (select array_agg(rars[i] order by rars[i]) from unnest(public.roll_indexes(rars, 10 + 0 * n, o)) i) as got
    from generate_series(1, 400) n,
         lateral (select array_fill('common'::text, array[20]) || array_fill('uncommon'::text, array[10])
                         || array_fill('rare'::text, array[10]) || array_fill('mythic'::text, array[10]) as rars,
                         '{"common":{"g":6,"w":70},"uncommon":{"g":3,"w":20},"rare":{"g":1,"w":8},"mythic":{"g":0,"w":2},"upgrade":{"chance":0,"rare":70,"mythic":30,"rareSlots":true}}'::jsonb as o) x;
select test.ok((select count(distinct got) > 1 from rolls), 'each pack is rolled on its own');
select test.ok((select bool_and(array_length(got, 1) = 10
                  and (select count(*) from unnest(got) r where r = 'common') = 6
                  and (select count(*) from unnest(got) r where r = 'uncommon') = 3) from rolls),
  'every standard pack has 6 commons and 3 uncommons');
select test.ok((select avg(case when 'mythic' = any(got) then 1.0 else 0 end) between 0.2 and 0.4 from rolls),
  'the rare slot is a mythic about 30% of the time');
