-- The card cache is fill-only for signed-in players (0033).
reset role;
select test.as_user('');
insert into cards (name, img) values ('Zz Cache Card', 'https://cards.scryfall.io/normal/front/a/b/ab000000-0000-0000-0000-0000000000cc.jpg')
  on conflict do nothing;
set role authenticated;
select test.as_user('carol');
update cards set img = 'https://cards.scryfall.io/normal/front/e/v/evil.jpg' where name = 'Zz Cache Card';
select test.ok((select img like '%0000000000cc%' from cards where name = 'Zz Cache Card'), 'players can''t change a card''s picture');
update cards set name = 'Zz Renamed' where name = 'Zz Cache Card';
select test.ok(exists (select 1 from cards where name = 'Zz Cache Card') and not exists (select 1 from cards where name = 'Zz Renamed'),
  'players can''t rename a card');
-- Filling in what's missing still works, once.
select save_card_cache('[{"name":"Zz Cache Card","art":"https://cards.scryfall.io/art_crop/front/a/b/1.jpg","artist":"First","type_line":"Creature"}]');
select test.ok((select art like '%/1.jpg' and artist = 'First' and type_line = 'Creature' from cards where name = 'Zz Cache Card'), 'missing details fill in');
select save_card_cache('[{"name":"Zz Cache Card","art":"https://cards.scryfall.io/art_crop/front/a/b/2.jpg","artist":"Second","type_line":"Instant"}]');
update cards set artist = 'Third' where name = 'Zz Cache Card';
select test.ok((select art like '%/1.jpg' and artist = 'First' and type_line = 'Creature' from cards where name = 'Zz Cache Card'), 'details already set stay');
-- The SQL Editor can still fix anything.
reset role;
select test.as_user('');
update cards set artist = 'Fixed' where name = 'Zz Cache Card';
select test.ok((select artist = 'Fixed' from cards where name = 'Zz Cache Card'), 'SQL Editor can still edit the cache');
select 'card cache tests passed';
