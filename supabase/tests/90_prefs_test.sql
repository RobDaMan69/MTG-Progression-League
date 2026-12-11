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

-- Home art comes from the featured Master Pack (the one with the most cards by default), all of it.
reset role;
select test.ok((select count(*) from home_art_pool()) =
  (select count(distinct c.name) from pack_type_cards ptc join cards c on c.name = ptc.card_name
    where c.art is not null and ptc.pack_type_id = (
      select pt.id from pack_types pt join pack_type_cards x on x.pack_type_id = pt.id
       where pt.is_master group by pt.id, pt.created_at order by count(*) desc, pt.created_at limit 1)),
  'home art: every card of the biggest master pack');
update site_config set home_pack = (select id from pack_types where is_master order by created_at desc limit 1);
select test.ok((select count(*) from home_art_pool()) =
  (select count(distinct c.name) from pack_type_cards ptc join cards c on c.name = ptc.card_name
    where c.art is not null and ptc.pack_type_id = (select home_pack from site_config)),
  'site_config.home_pack overrides');
update site_config set home_pack = null;
set role anon;
select test.ok((select count(*) from home_art_pool()) >= 0, 'visitors can load home art');
reset role;
