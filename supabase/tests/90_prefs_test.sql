-- Customize: players change only their own prefs. Home art comes from the card cache.
set role authenticated;
select test.as_user('alice');
update profiles set prefs = '{"accent":"#3366ff"}' where id = auth.uid();
select test.ok((select prefs ->> 'accent' from profiles where id = auth.uid()) = '#3366ff', 'own prefs saved');
update profiles set prefs = '{"accent":"#000000"}' where id = '00000000-0000-0000-0000-00000000000b';
select test.ok((select coalesce(prefs ->> 'accent', '') from profiles where id = '00000000-0000-0000-0000-00000000000b') <> '#000000', 'can''t change someone else''s');
select test.must_fail($$update profiles set prefs = '[1]' where id = auth.uid()$$, 'check');
select test.ok((select count(*) from random_art()) = 1, 'random art');
select test.ok((select art like 'https://cards.scryfall.io/%' from random_art()), 'scryfall art');
reset role;

-- Home art: every card of the featured pack if one is set, else of the default packs. One list, no row limit.
reset role;
insert into cards (name, img) select 'Zz Art ' || g, 'https://cards.scryfall.io/normal/front/a/b/ab000000-0000-0000-0000-' || lpad(g::text, 12, '0') || '.jpg'
  from generate_series(1, 1200) g;
insert into pack_types (owner_id, name, size, odds)
  values ('00000000-0000-0000-0000-00000000000d', 'Zz Big', 15, '{"common":{"g":0,"w":1},"uncommon":{"g":0,"w":1},"rare":{"g":0,"w":1},"mythic":{"g":0,"w":1}}');
insert into pack_type_cards (pack_type_id, card_name, rarity, position)
  select (select id from pack_types where name = 'Zz Big'), 'Zz Art ' || g, 'common', g from generate_series(1, 1200) g;
update site_config set home_pack = null, default_packs_owner = '00000000-0000-0000-0000-00000000000d';
select test.ok(jsonb_array_length(home_art()) = (select count(distinct ptc.card_name) from pack_type_cards ptc join pack_types pt on pt.id = ptc.pack_type_id
   join cards c on c.name = ptc.card_name
  where pt.owner_id = '00000000-0000-0000-0000-00000000000d' and (c.art is not null or c.img ~ '^https://cards\.scryfall\.io/normal/front/.*\.jpg')),
  'home art: every card of the default packs');
select test.ok(jsonb_array_length(home_art()) >= 1200, 'more than 1000 cards');
select test.ok((select x ->> 'art' from jsonb_array_elements(home_art()) x where x ->> 'name' = 'Zz Art 7')
  = 'https://cards.scryfall.io/art_crop/front/a/b/ab000000-0000-0000-0000-000000000007.jpg', 'art crop worked out from the card image');
update site_config set home_pack = (select id from pack_types where name = 'Zz Big');
select test.ok(jsonb_array_length(home_art()) = 1200, 'site_config.home_pack overrides');
select test.ok((select count(*) from home_art_pool()) = 1200, 'old function gives the same list');
set role anon;
select test.ok(jsonb_array_length(home_art()) = 1200, 'visitors can load home art');
reset role;
update site_config set home_pack = null, default_packs_owner = null;
delete from pack_types where name = 'Zz Big';
delete from cards where name like 'Zz Art %';


-- Card data saved for many cards at once.
set role authenticated;
select test.as_user('alice');
reset role;
insert into cards (name, img) values ('Zz Batch A', 'https://cards.scryfall.io/a.jpg'), ('Zz Batch B', 'https://cards.scryfall.io/b.jpg');
set role authenticated;
select save_card_cache('[{"name":"Zz Batch A","type_line":"Creature — Elf","mana_cost":"{G}","cmc":1,"colors":["G"]},
                         {"name":"Zz Batch B","art":"https://cards.scryfall.io/art_crop/b.jpg","artist":"Someone"}]');
select test.ok((select type_line || cmc || colors[1] from cards where name = 'Zz Batch A') = 'Creature — Elf1G', 'details saved');
select test.ok((select artist from cards where name = 'Zz Batch B') = 'Someone' and (select type_line from cards where name = 'Zz Batch B') is null, 'only what was given changes');
set role anon;
select test.must_fail($$select save_card_cache('[]')$$, 'permission denied');
reset role;
delete from cards where name like 'Zz Batch %';
