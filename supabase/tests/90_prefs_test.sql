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
